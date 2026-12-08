export const FEEDBACK_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzhw4uL_i2cBhAamcn0bKVyRq2cyLKp22OqoBImOTvDJV6fjDLdIeKUnLfM8KcLOdJ8/exec';

const COOLDOWN_KEY = 'hanzi_alchemy_feedback_last_at';
const COOLDOWN_MS = 30000;

export function getDeviceSummary() {
    if (typeof window === 'undefined') return 'Unknown';
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const kind = w < 640 ? 'Mobile' : 'Desktop';
    const touch = (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ? 'Touch' : 'Pointer';
    return `${kind} ${w}x${h} (${touch})`;
}

export function getCooldownRemainingMs(now = Date.now()) {
    try {
        const last = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
        if (!last || !Number.isFinite(last)) return 0;
        return Math.max(0, COOLDOWN_MS - (now - last));
    } catch {
        return 0;
    }
}

function recordCooldown(now = Date.now()) {
    try {
        localStorage.setItem(COOLDOWN_KEY, String(now));
    } catch {
        // Ignore restricted storage environments (Safari Private / In-App WebView)
    }
}

/**
 * Validates and posts user feedback to the Google Apps Script Web App endpoint.
 */
export async function submitFeedback({ category, message, version, packId, progress }) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { ok: false, error: 'Cần kết nối mạng để gửi góp ý.' };
    }

    const cleanMsg = String(message || '').trim().slice(0, 500);
    if (cleanMsg.length < 3) {
        return { ok: false, error: 'Vui lòng nhập ít nhất 3 ký tự trước khi gửi.' };
    }

    const remainMs = getCooldownRemainingMs();
    if (remainMs > 0) {
        return { ok: false, error: `Bạn vừa gửi gần đây — vui lòng chờ ${Math.ceil(remainMs / 1000)} giây.` };
    }

    const payload = {
        category: String(category || '💡 Đề xuất từ/tính năng').trim(),
        message: cleanMsg,
        version: String(version || '1.5.1'),
        packId: String(packId || ''),
        progress: String(progress || ''),
        device: getDeviceSummary()
    };

    try {
        await fetch(FEEDBACK_ENDPOINT, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        recordCooldown();
        return { ok: true, message: '✅ Đã gửi góp ý! Cảm ơn bạn đã đồng hành cùng Hanzi Alchemy.' };
    } catch {
        return { ok: false, error: '⚠️ Không thể kết nối máy chủ lúc này, nội dung của bạn vẫn được giữ lại.' };
    }
}

