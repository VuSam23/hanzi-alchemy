import { DEFAULT_PACK_ID, PACK_MAP } from '../config/packs.js';
import { CURRENT_SCHEMA_VERSION } from '../models/state-migrate.js';

const STORAGE_KEY = 'hanzi_alchemy_state_v2';
const LEGACY_STORAGE_KEY = 'hanzi_concept_alchemy_v1';
export { CURRENT_SCHEMA_VERSION };
const MAX_BACKUP_BYTES = 1024 * 1024;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Reads multi-pack state from localStorage with legacy v1 migration.
 */
export function readStoredState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                return parsed;
            }
        }

        // Migrate single-pack legacy state from prototype.html into 'nature'
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
            const legacy = JSON.parse(legacyRaw);
            if (legacy && Array.isArray(legacy.unlocked)) {
                return {
                    schemaVersion: CURRENT_SCHEMA_VERSION,
                    activePackId: DEFAULT_PACK_ID,
                    soundEnabled: typeof legacy.soundEnabled === 'boolean' ? legacy.soundEnabled : true,
                    hideDepleted: typeof legacy.hideDepleted === 'boolean' ? legacy.hideDepleted : false,
                    studyMode: typeof legacy.studyMode === 'boolean' ? legacy.studyMode : false,
                    packs: {
                        [DEFAULT_PACK_ID]: {
                            unlocked: legacy.unlocked,
                            xp: typeof legacy.xp === 'number' ? legacy.xp : 0,
                            mastery: (legacy.mastery && typeof legacy.mastery === 'object') ? legacy.mastery : {},
                            newUnlockCount: typeof legacy.newUnlockCount === 'number' ? legacy.newUnlockCount : 0
                        }
                    }
                };
            }
        }
    } catch (e) {
        console.warn('Could not read localStorage:', e);
    }
    return null;
}

/**
 * Persists multi-pack state safely to localStorage.
 */
export function writeStoredState(payload) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            schemaVersion: CURRENT_SCHEMA_VERSION,
            ...payload
        }));
        return true;
    } catch (e) {
        console.warn('Could not save localStorage:', e);
        return false;
    }
}

/**
 * Triggers a JSON download containing progress across all packs.
 */
export function downloadBackupJSON(payload, filename = 'hanzi-alchemy-backup.json') {
    const blob = new Blob([JSON.stringify({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        ...payload
    }, null, 2)], { type: 'application/json' });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Parses and validates an imported backup file (supports both v4 multi-pack and legacy v1/v3 single-pack).
 */
export function parseBackupFile(file) {
    return new Promise((resolve, reject) => {
        if (file && file.size > MAX_BACKUP_BYTES) {
            reject(new Error('Backup file exceeds 1MB limit'));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result || ''));
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    throw new Error('Invalid JSON object');
                }

                // Multi-pack format (v4 / v5)
                if (parsed.packs && typeof parsed.packs === 'object' && !Array.isArray(parsed.packs)) {
                    const validPacks = {};
                    Object.keys(parsed.packs).forEach(pid => {
                        const rawP = parsed.packs[pid];
                        if (!FORBIDDEN_KEYS.has(pid) && Object.prototype.hasOwnProperty.call(PACK_MAP, pid)
                            && rawP && (Array.isArray(rawP.discovered) || Array.isArray(rawP.unlocked))) {
                            validPacks[pid] = rawP;
                        }
                    });
                    if (Object.keys(validPacks).length === 0) {
                        throw new Error('No valid pack progress found');
                    }
                    resolve({ isMultiPack: true, data: { ...parsed, packs: validPacks } });
                    return;
                }

                // Legacy single-pack format (prototype.html) -> map to 'nature'
                if (Array.isArray(parsed.unlocked)) {
                    resolve({ isMultiPack: false, data: parsed });
                    return;
                }

                throw new Error('Unsupported backup format');
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsText(file);
    });
}

