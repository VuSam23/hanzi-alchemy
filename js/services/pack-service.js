import { getPackMeta, PACK_MAP } from '../config/packs.js';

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

/**
 * Looks up the resulting character for two ingredients, or null if invalid.
 */
export function lookupRecipe(pack, charA, charB) {
    if (!pack) return null;
    const key = [charA, charB].sort().join('+');
    return pack.recipeMap[key] || null;
}

