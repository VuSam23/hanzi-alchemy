const returnFocusMap = new WeakMap();
const activeTrapMap = new WeakMap();

/**
 * Detects restricted VN/mobile in-app browsers (Zalo, FB, Messenger, IG, Line).
 */
export function detectInAppBrowser(ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '')) {
    return /Zalo|FBAN|FBAV|Messenger|Instagram|Line/i.test(ua || '');
}

/**
 * Keeps Tab/Shift+Tab navigation trapped within an open dialog container.
 */
export function trapFocusInModal(modalEl) {
    if (!modalEl) return () => {};
    const handler = (e) => {
        if (e.key !== 'Tab' || modalEl.classList.contains('hidden')) return;
        const focusables = Array.from(
            modalEl.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter(el => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !modalEl.contains(document.activeElement))) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    };
    modalEl.addEventListener('keydown', handler);
    return () => modalEl.removeEventListener('keydown', handler);
}

export function openModalWithFocus(modalEl, triggerEl = document.activeElement, initialFocusEl = null) {
    if (!modalEl) return;
    if (triggerEl && typeof triggerEl.focus === 'function' && !modalEl.contains(triggerEl)) {
        returnFocusMap.set(modalEl, triggerEl);
    }
    modalEl.classList.remove('hidden');
    modalEl.classList.add('flex');
    if (!activeTrapMap.has(modalEl)) {
        activeTrapMap.set(modalEl, trapFocusInModal(modalEl));
    }
    const target = initialFocusEl || modalEl.querySelector('button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (target) setTimeout(() => target.focus(), 10);
}

export function closeModalWithFocus(modalEl) {
    if (!modalEl) return;
    const detach = activeTrapMap.get(modalEl);
    if (detach) {
        detach();
        activeTrapMap.delete(modalEl);
    }
    modalEl.classList.add('hidden');
    modalEl.classList.remove('flex');
    const prev = returnFocusMap.get(modalEl);
    if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus();
    }
    returnFocusMap.delete(modalEl);
}

export function isSettingsOpen() {
    const modal = document.getElementById('settingsModal');
    return Boolean(modal && !modal.classList.contains('hidden'));
}

export function openSettingsModal({ packTitle = '', triggerEl = document.activeElement, focusFeedback = false } = {}) {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const warnEl = document.getElementById('settingsInAppWarn');
    if (warnEl) warnEl.classList.toggle('hidden', !detectInAppBrowser());
    const resetBtn = document.getElementById('btnOpenReset');
    if (resetBtn && packTitle) resetBtn.title = `Đặt lại tiến độ của gói ${packTitle}`;
    const focusEl = focusFeedback ? document.getElementById('feedbackInput') : null;
    openModalWithFocus(modal, triggerEl, focusEl);
}

export function closeSettingsModal() {
    closeModalWithFocus(document.getElementById('settingsModal'));
}

/**
 * Binds feedback category pills, live 0/500 counter, and submission state (retains draft on error).
 */
export function bindFeedbackForm(onSubmit) {
    const catBtns = Array.from(document.querySelectorAll('#feedbackCatGroup [data-fb-cat]'));
    const inputEl = document.getElementById('feedbackInput');
    const countEl = document.getElementById('feedbackCount');
    const sendBtn = document.getElementById('btnSendFeedback');
    const statusEl = document.getElementById('feedbackStatus');
    if (!inputEl || !sendBtn) return;

    let selectedCategory = catBtns[0]?.dataset.fbCat || '💡 Đề xuất từ/tính năng';
    const activeCls = 'px-2 py-1 rounded-lg border text-[11px] font-bold transition bg-amber-400 text-[#1E0B24] border-amber-300';
    const idleCls = 'px-2 py-1 rounded-lg border text-[11px] font-bold transition bg-white/5 text-purple-200/85 border-white/15 hover:bg-white/10';

    catBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            selectedCategory = btn.dataset.fbCat;
            catBtns.forEach(b => {
                const on = b === btn;
                b.className = on ? activeCls : idleCls;
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        });
    });

    inputEl.addEventListener('input', () => {
        if (countEl) countEl.textContent = `${inputEl.value.length}/500`;
    });

    sendBtn.addEventListener('click', async () => {
        if (!onSubmit || sendBtn.disabled) return;
        sendBtn.disabled = true;
        sendBtn.textContent = 'Đang gửi...';
        const res = await onSubmit({ category: selectedCategory, message: inputEl.value });
        sendBtn.disabled = false;
        sendBtn.textContent = 'Gửi góp ý';

        if (statusEl) {
            statusEl.textContent = res.ok ? res.message : res.error;
            statusEl.className = `text-[11px] font-bold rounded-xl px-2.5 py-1.5 border ${
                res.ok
                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40'
                    : 'bg-rose-500/15 text-rose-200 border-rose-400/40'
            }`;
        }
        if (res.ok) {
            inputEl.value = '';
            if (countEl) countEl.textContent = '0/500';
        }
    });
}

