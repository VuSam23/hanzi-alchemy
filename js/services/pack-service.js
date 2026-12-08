import { getPackMeta, PACK_MAP, PACK_REGISTRY } from '../config/packs.js';

const packCache = new Map();

/**
 * Builds symmetric recipe lookup and ingredient usage index for a pack.
 */
function compilePack(raw) {
    if (!raw || typeof raw !== 'object' || !raw.elements || !Array.isArray(raw.baseElements)) {
        throw new Error('Cấu trúc dữ liệu gói không hợp lệ.');
    }

    const db = raw.elements;
    const allKeys = Object.keys(db);
    const baseElements = raw.baseElements.filter(c => Boolean(db[c]));
    const recipeMap = {};
    const usesMap = {};

    allKeys.forEach(k => {
        usesMap[k] = [];
    });

    allKeys.forEach(k => {
        const item = db[k];
        if (item.type === 'forged' && Array.isArray(item.recipe) && item.recipe.length === 2) {
            const [a, b] = item.recipe;
            const pairKey = [a, b].sort().join('+');
            recipeMap[pairKey] = k;
            if (usesMap[a] && !usesMap[a].includes(k)) usesMap[a].push(k);
            if (usesMap[b] && !usesMap[b].includes(k)) usesMap[b].push(k);
        }
    });

    const tierLabels = (raw.tierLabels && typeof raw.tierLabels === 'object')
        ? raw.tierLabels
        : { '1': 'Tầng 1', '2': 'Tầng 2', '3': 'Tầng 3' };

    return {
        packId: raw.packId,
        title: raw.title || raw.packId,
        description: raw.description || '',
        baseElements,
        tierLabels,
        db,
        allKeys,
        totalChars: allKeys.length,
        recipeMap,
        usesMap
    };
}

/**
 * Fetches and compiles a pack JSON by packId, using in-memory cache when available.
 */
export async function loadPack(packId) {
    const meta = getPackMeta(packId);
    if (packCache.has(meta.id)) {
        return packCache.get(meta.id);
    }

    const response = await fetch(meta.file, { cache: 'no-cache' });
    if (!response.ok) {
        throw new Error(`Không thể tải ${meta.file} (HTTP ${response.status})`);
    }

    const raw = await response.json();
    const compiled = compilePack(raw);
    packCache.set(meta.id, compiled);
    return compiled;
}

/**
 * Returns cached compiled pack synchronously if already loaded, else null.
 */
export function getCachedPack(packId) {
    return PACK_MAP[packId] ? (packCache.get(packId) || null) : null;
}

export async function preloadAllPacks() {
    await Promise.all(PACK_REGISTRY.map(meta => loadPack(meta.id).catch(() => null)));
    return getAllCachedPacks();
}

export function getAllCachedPacks() {
    return PACK_REGISTRY.map(m => packCache.get(m.id)).filter(Boolean);
}

/**
 * Counts unique unlocked words per HSK tier using cached packs + user vocab/discovered sets.
 */
export function computeHskCoverage(packsState = {}, vocab = {}) {
    const hskByChar = {};
    getAllCachedPacks().forEach(pack => {
        pack.allKeys.forEach(k => {
            const hsk = pack.db[k]?.hsk;
            if (typeof hsk === 'number' && (!hskByChar[k] || hsk < hskByChar[k])) {
                hskByChar[k] = hsk;
            }
        });
    });

    const uniqueUnlocked = new Set(Object.keys(vocab || {}));
    PACK_REGISTRY.forEach(meta => {
        const list = packsState?.[meta.id]?.discovered || packsState?.[meta.id]?.unlocked || [];
        if (Array.isArray(list)) list.forEach(ch => uniqueUnlocked.add(ch));
    });

    let hsk1 = 0;
    let hsk2 = 0;
    let hsk3Plus = 0;
    uniqueUnlocked.forEach(ch => {
        const lvl = hskByChar[ch];
        if (lvl === 1) hsk1 += 1;
        else if (lvl === 2) hsk2 += 1;
        else if (lvl >= 3) hsk3Plus += 1;
    });
    return { hsk1, hsk2, hsk3Plus };
}

/**
 * Looks up the resulting character for two ingredients, or null if invalid.
 */
export function lookupRecipe(pack, charA, charB) {
    if (!pack) return null;
    const key = [charA, charB].sort().join('+');
    return pack.recipeMap[key] || null;
}

