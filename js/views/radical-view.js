import { escapeHtml } from './tile-renderer.js';

export const CORE_RADICAL_VARIANTS = [
    { base: '人', variant: '亻', name: 'Nhân đứng', note: 'người' },
    { base: '手', variant: '扌', name: 'Tài gẩy', note: 'động tác tay' },
    { base: '心', variant: '忄', name: 'Tâm đứng', note: 'tình cảm, suy nghĩ' },
    { base: '水', variant: '氵', name: 'Ba chấm thủy', note: 'nước, chất lỏng' },
    { base: '火', variant: '灬', name: 'Bốn chấm hỏa', note: 'lửa, nấu nướng' },
    { base: '言', variant: '讠', name: 'Bộ Ngôn', note: 'lời nói, giao tiếp' },
    { base: '食', variant: '饣', name: 'Bộ Thực', note: 'đồ ăn, ăn uống' },
    { base: '金', variant: '钅', name: 'Bộ Kim', note: 'kim loại, tiền bạc' },
    { base: '刀', variant: '刂', name: 'Đao đứng', note: 'dao kéo, cắt gọt' },
    { base: '竹', variant: '⺮', name: 'Bộ Trúc', note: 'tre trúc, đồ dùng' }
];

const RADICAL_NAMES = {
    '人': 'Người', '亻': 'Nhân đứng', '女': 'Nữ', '子': 'Con nhỏ', '手': 'Tay', '扌': 'Tài gẩy',
    '心': 'Tim', '忄': 'Tâm đứng', '水': 'Nước', '氵': 'Chấm thủy', '火': 'Lửa', '灬': 'Chấm hỏa',
    '土': 'Đất', '木': 'Cây/Gỗ', '草': 'Cỏ', '艹': 'Thảo đầu', '口': 'Miệng', '日': 'Mặt trời',
    '月': 'Trăng/Thịt', '山': 'Núi', '风': 'Gió', '雨': 'Mưa', '米': 'Gạo', '食': 'Ăn',
    '饣': 'Bộ Thực', '言': 'Lời', '讠': 'Bộ Ngôn', '门': 'Cửa', '宀': 'Mái nhà', '广': 'Mái hiên',
    '辶': 'Quai xước', '竹': 'Trúc', '⺮': 'Trúc đầu', '金': 'Kim', '钅': 'Bộ Kim', '刀': 'Dao',
    '刂': 'Đao đứng', '小': 'Nhỏ', '大': 'To', '目': 'Mắt', '贝': 'Vỏ sò/Tiền', '石': 'Đá'
};

function collectDiscoveredSamples(pack, unlocked, allCachedPacks, packsState) {
    const groups = new Map();
    const seenPairs = new Set();

    const addEntries = (srcPack, charList) => {
        if (!srcPack) return;
        (charList || []).forEach(ch => {
            const item = srcPack.db[ch];
            if (!item || !Array.isArray(item.radicals)) return;
            item.radicals.forEach(rad => {
                const pairKey = `${rad}:${ch}`;
                if (seenPairs.has(pairKey)) return;
                seenPairs.add(pairKey);
                if (!groups.has(rad)) groups.set(rad, []);
                groups.get(rad).push({ char: ch, pinyin: item.pinyin, meaning: item.meaning });
            });
        });
    };

    addEntries(pack, unlocked);
    (allCachedPacks || []).forEach(other => {
        if (other.packId === pack?.packId) return;
        const list = packsState?.[other.packId]?.discovered || [];
        addEntries(other, list);
    });

    return Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
}

/**
 * Renders the Radicals & Variants reference view inside #encyclopediaGrid.
 */
export function renderRadicalsTab({ gridEl, pack, unlocked, allCachedPacks, packsState, onSpeak }) {
    if (!gridEl) return;
    gridEl.className = 'p-3.5 sm:p-5 overflow-y-auto custom-scroll space-y-5';

    const variantsHtml = CORE_RADICAL_VARIANTS.map(v => `
        <div class="rounded-xl bg-white/[0.04] border border-amber-400/20 px-2.5 py-2 flex items-center gap-2">
            <div class="font-hanzi text-lg font-black text-amber-200 shrink-0">
                ${v.base}<span class="text-purple-300/60 mx-0.5 text-xs">→</span><span class="text-emerald-300">${v.variant}</span>
            </div>
            <div class="min-w-0">
                <div class="text-[11px] font-extrabold text-amber-100 truncate">${escapeHtml(v.name)}</div>
                <div class="text-[10px] text-purple-200/75 truncate">${escapeHtml(v.note)}</div>
            </div>
        </div>
    `).join('');

    const grouped = collectDiscoveredSamples(pack, unlocked, allCachedPacks, packsState);
    const groupsHtml = grouped.length > 0
        ? grouped.map(([rad, samples]) => {
            const radLabel = RADICAL_NAMES[rad] ? `• ${escapeHtml(RADICAL_NAMES[rad])}` : '';
            const btns = samples.slice(0, 8).map(s => `
                <button type="button" data-radical-speak="${escapeHtml(s.char)}" class="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-amber-400/20 border border-white/15 text-xs transition active:scale-95" title="${escapeHtml(s.meaning)} (${escapeHtml(s.pinyin)}) — Bấm để nghe">
                    <span class="font-hanzi font-black text-amber-100">${escapeHtml(s.char)}</span>
                    <span class="text-[10px] text-emerald-300">${escapeHtml(s.pinyin)}</span>
                </button>
            `).join('');
            return `
                <div class="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex flex-col gap-2">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-baseline gap-1.5">
                            <span class="font-hanzi text-2xl font-black text-amber-300 leading-none">${escapeHtml(rad)}</span>
                            <span class="text-xs font-bold text-purple-200/85">${radLabel}</span>
                        </div>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 border border-purple-400/25">${samples.length} chữ</span>
                    </div>
                    <div class="flex flex-wrap gap-1.5">${btns}</div>
                </div>
            `;
        }).join('')
        : '<p class="text-xs text-purple-200/75">Hãy ghép thêm chữ để thu thập bộ thủ tại đây.</p>';

    gridEl.innerHTML = `
        <section>
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-2">10 Biến thể bộ thủ cốt lõi</h3>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">${variantsHtml}</div>
        </section>
        <section>
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-2">Bộ thủ đã gặp từ chữ đã mở <span class="normal-case font-medium text-purple-200/75">(Bấm chữ mẫu để nghe)</span></h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">${groupsHtml}</div>
        </section>
    `;

    gridEl.querySelectorAll('[data-radical-speak]').forEach(btn => {
        btn.addEventListener('click', () => { if (onSpeak) onSpeak(btn.dataset.radicalSpeak); });
    });
}

