/**
 * Shared tile HTML rendering, label visibility (Study Mode / Mastery), and particle effects.
 */

export function stripAccents(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function renderIconHtml(icon, size, extraClass = 'el-icon') {
    const src = String(icon || '');
    if (src.startsWith('./') || src.startsWith('assets/')) {
        return `<img src="${escapeHtml(src)}" width="${size}" height="${size}" alt="" draggable="false" class="${extraClass}" style="width:${size}px;height:${size}px">`;
    }
    return `<iconify-icon icon="${escapeHtml(src)}" width="${size}" height="${size}" class="${extraClass}"></iconify-icon>`;
}

export function getTileInnerHtml(item, {
    compact = false,
    forceShowPinyin = false,
    remainingCount = 0,
    studyMode = false,
    mastered = false
} = {}) {
    const isForged = item.type === 'forged';
    const pinyinColor = isForged ? 'text-amber-300' : 'text-emerald-300';
    const hideMeaning = !compact && studyMode && !forceShowPinyin;
    const hidePinyin = !compact && (studyMode || mastered) && !forceShowPinyin;
    const isMultiChar = item.char.length > 1;

    if (compact) {
        const statusBadge = remainingCount > 0
            ? `<span class="shrink-0 text-[9px] font-extrabold text-amber-300 bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 rounded-full">còn ${remainingCount}</span>`
            : `<span class="shrink-0 text-[9px] font-extrabold text-emerald-300 bg-emerald-500/20 border border-emerald-400/35 px-1.5 py-0.5 rounded-full">✓ Xong</span>`;

        return `
            <div class="flex items-center gap-1.5 sm:gap-2.5 w-full min-w-0 py-1 px-1">
                <div class="w-[42px] h-[42px] flex items-center justify-center shrink-0">
                    ${renderIconHtml(item.icon, 42, 'el-icon pointer-events-none')}
                </div>
                <div class="min-w-0 flex-1 text-left">
                    <div class="flex items-center justify-between gap-1">
                        <span class="text-xs sm:text-[13px] font-extrabold text-amber-50 truncate">${item.meaning}</span>
                        ${statusBadge}
                    </div>
                    <div class="flex items-baseline gap-1.5 leading-none mt-1">
                        <span class="font-hanzi ${isMultiChar ? 'text-[15px]' : 'text-[18px]'} font-black text-purple-100 hanzi-text-shadow shrink-0">${item.char}</span>
                        <span class="text-[11px] font-bold ${pinyinColor} truncate">${item.pinyin}</span>
                    </div>
                </div>
            </div>
        `;
    }

    const hanziSizeClass = hideMeaning
        ? (isMultiChar ? 'text-[20px]' : 'text-[25px]')
        : (isMultiChar ? 'text-[17px]' : 'text-[21px]');

    return `
        <div class="w-[64px] h-[64px] flex items-center justify-center pointer-events-none">
            ${renderIconHtml(item.icon, 64, 'el-icon pointer-events-none')}
        </div>
        <div class="text-center leading-tight pointer-events-none mt-0.5 w-full px-0.5">
            <div class="meaning-label text-[12px] font-extrabold text-amber-50 hanzi-text-shadow truncate ${hideMeaning ? 'hidden' : ''}">${item.meaning}</div>
            <div class="flex items-baseline justify-center gap-1 leading-none mt-0.5">
                <span class="hanzi-char-label font-hanzi ${hanziSizeClass} font-black text-amber-200 hanzi-text-shadow transition-all">${item.char}</span>
                <span class="pinyin-label text-[10px] font-bold ${pinyinColor} hanzi-text-shadow ${hidePinyin ? 'hidden' : ''}">${item.pinyin}</span>
            </div>
        </div>
    `;
}

export function applyTileLabelVisibility(el, char, { studyMode = false, mastered = false, forceReveal = false } = {}) {
    const hideMeaning = studyMode && !forceReveal;
    const hidePinyin = (studyMode || mastered) && !forceReveal;
    const isMultiChar = char.length > 1;

    const meaningEl = el.querySelector('.meaning-label');
    const pinyinEl = el.querySelector('.pinyin-label');
    const hanziEl = el.querySelector('.hanzi-char-label');

    if (meaningEl) meaningEl.classList.toggle('hidden', hideMeaning);
    if (pinyinEl) pinyinEl.classList.toggle('hidden', hidePinyin);
    if (hanziEl) {
        hanziEl.classList.remove('text-[17px]', 'text-[20px]', 'text-[21px]', 'text-[25px]');
        hanziEl.classList.add(
            hideMeaning
                ? (isMultiChar ? 'text-[20px]' : 'text-[25px]')
                : (isMultiChar ? 'text-[17px]' : 'text-[21px]')
        );
    }
}

export function spawnShockwaveRing(cx, cy) {
    const ring = document.createElement('div');
    ring.className = 'merge-ring';
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 650);
}

export function spawnFireworks(cx, cy, count = 20) {
    const colors = ['#FACC15', '#34D399', '#F472B6', '#FBBF24', '#A78BFA', '#FFFBEB'];
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const dist = 42 + Math.random() * 88;
        const size = 5 + Math.random() * 6;
        p.style.left = `${cx}px`;
        p.style.top = `${cy}px`;
        p.style.width = `${size}px`;
        p.style.height = `${size}px`;
        p.style.backgroundColor = colors[i % colors.length];
        p.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
        p.style.setProperty('--ty', `${Math.sin(angle) * dist}px`);
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 850);
    }
}

