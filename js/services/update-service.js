const INITIAL_DELAY_MS = 3000;
const COOLDOWN_MS = 60000;
const BANNER_ID = 'appUpdateBanner';

let initialized = false;
let lastCheckAt = 0;
let dismissedVersion = null;

function removeBanner() {
    document.getElementById(BANNER_ID)?.remove();
}

function showUpdateBanner(remoteVersion, note) {
    if (document.getElementById(BANNER_ID)) return;

    const banner = document.createElement('div');
    banner.id = BANNER_ID;
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    banner.className = 'fixed top-14 left-16 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-[66] rounded-2xl bg-[#1B0922]/95 border border-amber-400/55 px-3.5 py-3 shadow-2xl backdrop-blur-md animate-modal-pop';

    const title = document.createElement('div');
    title.className = 'text-xs font-extrabold text-amber-200';
    title.textContent = `✨ Đã có giao diện/dữ liệu mới! (v${remoteVersion})`;

    const desc = document.createElement('p');
    desc.className = 'text-[11px] text-purple-100/85 mt-1 leading-snug';
    desc.textContent = note || 'Bấm "Cập nhật ngay" để tải bản mới nhất (giữ nguyên toàn bộ tiến độ).';

    const actions = document.createElement('div');
    actions.className = 'mt-2.5 flex items-center gap-2';

    const btnNow = document.createElement('button');
    btnNow.id = 'btnUpdateNow';
    btnNow.type = 'button';
    btnNow.className = 'flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1E0B24] text-xs font-extrabold transition shadow-md';
    btnNow.textContent = 'Cập nhật ngay';
    btnNow.addEventListener('click', async () => {
        btnNow.disabled = true;
        btnNow.textContent = 'Đang tải...';
        const reg = await navigator.serviceWorker?.getRegistration?.();
        if (reg) await reg.update().catch(() => {});
        await fetch('./index.html', { cache: 'reload' }).catch(() => {});
        window.location.reload();
    });

    const btnLater = document.createElement('button');
    btnLater.id = 'btnUpdateLater';
    btnLater.type = 'button';
    btnLater.className = 'min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-purple-100 text-xs font-bold transition';
    btnLater.textContent = 'Để sau';
    btnLater.addEventListener('click', () => {
        dismissedVersion = remoteVersion;
        removeBanner();
    });

    actions.append(btnNow, btnLater);
    banner.append(title, desc, actions);
    document.body.appendChild(banner);
}

/**
 * Checks ./version.json with cache: 'no-store' and prompts reload when a newer version is deployed.
 */
export async function checkForUpdate(force = false) {
    if (typeof window === 'undefined' || window.location.protocol === 'file:') return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

    const currentVersion = String(document.documentElement.dataset.appVersion || '').trim();
    if (!currentVersion) return false;

    const now = Date.now();
    if (!force && lastCheckAt > 0 && (now - lastCheckAt) < COOLDOWN_MS) return false;
    lastCheckAt = now;

    try {
        const resp = await fetch(`./version.json?t=${now}`, { cache: 'no-store' });
        if (!resp.ok) return false;
        const data = await resp.json();
        const remoteVersion = String(data?.version || '').trim();
        if (!remoteVersion || remoteVersion === currentVersion || remoteVersion === dismissedVersion) {
            return false;
        }
        const note = typeof data?.note === 'string' ? data.note.trim() : '';
        showUpdateBanner(remoteVersion, note);
        return true;
    } catch {
        return false;
    }
}

/**
 * Starts delayed startup update check and tab-visibility re-check.
 */
export function initUpdateChecker() {
    if (initialized || typeof window === 'undefined' || window.location.protocol === 'file:') return;
    initialized = true;

    setTimeout(() => { checkForUpdate(true); }, INITIAL_DELAY_MS);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            checkForUpdate(false);
        }
    });
}

