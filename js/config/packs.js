/**
 * Registry of available theme packs.
 * All paths use relative './' so they work on GitHub Pages subpaths.
 */
export const DEFAULT_PACK_ID = 'nature';

export const PACK_REGISTRY = [
    {
        id: 'nature',
        label: 'Thiên Nhiên',
        fullTitle: 'Thiên Nhiên & Đời Sống',
        icon: '🌿',
        file: './data/pack_nature.json'
    },
    {
        id: 'antonyms',
        label: 'Đối Nghĩa',
        fullTitle: 'Thế Giới Đối Nghĩa',
        icon: '☯️',
        file: './data/pack_antonyms.json'
    },
    {
        id: 'kitchen',
        label: 'Ẩm Thực',
        fullTitle: 'Ẩm Thực & Bếp Núc',
        icon: '🍜',
        file: './data/pack_kitchen.json'
    },
    {
        id: 'human',
        label: 'Con Người',
        fullTitle: 'Con Người & Gia Đình',
        icon: '🏡',
        file: './data/pack_human.json'
    }
];

export const PACK_MAP = Object.fromEntries(PACK_REGISTRY.map(p => [p.id, p]));

/**
 * Returns pack metadata by id, falling back to the default pack.
 */
export function getPackMeta(packId) {
    return PACK_MAP[packId] || PACK_MAP[DEFAULT_PACK_ID];
}

