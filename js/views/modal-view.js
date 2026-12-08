import { PACK_REGISTRY } from '../config/packs.js';
import { escapeHtml, renderIconHtml } from './tile-renderer.js';

/**
 * Manages Quest Bar, Hint Banner, Discovery/Status/Rift Toasts,
 * Encyclopedia Modal (with Pack Switcher & evolution branches), Reset Modal, and Loading Overlay.
 */
export class ModalView {
    constructor() {
        this.toastTimer = null;
    }

    showLoading(message = 'Đang nạp gói dữ liệu...') {
        const overlay = document.getElementById('packLoadingOverlay');
        const spinner = document.getElementById('packLoadingSpinner');
        const text = document.getElementById('packLoadingText');
        const retry = document.getElementById('btnRetryPack');
        if (!overlay) return;
        spinner.textContent = '⚗️';
        spinner.classList.add('animate-pulse');
        text.textContent = message;
        retry.classList.add('hidden');
        overlay.classList.remove('hidden');
    }

    showLoadError(message) {
        const overlay = document.getElementById('packLoadingOverlay');
        const spinner = document.getElementById('packLoadingSpinner');
        const text = document.getElementById('packLoadingText');
        const retry = document.getElementById('btnRetryPack');
        if (!overlay) return;
        spinner.textContent = '⚠️';
        spinner.classList.remove('animate-pulse');
        text.textContent = message;
        retry.classList.remove('hidden');
        overlay.classList.remove('hidden');
    }

    hideLoading() {
        const overlay = document.getElementById('packLoadingOverlay');
        if (overlay) overlay.classList.add('hidden');
    }

    showHintBanner(text) {
        const banner = document.getElementById('hintBanner');
        document.getElementById('hintBannerText').textContent = text;
        banner.classList.remove('hidden');
    }

    hideHintBanner() {
        document.getElementById('hintBanner').classList.add('hidden');
    }

    hideToast() {
        document.getElementById('discoveryToast').classList.add('hidden');
    }

    showToastHtml(html, durationMs) {
        const toast = document.getElementById('discoveryToast');
        if (this.toastTimer) clearTimeout(this.toastTimer);
        toast.innerHTML = html;

        const closeBtn = toast.querySelector('[data-close-toast]');
        if (closeBtn) closeBtn.addEventListener('click', () => this.hideToast());

        toast.classList.remove('hidden', 'animate-toast-up');
        void toast.offsetWidth;
        toast.classList.add('animate-toast-up');
        this.toastTimer = setTimeout(() => this.hideToast(), durationMs);
    }

    showDiscoveryToast({ item, itemA, itemB, isNew, combo, onSpeak }) {
        const badges = [];
        if (isNew) {
            const comboTag = combo >= 2 ? ` • Combo x${combo}` : '';
            badges.push(`<span class="px-1.5 py-0.5 rounded-md bg-amber-400 text-[#1E0B24] text-[10px] font-extrabold">MỚI +20 XP${comboTag}</span>`);
        }

        this.showToastHtml(`
            <div class="flex items-start gap-3">
                <button data-speak-char="${item.char}" type="button" class="flex flex-col items-center justify-center shrink-0 hover:scale-105 transition active:scale-95 bg-white/5 border border-amber-400/25 rounded-2xl px-2.5 py-2" title="Bấm để nghe phát âm tiếng Trung">
                    ${renderIconHtml(item.icon, 38, 'el-icon')}
                    <span class="text-[10px] font-bold text-emerald-300 mt-1">🔊 Nghe</span>
                </button>
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[11px] font-bold text-purple-200/90 bg-white/10 px-2 py-0.5 rounded-md">${itemA.meaning} + ${itemB.meaning}</span>
                        ${badges.join('')}
                    </div>
                    <div class="flex items-baseline gap-2 flex-wrap mt-1">
                        <span class="font-hanzi text-2xl sm:text-3xl font-black text-amber-200 leading-none">${item.char}</span>
                        <span class="text-sm font-extrabold text-emerald-300">${item.pinyin}</span>
                        <span class="text-[11px] font-bold text-amber-300/90 bg-amber-500/15 border border-amber-400/25 px-1.5 py-0.5 rounded">Hán-Việt: ${item.hanviet}</span>
                    </div>
                    <div class="text-xs sm:text-sm font-extrabold text-amber-50 mt-0.5">${item.meaning}</div>
                    <p class="text-[11px] text-purple-100/85 mt-1 pt-1 border-t border-white/10 leading-snug">🧩 ${item.structure}</p>
                </div>
                <button data-close-toast type="button" class="self-start text-purple-300/60 hover:text-white text-xs p-1">✕</button>
            </div>
        `, 9000);

        const speakBtn = document.querySelector('#discoveryToast [data-speak-char]');
        if (speakBtn && onSpeak) speakBtn.addEventListener('click', () => onSpeak(item.char));
    }

    showRiftRewardToast(item) {
        this.showToastHtml(`
            <div class="flex items-center gap-3">
                ${renderIconHtml(item.icon, 44, 'el-icon shrink-0')}
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                        <span class="px-2 py-0.5 rounded-md bg-purple-500 text-white text-[10px] font-extrabold">🔮 PHONG ẤN VẾT NỨT</span>
                        <span class="px-1.5 py-0.5 rounded-md bg-emerald-400 text-[#0A201A] text-[10px] font-extrabold">+150 XP</span>
                    </div>
                    <div class="text-xs sm:text-sm font-extrabold text-amber-50 mt-1">
                        <span class="font-hanzi text-base text-amber-300">${item.char}</span> (${item.pinyin}) — ${item.meaning}
                    </div>
                    <p class="text-[11px] text-purple-200/80 mt-0.5">Trí nhớ tuyệt vời! Bạn đã củng cố thành công mặt chữ này.</p>
                </div>
                <button data-close-toast type="button" class="self-start text-purple-300/60 hover:text-white text-xs p-1">✕</button>
            </div>
        `, 5500);
    }

    showStatusToast(title, message, isError = false) {
        const badgeClass = isError
            ? 'bg-rose-500/25 text-rose-200 border border-rose-400/45'
            : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40';
        this.showToastHtml(`
            <div class="flex items-start gap-2.5">
                <div class="min-w-0 flex-1">
                    <span class="inline-block px-2 py-0.5 rounded-md text-[11px] font-extrabold ${badgeClass}">${escapeHtml(title)}</span>
                    <p class="text-xs text-purple-100/90 mt-1.5 leading-snug">${escapeHtml(message)}</p>
                </div>
                <button data-close-toast type="button" class="self-start text-purple-300/60 hover:text-white text-xs p-1">✕</button>
            </div>
        `, 4500);
    }

    isEncyclopediaOpen() {
        const modal = document.getElementById('encyclopediaModal');
        return modal && !modal.classList.contains('hidden');
    }

    openEncyclopedia({ pack, unlocked, activePackId, getPackSummary, onSelectPack, onSpeak }) {
        const modal = document.getElementById('encyclopediaModal');
        const grid = document.getElementById('encyclopediaGrid');
        const switcher = document.getElementById('packSwitcher');

        document.getElementById('encyclopediaSub').textContent =
            `${pack.title} • Đã khám phá ${unlocked.length} / ${pack.totalChars} từ • Bấm vào từ đã mở để nghe`;

        const quizBtn = document.getElementById('btnQuickQuiz');
        if (quizBtn) {
            const canQuiz = unlocked.length >= 4;
            quizBtn.disabled = !canQuiz;
            quizBtn.title = canQuiz
                ? 'Ôn tập nhanh 5 câu trắc nghiệm từ đã mở'
                : `Cần mở tối thiểu 4 từ để ôn nhanh (${unlocked.length}/4)`;
        }

        switcher.innerHTML = PACK_REGISTRY.map(meta => {
            const isActive = meta.id === activePackId;
            const summary = getPackSummary(meta.id);
            const badge = summary.unlockedCount > 0 ? `<span class="opacity-75 text-[10px]">(${summary.unlockedCount})</span>` : '';
            const cls = isActive
                ? 'bg-amber-400 text-[#1E0B24] border-amber-300 shadow-md'
                : 'bg-white/5 hover:bg-white/10 text-purple-100 border-white/15';
            return `
                <button type="button" data-pack-id="${meta.id}" class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold transition active:scale-95 ${cls}">
                    <span>${meta.icon}</span>
                    <span>${meta.label}</span>
                    ${badge}
                </button>
            `;
        }).join('');

        switcher.querySelectorAll('[data-pack-id]').forEach(btn => {
            btn.addEventListener('click', () => onSelectPack(btn.dataset.packId));
        });

        grid.innerHTML = pack.allKeys.map(k => {
            const item = pack.db[k];
            if (!unlocked.includes(k)) {
                const tierLabel = pack.tierLabels[String(item.tier)] || `Tầng ${item.tier}`;
                return `
                    <div class="rounded-2xl border border-dashed border-purple-400/25 bg-[#16071B]/60 p-3 flex items-center gap-3 opacity-75">
                        <div class="w-12 h-12 rounded-xl bg-purple-950/80 border border-purple-500/25 flex items-center justify-center font-extrabold text-xl text-purple-300/50 shrink-0">?</div>
                        <div class="min-w-0">
                            <div class="text-xs font-bold text-purple-200/75 truncate">Nghĩa: ${item.meaning}</div>
                            <div class="text-[11px] text-amber-300/70 mt-0.5">🔒 ${tierLabel}</div>
                        </div>
                    </div>
                `;
            }

            const isForged = item.type === 'forged';
            const formulaTag = isForged
                ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-200 border border-amber-400/30">${pack.db[item.recipe[0]].meaning} + ${pack.db[item.recipe[1]].meaning}</span>`
                : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">Nguyên tố gốc</span>`;

            const evolutions = pack.usesMap[item.char] || [];
            const evolutionHtml = evolutions.length > 0 ? `
                <div class="border-t border-white/10 pt-2">
                    <div class="text-[10px] font-bold text-purple-300/80 mb-1.5">Nhánh tiến hóa:</div>
                    <div class="flex flex-wrap gap-1.5">
                        ${evolutions.map(resKey => {
                            if (unlocked.includes(resKey)) {
                                const [rA, rB] = pack.db[resKey].recipe;
                                const partner = rA === item.char ? rB : rA;
                                return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 font-hanzi">${item.char} + ${partner} = ${resKey}</span>`;
                            }
                            return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border border-dashed border-purple-400/35 text-purple-300/65 bg-purple-950/40 font-hanzi">${item.char} + ? = ?</span>`;
                        }).join('')}
                    </div>
                </div>
            ` : '';

            return `
                <div data-ency-char="${item.char}" class="rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-3 cursor-pointer transition flex flex-col justify-between gap-2">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            <div class="w-12 h-12 flex items-center justify-center shrink-0">
                                ${renderIconHtml(item.icon, 44, 'el-icon')}
                            </div>
                            <div>
                                <div class="flex items-baseline gap-1.5 flex-wrap">
                                    <span class="font-hanzi text-xl font-black text-amber-100 leading-none">${item.char}</span>
                                    <span class="text-xs font-extrabold text-emerald-300">${item.pinyin}</span>
                                    ${item.hsk ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 border border-purple-400/30">HSK ${escapeHtml(item.hsk)}</span>` : ''}
                                    <span class="text-[11px] opacity-75">🔊</span>
                                </div>
                                <div class="text-xs font-extrabold text-purple-100 mt-0.5">${item.meaning} <span class="font-semibold text-amber-300/80">(${item.hanviet})</span></div>
                            </div>
                        </div>
                        ${formulaTag}
                    </div>
                    <div class="border-t border-white/10 pt-2">
                        <p class="text-[11px] text-purple-100/80 leading-relaxed">🧩 ${item.structure}</p>
                    </div>
                    ${evolutionHtml}
                </div>
            `;
        }).join('');

        grid.querySelectorAll('[data-ency-char]').forEach(card => {
            card.addEventListener('click', () => onSpeak(card.dataset.encyChar));
        });

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closeEncyclopedia() {
        const modal = document.getElementById('encyclopediaModal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    openResetModal(packTitle) {
        const desc = document.getElementById('resetModalDesc');
        if (desc) {
            desc.textContent = `Toàn bộ từ vựng đã mở khóa, điểm XP và nguyên tố trên bàn của gói "${packTitle}" sẽ được đặt lại về nguyên tố khởi đầu.`;
        }
        const modal = document.getElementById('resetModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closeResetModal() {
        const modal = document.getElementById('resetModal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

