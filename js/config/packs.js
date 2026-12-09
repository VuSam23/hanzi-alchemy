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
    },
    {
        id: 'work_hsk3',
        label: 'Công Việc',
        fullTitle: 'Công Việc & Giao Tiếp (HSK 3)',
        icon: '💼',
        iconId: 'fluent-emoji-flat:briefcase',
        file: './data/pack_work_hsk3.json'
    },
    {
        id: 'life_hsk3',
        label: 'Đời Sống',
        fullTitle: 'Đời Sống & Sức Khỏe (HSK 3)',
        icon: '💚',
        iconId: 'fluent-emoji-flat:green-heart',
        file: './data/pack_life_hsk3.json'
    },
    {
        id: 'city_hsk3',
        label: 'Thành Phố',
        fullTitle: 'Di Chuyển & Thành Phố (HSK 3)',
        icon: '🏙️',
        iconId: 'fluent-emoji-flat:cityscape',
        file: './data/pack_city_hsk3.json'
    }
];

export const PACK_MAP = Object.fromEntries(PACK_REGISTRY.map(p => [p.id, p]));

/**
 * Returns pack metadata by id, falling back to the default pack.
 */
export function getPackMeta(packId) {
    return PACK_MAP[packId] || PACK_MAP[DEFAULT_PACK_ID];
}

