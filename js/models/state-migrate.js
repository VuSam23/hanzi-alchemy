import { PACK_MAP } from '../config/packs.js';
import { getLocalDateKey } from './srs-engine.js';
import { sanitizeStreakState } from './streak-engine.js';

export const CURRENT_SCHEMA_VERSION = 5;

export function sanitizeDailyState(raw, nowDate = new Date()) {
    const today = getLocalDateKey(nowDate);
    const yesterday = new Date(nowDate);
    yesterday.setDate(nowDate.getDate() - 1);
    const yesterdayKey = getLocalDateKey(yesterday);

    const goal = Number.isFinite(raw?.goal) && raw.goal > 0 ? Math.floor(raw.goal) : 10;
    const lastCompletedDate = typeof raw?.lastCompletedDate === 'string' ? raw.lastCompletedDate : null;
    let streak = Number.isFinite(raw?.streak) && raw.streak >= 0 ? Math.floor(raw.streak) : 0;
    if (lastCompletedDate && lastCompletedDate !== today && lastCompletedDate !== yesterdayKey) streak = 0;

    const sameDay = raw?.date === today;
    return {
        date: today,
        count: sameDay && Number.isFinite(raw?.count) && raw.count >= 0 ? Math.floor(raw.count) : 0,
        goal,
        streak,
        lastCompletedDate
    };
}

export function createEmptyPackProgress(baseElements = []) {
    return {
        discovered: [...baseElements],
        xp: 0,
        newUnlockCount: 0,
        lastDiscovered: null
    };
}

export function sanitizePackProgress(raw, pack) {
    if (!raw || typeof raw !== 'object') {
        return createEmptyPackProgress(pack.baseElements);
    }

    const rawList = Array.isArray(raw.discovered) ? raw.discovered : raw.unlocked;
    const validDiscovered = Array.isArray(rawList)
        ? rawList.filter(c => typeof c === 'string' && Boolean(pack.db[c]))
        : [];
    const discovered = [...new Set([...pack.baseElements, ...validDiscovered])];

    return {
        discovered,
        xp: (typeof raw.xp === 'number' && isFinite(raw.xp) && raw.xp >= 0) ? Math.floor(raw.xp) : 0,
        newUnlockCount: (typeof raw.newUnlockCount === 'number' && raw.newUnlockCount >= 0)
            ? Math.floor(raw.newUnlockCount)
            : Math.max(0, discovered.length - pack.baseElements.length),
        lastDiscovered: typeof raw.lastDiscovered === 'string' && pack.db[raw.lastDiscovered] ? raw.lastDiscovered : null
    };
}

export function sanitizeVocab(rawVocab) {
    const vocab = {};
    if (!rawVocab || typeof rawVocab !== 'object' || Array.isArray(rawVocab)) return vocab;

    Object.keys(rawVocab).forEach(ch => {
        if (typeof ch !== 'string' || !ch.trim() || ch === '__proto__' || ch === 'constructor' || ch === 'prototype') return;
        const e = rawVocab[ch];
        if (!e || typeof e !== 'object') return;
        vocab[ch] = {
            seen: Number.isFinite(e.seen) && e.seen >= 0 ? Math.floor(e.seen) : 0,
            correct: Number.isFinite(e.correct) && e.correct >= 0 ? Math.floor(e.correct) : 0,
            wrong: Number.isFinite(e.wrong) && e.wrong >= 0 ? Math.floor(e.wrong) : 0,
            dueAt: Number.isFinite(e.dueAt) && e.dueAt >= 0 ? Math.floor(e.dueAt) : 0,
            streak: Number.isFinite(e.streak) && e.streak >= 0 ? Math.floor(e.streak) : 0,
            known: Boolean(e.known)
        };
    });
    return vocab;
}

/**
 * Safely migrates v1-v4 stored/backup payloads into v5 split packs + global vocab SRS schema.
 */
export function migrateStateToV5(stored, now = Date.now()) {
    const packs = {};
    const vocab = sanitizeVocab(stored?.vocab);

    if (stored?.packs && typeof stored.packs === 'object') {
        Object.keys(stored.packs).forEach(pid => {
            const p = stored.packs[pid];
            if (!PACK_MAP[pid] || !p || typeof p !== 'object') return;
            const list = Array.isArray(p.discovered) ? p.discovered : (Array.isArray(p.unlocked) ? p.unlocked : []);
            packs[pid] = {
                discovered: [...new Set(list.filter(c => typeof c === 'string' && c.trim()))],
                xp: (typeof p.xp === 'number' && isFinite(p.xp) && p.xp >= 0) ? Math.floor(p.xp) : 0,
                newUnlockCount: (typeof p.newUnlockCount === 'number' && p.newUnlockCount >= 0) ? Math.floor(p.newUnlockCount) : 0,
                lastDiscovered: typeof p.lastDiscovered === 'string' ? p.lastDiscovered : null
            };
            if (Array.isArray(p.missedChars)) {
                p.missedChars.forEach(ch => {
                    if (typeof ch === 'string' && ch.trim() && !vocab[ch]) {
                        vocab[ch] = { seen: 1, correct: 0, wrong: 1, dueAt: now, streak: 0, known: false };
                    }
                });
            }
        });
    }

    return {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        activePackId: (typeof stored?.activePackId === 'string' && PACK_MAP[stored.activePackId]) ? stored.activePackId : null,
        soundEnabled: typeof stored?.soundEnabled === 'boolean' ? stored.soundEnabled : true,
        hideDepleted: typeof stored?.hideDepleted === 'boolean' ? stored.hideDepleted : false,
        studyMode: typeof stored?.studyMode === 'boolean' ? stored.studyMode : false,
        packs,
        vocab,
        daily: sanitizeDailyState(stored?.daily),
        streak: sanitizeStreakState(stored?.streak),
        freeHints: Number.isFinite(stored?.freeHints) && stored.freeHints >= 0 ? Math.floor(stored.freeHints) : 0
    };
}
