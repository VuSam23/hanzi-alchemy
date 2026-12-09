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
    const hideMeaning = studyMode && !forceShowPinyin;
    const hidePinyin = !compact && (studyMode || mastered) && !forceShowPinyin;
    const isMultiChar = item.char.length > 1;

    if (compact) {
        const badgeTxt = remainingCount > 0 ? `${remainingCount}` : '✓';
        const pcBadgeTxt = remainingCount > 0 ? `còn ${remainingCount}` : '✓ Xong';
        const badgeCls = remainingCount > 0
            ? 'text-amber-300 bg-[#1B0922]/90 border-amber-400/45'
            : 'text-emerald-300 bg-[#0A201A]/90 border-emerald-400/45';

        return `
            <div class="flex flex-col items-center text-center w-full min-w-0 py-1.5 px-1 sm:hidden">
                <div class="relative inline-flex items-center justify-center w-9 h-9 shrink-0">
                    ${renderIconHtml(item.icon, 32, 'el-icon pointer-events-none w-8 h-8')}
                    <span data-sb-badge="mobile" class="absolute -top-1 -right-2.5 text-[8px] font-extrabold border px-1 rounded-full leading-tight ${badgeCls}">${badgeTxt}</span>
                </div>
                <span data-sb-hanzi="mobile" class="font-hanzi ${isMultiChar ? 'text-[13px]' : 'text-[16px]'} font-black text-purple-100 hanzi-text-shadow leading-tight mt-0.5">${item.char}</span>
                <span class="sidebar-meaning text-[10px] font-bold text-amber-50/95 leading-tight mt-0.5 ${hideMeaning ? 'hidden' : ''}">${item.meaning}</span>
            </div>
            <div class="hidden sm:flex items-center justify-between gap-3 w-full min-w-0">
                ${renderIconHtml(item.icon, 42, 'el-icon pointer-events-none w-[42px] h-[42px] shrink-0')}
                <div data-sb-center="pc" class="flex-1 min-w-0 text-left">
                    <div class="sidebar-meaning text-sm font-semibold text-slate-100 truncate ${hideMeaning ? 'hidden' : ''}">${item.meaning}</div>
                    <div data-sb-hanzi="pc" class="font-hanzi text-base font-bold text-amber-300/90 leading-tight mt-0.5">${item.char}</div>
                </div>
                <span data-sb-badge="pc" class="shrink-0 inline-flex items-center text-[10px] font-extrabold border px-2 py-0.5 rounded-full leading-tight ${badgeCls}">${pcBadgeTxt}</span>
            </div>
        `;
    }

    const hanziSizeClass = hideMeaning
        ? (isMultiChar ? 'text-[20px]' : 'text-[25px]')
        : (isMultiChar ? 'text-[17px]' : 'text-[21px]');

    return `
        <div class="relative w-[64px] h-[64px] flex items-center justify-center pointer-events-none">
            ${renderIconHtml(item.icon, 60, 'el-icon pointer-events-none')}
            <span class="pinyin-label absolute -top-1 -right-2 px-1.5 py-0.5 rounded-md bg-[#140618]/90 border border-amber-400/35 text-[9px] font-bold ${pinyinColor} leading-none shadow ${hidePinyin ? 'hidden' : ''}">${item.pinyin}</span>
        </div>
        <div class="text-center leading-tight pointer-events-none mt-0.5 w-full px-0.5">
            <div class="hanzi-char-label font-hanzi ${hanziSizeClass} font-black text-amber-200 hanzi-text-shadow leading-none transition-all">${item.char}</div>
            <div class="meaning-label text-[11px] font-extrabold text-amber-50 hanzi-text-shadow truncate mt-0.5 ${hideMeaning ? 'hidden' : ''}">${item.meaning}</div>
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

