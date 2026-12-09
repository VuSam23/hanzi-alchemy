import { closeModalWithFocus, openModalWithFocus } from './settings-modal.js';

const MODAL_ID = 'sessionSummaryModal';

function ensureModalDom() {
    let modal = document.getElementById(MODAL_ID);
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'sessionSummaryTitle');
    modal.className = 'fixed inset-0 z-[64] hidden items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4';
    modal.innerHTML = `
        <div class="bg-[#1B0922] border border-amber-400/45 max-w-sm w-full rounded-3xl p-4 sm:p-5 shadow-2xl animate-modal-pop space-y-4">
            <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-amber-400/20">
                <h3 id="sessionSummaryTitle" class="text-base font-extrabold text-amber-200 flex items-center gap-2">
                    <span aria-hidden="true">🏁</span><span>Tổng kết phiên học</span>
                </h3>
                <button id="btnCloseSessionSummary" type="button" aria-label="Đóng tổng kết phiên" class="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold flex items-center justify-center transition">✕</button>
            </div>
            <div class="grid grid-cols-3 gap-2 text-center">
                <div class="rounded-2xl bg-white/5 border border-amber-400/25 p-2 sm:p-3">
                    <div id="sumNewCount" class="text-2xl font-black text-amber-300 leading-none">0</div>
                    <div class="text-[11px] sm:text-xs font-bold text-purple-200/80 mt-1.5 leading-tight">Chữ mới mở</div>
                </div>
                <div class="rounded-2xl bg-white/5 border border-emerald-400/25 p-2 sm:p-3">
                    <div id="sumRecallCount" class="text-2xl font-black text-emerald-300 leading-none">0</div>
                    <div class="text-[11px] sm:text-xs font-bold text-purple-200/80 mt-1.5 leading-tight">Chữ vừa nhớ lại</div>
                </div>
                <div class="rounded-2xl bg-white/5 border border-rose-400/25 p-2 sm:p-3">
                    <div id="sumDueCount" class="text-2xl font-black text-rose-300 leading-none">0</div>
                    <div class="text-[11px] sm:text-xs font-bold text-purple-200/80 mt-1.5 leading-tight">Đến hạn cần ôn</div>
                </div>
            </div>
            <div class="space-y-2 pt-1">
                <button id="btnSessionStudyMore" type="button" class="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1E0B24] text-xs font-extrabold transition shadow-lg">⚡ Học thêm 1 phút</button>
                <button id="btnSessionRest" type="button" class="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-purple-200/80 text-xs font-bold transition">Nghỉ hôm nay</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeSessionSummaryModal(); });
    document.getElementById('btnCloseSessionSummary').addEventListener('click', () => closeSessionSummaryModal());
    document.getElementById('btnSessionRest').addEventListener('click', () => closeSessionSummaryModal());
    return modal;
}

export function isSessionSummaryOpen() {
    const modal = document.getElementById(MODAL_ID);
    return Boolean(modal && !modal.classList.contains('hidden'));
}

export function closeSessionSummaryModal() {
    closeModalWithFocus(document.getElementById(MODAL_ID));
}

export function openSessionSummaryModal({ newUnlockedInSession = 0, recalledInSession = 0, dueCount = 0, triggerEl, onStudyMore }) {
    const modal = ensureModalDom();
    document.getElementById('sumNewCount').textContent = String(newUnlockedInSession);
    document.getElementById('sumRecallCount').textContent = String(recalledInSession);
    document.getElementById('sumDueCount').textContent = String(dueCount);

    const studyBtn = document.getElementById('btnSessionStudyMore');
    if (studyBtn) {
        studyBtn.onclick = () => {
            closeSessionSummaryModal();
            if (onStudyMore) onStudyMore();
        };
    }
    openModalWithFocus(modal, triggerEl);
}

