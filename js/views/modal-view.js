import { PACK_REGISTRY } from '../config/packs.js';
import { escapeHtml, renderIconHtml } from './tile-renderer.js';
import { renderRadicalsTab } from './radical-view.js';
import { closeModalWithFocus, openModalWithFocus } from './settings-modal.js';

export class ModalView {
    constructor() {
        this.toastTimer = null;
        this.encyMode = 'vocab';
        this.lastEncyArgs = null;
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
        if (this.toastTimer) { clearTimeout(this.toastTimer); this.toastTimer = null; }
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

    showUndoClearToast(onUndo) {
        this.showToastHtml(`<div class="flex items-center justify-between gap-3"><span class="text-xs font-bold text-amber-100">🧹 Đã dọn bàn — Hoàn tác (5s)</span><div class="flex items-center gap-1.5 shrink-0"><button data-undo-clear type="button" class="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1E0B24] text-xs font-extrabold transition">Hoàn tác</button><button data-close-toast type="button" class="text-purple-300/60 hover:text-white text-xs p-1">✕</button></div></div>`, 5000);
        const btn = document.querySelector('#discoveryToast [data-undo-clear]');
        if (btn && onUndo) btn.addEventListener('click', () => { this.hideToast(); onUndo(); });
    }

    showDiscoveryToast({ item, itemA, itemB, isNew, combo, onSpeak }) {
        const badges = [];
        if (isNew) {
            const comboTag = combo >= 2 ? ` • Combo x${combo}` : '';
            badges.push(`<span class="px-1.5 py-0.5 rounded-md bg-amber-400 text-[#1E0B24] text-[10px] font-extrabold">MỚI +20 XP${comboTag}</span>`);
        }

        this.showToastHtml(`
            <div class="flex items-start gap-2.5 sm:gap-3 min-w-0">
                <button data-speak-char="${item.char}" type="button" class="w-11 h-11 sm:w-16 sm:h-16 flex flex-col items-center justify-center shrink-0 hover:scale-105 transition active:scale-95 bg-white/5 border border-amber-400/25 rounded-2xl p-1 sm:px-2 sm:py-1.5" title="Bấm để nghe phát âm tiếng Trung">
                    ${renderIconHtml(item.icon, 30, 'el-icon w-7 h-7 sm:w-9 sm:h-9')}
                    <span class="text-[9px] sm:text-[10px] font-bold text-emerald-300 leading-none mt-0.5">🔊</span>
                </button>
                <div class="min-w-0 flex-1 break-words">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[11px] font-bold text-purple-200/90 bg-white/10 px-2 py-0.5 rounded-md">${itemA.meaning} + ${itemB.meaning}</span>
                        ${badges.join('')}
                    </div>
                    <div class="flex items-baseline gap-1.5 sm:gap-2 flex-wrap mt-1">
                        <span class="font-hanzi text-2xl sm:text-3xl font-black text-amber-200 leading-none">${item.char}</span>
                        <span class="text-sm font-extrabold text-emerald-300">${item.pinyin}</span>
                        <span class="text-[11px] font-bold text-amber-300/90 bg-amber-500/15 border border-amber-400/25 px-1.5 py-0.5 rounded">Hán-Việt: ${item.hanviet}</span>
                    </div>
                    <div class="text-xs sm:text-sm font-extrabold text-amber-50 mt-0.5 break-words">${item.meaning}</div>
                    <p class="text-[11px] text-purple-100/85 mt-1 pt-1 border-t border-white/10 leading-snug break-words">🧩 ${item.structure}</p>
                </div>
                <button data-close-toast type="button" class="self-start shrink-0 text-purple-300/60 hover:text-white text-xs p-1">✕</button>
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
                        <span class="px-1.5 py-0.5 rounded-md bg-amber-400 text-[#1E0B24] text-[10px] font-extrabold">+1 💡 Gợi ý Vàng</span>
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

    updateQuizDueBadge(unlockedCount, dueCount = 0) {
        const quizBtn = document.getElementById('btnQuickQuiz');
        const badgeEl = document.getElementById('quizDueBadge');
        if (!quizBtn) return;
        const canQuiz = unlockedCount >= 4;
        quizBtn.disabled = !canQuiz;
        quizBtn.title = canQuiz
            ? (dueCount > 0 ? `${dueCount} từ đến hạn ôn SRS` : 'Ôn tập nhanh 5 câu trắc nghiệm từ đã mở')
            : `Cần mở tối thiểu 4 từ để ôn nhanh (${unlockedCount}/4)`;
        if (badgeEl) {
            badgeEl.textContent = dueCount > 99 ? '99+' : String(dueCount);
            badgeEl.classList.toggle('hidden', !canQuiz || dueCount <= 0);
        }
    }

    setEncyclopediaMode(mode) {
        this.encyMode = mode === 'radicals' ? 'radicals' : 'vocab';
        const btnV = document.getElementById('btnModeVocab');
        const btnR = document.getElementById('btnModeRadicals');
        const onCls = 'min-h-[36px] px-2 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold transition bg-amber-400 text-[#1E0B24]';
        const offCls = 'min-h-[36px] px-2 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold transition text-purple-200/80 hover:text-white';
        if (btnV) { btnV.className = this.encyMode === 'vocab' ? onCls : offCls; btnV.setAttribute('aria-pressed', String(this.encyMode === 'vocab')); }
        if (btnR) { btnR.className = this.encyMode === 'radicals' ? onCls : offCls; btnR.setAttribute('aria-pressed', String(this.encyMode === 'radicals')); }
    }

    buildVocabCard(k, { pack, unlocked, isKnown, isMastered, onToggleKnown }) {
        const item = pack.db[k];
        if (!unlocked.includes(k)) {
            const tierLabel = pack.tierLabels[String(item.tier)] || `Tầng ${item.tier}`;
            return `<div class="rounded-2xl border border-dashed border-purple-400/25 bg-[#16071B]/60 p-3 flex items-center gap-3 opacity-75">
                <div class="w-12 h-12 rounded-xl bg-purple-950/80 border border-purple-500/25 flex items-center justify-center font-extrabold text-xl text-purple-300/50 shrink-0">?</div>
                <div class="min-w-0"><div class="text-xs font-bold text-purple-200/75 truncate">Nghĩa: ${item.meaning}</div><div class="text-[11px] text-amber-300/70 mt-0.5">🔒 ${tierLabel}</div></div>
            </div>`;
        }
        const evolutions = pack.usesMap[item.char] || [];
        const evoHtml = evolutions.length > 0 ? `<div class="border-t border-white/10 pt-2"><div class="text-[10px] font-bold text-purple-300/80 mb-1">Nhánh tiến hóa:</div><div class="flex flex-wrap gap-1.5">${evolutions.map(resKey => {
            if (unlocked.includes(resKey)) {
                const [rA, rB] = pack.db[resKey].recipe;
                return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 font-hanzi">${item.char} + ${rA === item.char ? rB : rA} = ${resKey}</span>`;
            }
            return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border border-dashed border-purple-400/35 text-purple-300/65 bg-purple-950/40 font-hanzi">${item.char} + ? = ?</span>`;
        }).join('')}</div></div>` : '';

        const known = Boolean(isKnown && isKnown(item.char));
        const mastered = known || Boolean(isMastered && isMastered(item.char));
        const srsBadge = `<span data-srs-badge="${escapeHtml(item.char)}" class="text-[10px] font-bold px-1.5 py-0.5 rounded border ${mastered ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' : 'bg-amber-500/15 text-amber-200 border-amber-400/30'}">${mastered ? 'Đã thuộc' : 'Cần ôn'}</span>`;
        const knownBtn = onToggleKnown ? `<button type="button" data-mark-known="${escapeHtml(item.char)}" aria-pressed="${known ? 'true' : 'false'}" class="min-h-[32px] text-[10px] font-bold px-2.5 py-1 rounded-md border transition ${known ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/45' : 'bg-white/5 hover:bg-white/10 text-purple-200/80 border-white/15'}">${known ? '✓ Đã biết' : 'Đã biết'}</button>` : '';
        const phoneticHtml = item.phonetic ? `<p class="text-[11px] font-bold text-amber-200/95 bg-amber-400/10 border border-amber-400/25 rounded-lg px-2 py-1">🔊 Móc âm: ${escapeHtml(item.phonetic)} → ${escapeHtml(item.pinyin)}</p>` : '';
        const altHtml = Array.isArray(item.pinyinAlt) && item.pinyinAlt.length ? `<p class="text-[10px] text-sky-200/85">🔄 Còn đọc là: ${item.pinyinAlt.map(a => `<span class="font-bold">${escapeHtml(a.py)}</span> (${escapeHtml(a.meaning)})`).join('; ')}</p>` : '';
        const exZh = item.example?.zh ? escapeHtml(item.example.zh).split(escapeHtml(item.char)).join(`<strong class="text-amber-300 font-black">${escapeHtml(item.char)}</strong>`) : '';
        const exampleHtml = exZh ? `<p class="text-[11px] text-purple-100/85 bg-white/[0.03] rounded-lg px-2 py-1">💬 <span class="font-hanzi">${exZh}</span> — <span class="text-purple-200/80">${escapeHtml(item.example.vi)}</span></p>` : '';
        const mnemonicHtml = item.type === 'forged' ? `<p class="text-[10px] text-purple-200/75 border-t border-white/10 pt-1.5">🎮 Mẹo ghép nhớ nghĩa: <span class="font-bold text-amber-200/90">${escapeHtml(pack.db[item.recipe[0]].meaning)} + ${escapeHtml(pack.db[item.recipe[1]].meaning)}</span></p>` : '';

        return `<div data-ency-char="${item.char}" class="rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-3 cursor-pointer transition flex flex-col justify-between gap-2">
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-11 h-11 flex items-center justify-center shrink-0">${renderIconHtml(item.icon, 42, 'el-icon')}</div>
                    <div class="min-w-0">
                        <div class="flex items-baseline gap-1.5 flex-wrap">
                            <span class="font-hanzi text-xl font-black text-amber-100 leading-none">${item.char}</span>
                            <span class="text-xs font-extrabold text-emerald-300">${item.pinyin}</span>
                            ${item.hsk ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 border border-purple-400/30">HSK ${escapeHtml(item.hsk)}</span>` : ''}
                            ${srsBadge}<span class="text-[11px] opacity-75">🔊</span>
                        </div>
                        <div class="text-xs font-extrabold text-purple-100 mt-0.5">${item.meaning} <span class="font-semibold text-amber-300/80">(${item.hanviet})</span></div>
                    </div>
                </div>
                <div class="shrink-0">${knownBtn}</div>
            </div>
            <div class="border-t border-white/10 pt-2 space-y-1.5">
                <p class="text-[11px] text-purple-100/85 leading-relaxed">🧩 ${item.structure}</p>
                ${phoneticHtml}${altHtml}${exampleHtml}
            </div>
            ${evoHtml}${mnemonicHtml}
        </div>`;
    }

    openEncyclopedia(opts) {
        this.lastEncyArgs = opts;
        const { pack, unlocked, activePackId, dueCount = 0, getDueCount, getPackSummary, onSelectPack, onSpeak, isKnown, isMastered, onToggleKnown, hskCoverage, allCachedPacks, packsState } = opts;
        const modal = document.getElementById('encyclopediaModal');
        const grid = document.getElementById('encyclopediaGrid');
        const switcher = document.getElementById('packSwitcher');
        document.getElementById('encyclopediaSub').textContent = `${pack.title} • Đã khám phá ${unlocked.length} / ${pack.totalChars} từ • Bấm từ để nghe`;
        this.updateQuizDueBadge(unlocked.length, dueCount);
        const hskBar = document.getElementById('hskCoverageBar');
        if (hskBar && hskCoverage) {
            hskBar.innerHTML = `<span class="text-emerald-300">HSK 1: ${hskCoverage.hsk1}/150</span> • <span class="text-sky-300">HSK 2: ${hskCoverage.hsk2}/150</span> • <span class="text-purple-200">HSK 3+: ${hskCoverage.hsk3Plus}</span>`;
        }
        const btnV = document.getElementById('btnModeVocab');
        const btnR = document.getElementById('btnModeRadicals');
        if (btnV) btnV.onclick = () => { this.setEncyclopediaMode('vocab'); this.openEncyclopedia(this.lastEncyArgs); };
        if (btnR) btnR.onclick = () => { this.setEncyclopediaMode('radicals'); this.openEncyclopedia(this.lastEncyArgs); };
        this.setEncyclopediaMode(this.encyMode);

        switcher.innerHTML = PACK_REGISTRY.map(meta => {
            const summary = getPackSummary(meta.id);
            const badge = summary.unlockedCount > 0 ? `<span class="opacity-75 text-[10px]">(${summary.unlockedCount})</span>` : '';
            const cls = meta.id === activePackId ? 'bg-amber-400 text-[#1E0B24] border-amber-300 shadow-md' : 'bg-white/5 hover:bg-white/10 text-purple-100 border-white/15';
            return `<button type="button" data-pack-id="${meta.id}" class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold transition active:scale-95 ${cls}"><span>${meta.icon}</span><span>${meta.label}</span>${badge}</button>`;
        }).join('');
        switcher.querySelectorAll('[data-pack-id]').forEach(btn => btn.addEventListener('click', () => onSelectPack(btn.dataset.packId)));

        if (this.encyMode === 'radicals') {
            renderRadicalsTab({ gridEl: grid, pack, unlocked, allCachedPacks, packsState, onSpeak });
        } else {
            grid.className = 'p-3.5 sm:p-5 overflow-y-auto custom-scroll grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3';
            grid.innerHTML = pack.allKeys.map(k => this.buildVocabCard(k, { pack, unlocked, isKnown, isMastered, onToggleKnown })).join('');
            grid.querySelectorAll('[data-ency-char]').forEach(card => card.addEventListener('click', () => onSpeak(card.dataset.encyChar)));
            grid.querySelectorAll('[data-mark-known]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (!onToggleKnown) return;
                    const ch = btn.dataset.markKnown;
                    const nowKnown = onToggleKnown(ch);
                    btn.setAttribute('aria-pressed', nowKnown ? 'true' : 'false');
                    btn.textContent = nowKnown ? '✓ Đã biết' : 'Đã biết';
                    btn.className = `min-h-[32px] text-[10px] font-bold px-2.5 py-1 rounded-md border transition ${nowKnown ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/45' : 'bg-white/5 hover:bg-white/10 text-purple-200/80 border-white/15'}`;
                    const srsEl = grid.querySelector(`[data-srs-badge="${CSS.escape(ch)}"]`);
                    if (srsEl) {
                        const m = nowKnown || (isMastered && isMastered(ch));
                        srsEl.textContent = m ? 'Đã thuộc' : 'Cần ôn';
                        srsEl.className = `text-[10px] font-bold px-1.5 py-0.5 rounded border ${m ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' : 'bg-amber-500/15 text-amber-200 border-amber-400/30'}`;
                    }
                    if (getDueCount) this.updateQuizDueBadge(unlocked.length, getDueCount());
                });
            });
        }
        if (modal.classList.contains('hidden')) openModalWithFocus(modal);
    }

    closeEncyclopedia() {
        closeModalWithFocus(document.getElementById('encyclopediaModal'));
    }

    openResetModal(packTitle) {
        const desc = document.getElementById('resetModalDesc');
        if (desc) desc.textContent = `Toàn bộ từ vựng đã mở khóa và nguyên tố trên bàn của gói "${packTitle}" sẽ được đặt lại về nguyên tố khởi đầu.`;
        openModalWithFocus(document.getElementById('resetModal'));
    }

    closeResetModal() {
        closeModalWithFocus(document.getElementById('resetModal'));
    }
}

