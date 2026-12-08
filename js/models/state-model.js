import { DEFAULT_PACK_ID, PACK_MAP } from '../config/packs.js';
import {
    CURRENT_SCHEMA_VERSION,
    readStoredState,
    writeStoredState
} from '../services/storage-service.js';

function createEmptyPackProgress(baseElements = []) {
    return {
        unlocked: [...baseElements],
        xp: 0,
        mastery: {},
        newUnlockCount: 0,
        lastDiscovered: null
    };
}

function sanitizePackProgress(raw, pack) {
    if (!raw || typeof raw !== 'object') {
        return createEmptyPackProgress(pack.baseElements);
    }

    const validUnlocked = Array.isArray(raw.unlocked)
        ? raw.unlocked.filter(c => typeof c === 'string' && Boolean(pack.db[c]))
        : [];
    const unlocked = [...new Set([...pack.baseElements, ...validUnlocked])];

    const mastery = {};
    if (raw.mastery && typeof raw.mastery === 'object') {
        Object.keys(raw.mastery).forEach(k => {
            if (pack.db[k] && typeof raw.mastery[k] === 'number' && raw.mastery[k] >= 0) {
                mastery[k] = Math.floor(raw.mastery[k]);
            }
        });
    }

    return {
        unlocked,
        xp: (typeof raw.xp === 'number' && isFinite(raw.xp) && raw.xp >= 0) ? Math.floor(raw.xp) : 0,
        mastery,
        newUnlockCount: (typeof raw.newUnlockCount === 'number' && raw.newUnlockCount >= 0)
            ? Math.floor(raw.newUnlockCount)
            : Math.max(0, unlocked.length - pack.baseElements.length),
        lastDiscovered: typeof raw.lastDiscovered === 'string' && pack.db[raw.lastDiscovered] ? raw.lastDiscovered : null
    };
}

class StateModel {
    constructor() {
        this.schemaVersion = CURRENT_SCHEMA_VERSION;
        this.activePackId = DEFAULT_PACK_ID;
        this.soundEnabled = true;
        this.hideDepleted = false;
        this.studyMode = false;
        this.packs = {};
        this.activePack = null;
    }

    loadFromStorage() {
        const stored = readStoredState();
        if (!stored) return;

        if (typeof stored.activePackId === 'string' && PACK_MAP[stored.activePackId]) {
            this.activePackId = stored.activePackId;
        }
        this.soundEnabled = typeof stored.soundEnabled === 'boolean' ? stored.soundEnabled : true;
        this.hideDepleted = typeof stored.hideDepleted === 'boolean' ? stored.hideDepleted : false;
        this.studyMode = typeof stored.studyMode === 'boolean' ? stored.studyMode : false;

        if (stored.packs && typeof stored.packs === 'object') {
            Object.keys(stored.packs).forEach(pid => {
                if (PACK_MAP[pid] && stored.packs[pid]) {
                    this.packs[pid] = stored.packs[pid];
                }
            });
        }
    }

    save() {
        writeStoredState({
            activePackId: this.activePackId,
            soundEnabled: this.soundEnabled,
            hideDepleted: this.hideDepleted,
            studyMode: this.studyMode,
            packs: this.packs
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
        return {
            unlockedCount: p && Array.isArray(p.unlocked) ? p.unlocked.length : 0,
            xp: p && typeof p.xp === 'number' ? p.xp : 0
        };
    }

    isMastered(char) {
        return (this.current.mastery[char] || 0) >= 3;
    }

    getRemainingRecipeCount(char) {
        if (!this.activePack) return 0;
        const results = this.activePack.usesMap[char] || [];
        return results.filter(resKey => !this.current.unlocked.includes(resKey)).length;
    }

    isElementDepleted(char) {
        return this.getRemainingRecipeCount(char) === 0;
    }

    getCraftableUndiscovered() {
        if (!this.activePack) return [];
        const { allKeys, db } = this.activePack;
        const unlocked = this.current.unlocked;
        return allKeys.filter(k => {
            const item = db[k];
            if (item.type !== 'forged' || unlocked.includes(k)) return false;
            return unlocked.includes(item.recipe[0]) && unlocked.includes(item.recipe[1]);
        });
    }

    recordMerge(charA, charB, resultChar) {
        const cur = this.current;
        [charA, charB, resultChar].forEach(c => {
            cur.mastery[c] = (cur.mastery[c] || 0) + 1;
        });

        const isNew = !cur.unlocked.includes(resultChar);

        if (isNew) {
            cur.unlocked.push(resultChar);
            cur.lastDiscovered = resultChar;
            cur.newUnlockCount += 1;
            cur.xp += 20;
        }

        this.save();
        return { isNew };
    }

    addRiftBonus(xpAmount = 150) {
        this.current.xp += xpAmount;
        this.save();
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
            packs: this.packs
        };
    }

    importPayload(parsedResult) {
        const { isMultiPack, data } = parsedResult;
        if (typeof data.hideDepleted === 'boolean') this.hideDepleted = data.hideDepleted;
        if (typeof data.studyMode === 'boolean') this.studyMode = data.studyMode;
        if (typeof data.soundEnabled === 'boolean') this.soundEnabled = data.soundEnabled;

        if (isMultiPack) {
            Object.keys(data.packs).forEach(pid => {
                if (PACK_MAP[pid]) {
                    this.packs[pid] = data.packs[pid];
                }
            });
            if (typeof data.activePackId === 'string' && PACK_MAP[data.activePackId]) {
                this.activePackId = data.activePackId;
            }
        } else {
            this.packs[DEFAULT_PACK_ID] = data;
        }

        if (this.activePack) {
            this.packs[this.activePackId] = sanitizePackProgress(this.packs[this.activePackId], this.activePack);
        }
        this.save();
    }
}

export const stateModel = new StateModel();

