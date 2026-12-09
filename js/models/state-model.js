import { DEFAULT_PACK_ID, PACK_MAP } from '../config/packs.js';
import { readStoredState, writeStoredState } from '../services/storage-service.js';
import { ensureVocabEntry, getDueChars, getDueCount, isSrsMastered, markKnown, recordAnswer, recordDailyStep } from './srs-engine.js';
import { checkStreakFreezeOnLoad, recordStreakActivity, sanitizeStreakState } from './streak-engine.js';
import {
    CURRENT_SCHEMA_VERSION,
    createEmptyPackProgress,
    migrateStateToV5,
    sanitizeDailyState,
    sanitizePackProgress,
    sanitizeVocab
} from './state-migrate.js';

class StateModel {
    constructor() {
        this.schemaVersion = CURRENT_SCHEMA_VERSION;
        this.activePackId = DEFAULT_PACK_ID;
        this.soundEnabled = true;
        this.hideDepleted = false;
        this.studyMode = false;
        this.packs = {};
        this.vocab = {};
        this.daily = sanitizeDailyState();
        this.streak = sanitizeStreakState();
        this.freeHints = 0;
        this.pendingFreezeNotice = null;
        this.activePack = null;
    }

    loadFromStorage() {
        const stored = readStoredState();
        if (!stored) return;
        const migrated = migrateStateToV5(stored);
        if (migrated.activePackId) this.activePackId = migrated.activePackId;
        this.soundEnabled = migrated.soundEnabled;
        this.hideDepleted = migrated.hideDepleted;
        this.studyMode = migrated.studyMode;
        this.packs = migrated.packs;
        this.vocab = migrated.vocab;
        this.daily = migrated.daily;
        this.streak = migrated.streak;
        this.freeHints = migrated.freeHints;
        const freezeRes = checkStreakFreezeOnLoad(this.streak);
        if (freezeRes.freezeUsed) this.pendingFreezeNotice = freezeRes.current;
        if (freezeRes.freezeUsed || freezeRes.reset || (stored.schemaVersion || 0) < CURRENT_SCHEMA_VERSION) this.save();
    }

    save() {
        writeStoredState({
            activePackId: this.activePackId,
            soundEnabled: this.soundEnabled,
            hideDepleted: this.hideDepleted,
            studyMode: this.studyMode,
            packs: this.packs,
            vocab: this.vocab,
            daily: this.daily,
            streak: this.streak,
            freeHints: this.freeHints
        });
    }

    bindPack(pack) {
        this.activePackId = pack.packId;
        this.activePack = pack;
        this.packs[pack.packId] = sanitizePackProgress(this.packs[pack.packId], pack);
        this.save();
    }

    get current() {
        if (!this.packs[this.activePackId]) {
            const base = this.activePack ? this.activePack.baseElements : [];
            this.packs[this.activePackId] = createEmptyPackProgress(base);
        }
        return this.packs[this.activePackId];
    }

    getPackSummary(packId) {
        const p = this.packs[packId];
        const list = p ? (p.discovered || p.unlocked) : null;
        return {
            unlockedCount: Array.isArray(list) ? list.length : 0,
            xp: p && typeof p.xp === 'number' ? p.xp : 0
        };
    }

    isMastered(char) {
        return isSrsMastered(this.vocab, char);
    }

    isKnown(char) {
        return Boolean(this.vocab[char]?.known);
    }

    toggleKnown(char) {
        if (!char) return false;
        const nextKnown = !this.isKnown(char);
        markKnown(this.vocab, char, nextKnown);
        this.save();
        return nextKnown;
    }

    getDueChars(pool = this.current.discovered) {
        return getDueChars(this.vocab, pool, Date.now(), this.activePack?.db);
    }

    getDueCount(pool = this.current.discovered) {
        return getDueCount(this.vocab, pool, Date.now(), this.activePack?.db);
    }

    getRemainingRecipeCount(char) {
        if (!this.activePack) return 0;
        const results = this.activePack.usesMap[char] || [];
        return results.filter(resKey => !this.current.discovered.includes(resKey)).length;
    }

    isElementDepleted(char) {
        return this.getRemainingRecipeCount(char) === 0;
    }

    getCraftableUndiscovered() {
        if (!this.activePack) return [];
        const { allKeys, db } = this.activePack;
        const discovered = this.current.discovered;
        return allKeys.filter(k => {
            const item = db[k];
            if (item.type !== 'forged' || discovered.includes(k)) return false;
            return discovered.includes(item.recipe[0]) && discovered.includes(item.recipe[1]);
        });
    }

    recordMerge(resultChar) {
        const cur = this.current;
        const isNew = !cur.discovered.includes(resultChar);
        if (isNew) {
            cur.discovered.push(resultChar);
            cur.lastDiscovered = resultChar;
            cur.newUnlockCount += 1;
            cur.xp += 20;
            ensureVocabEntry(this.vocab, resultChar).seen += 1;
            recordDailyStep(this.daily);
            recordStreakActivity(this.streak);
            this.save();
        }
        return { isNew };
    }

    recordQuizOutcome(char, isCorrect) {
        if (!this.activePack || !this.current.discovered.includes(char)) return;
        recordAnswer(this.vocab, char, isCorrect);
        recordDailyStep(this.daily);
        if (isCorrect) recordStreakActivity(this.streak);
        this.save();
    }

    addFreeHint(amount = 1) {
        this.freeHints += Math.max(0, Math.floor(amount));
        this.save();
    }

    consumeFreeHint() {
        if (this.freeHints <= 0) return false;
        this.freeHints -= 1;
        this.save();
        return true;
    }

    resetActivePack() {
        if (!this.activePack) return;
        this.packs[this.activePackId] = createEmptyPackProgress(this.activePack.baseElements);
        this.save();
    }

    exportPayload() {
        return {
            activePackId: this.activePackId,
            soundEnabled: this.soundEnabled,
            hideDepleted: this.hideDepleted,
            studyMode: this.studyMode,
            packs: this.packs,
            vocab: this.vocab,
            daily: this.daily,
            streak: this.streak,
            freeHints: this.freeHints
        };
    }

    importPayload(parsedResult) {
        const migrated = migrateStateToV5(
            parsedResult.isMultiPack ? parsedResult.data : { packs: { [DEFAULT_PACK_ID]: parsedResult.data } }
        );
        this.soundEnabled = migrated.soundEnabled;
        this.hideDepleted = migrated.hideDepleted;
        this.studyMode = migrated.studyMode;
        Object.keys(migrated.packs).forEach(pid => { this.packs[pid] = migrated.packs[pid]; });
        const importedVocab = sanitizeVocab(migrated.vocab);
        Object.keys(importedVocab).forEach(ch => { this.vocab[ch] = importedVocab[ch]; });
        if (parsedResult.isMultiPack && parsedResult.data.daily) this.daily = sanitizeDailyState(parsedResult.data.daily);
        this.streak = migrated.streak;
        this.freeHints = migrated.freeHints;
        if (migrated.activePackId && PACK_MAP[migrated.activePackId]) this.activePackId = migrated.activePackId;
        if (this.activePack) this.packs[this.activePackId] = sanitizePackProgress(this.packs[this.activePackId], this.activePack);
        this.save();
    }
}

export const stateModel = new StateModel();
