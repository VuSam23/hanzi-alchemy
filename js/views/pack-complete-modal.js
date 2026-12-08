import { PACK_REGISTRY } from '../config/packs.js';
import { loadPack } from '../services/pack-service.js';
import { closeModalWithFocus, openModalWithFocus } from './settings-modal.js';

let completeTimer = null;

export function cancelPackCompleteTimer() {
    if (completeTimer) {
        clearTimeout(completeTimer);
        completeTimer = null;
    }
}

export function isPackCompleteOpen() {
    const modal = document.getElementById('packCompleteModal');
    return Boolean(modal && !modal.classList.contains('hidden'));
}

export function closePackCompleteModal() {
    const modal = document.getElementById('packCompleteModal');
    if (!modal) return;
    closeModalWithFocus(modal);
}

async function findNextIncompletePack(currentPackId, getPackSummary) {
    const idx = PACK_REGISTRY.findIndex(p => p.id === currentPackId);
    const total = PACK_REGISTRY.length;
    for (let offset = 1; offset < total; offset++) {
        const meta = PACK_REGISTRY[(idx + offset) % total];
        const summary = getPackSummary(meta.id);
        if (summary.unlockedCount === 0) return meta;
        try {
            const loaded = await loadPack(meta.id);
            if (summary.unlockedCount < loaded.totalChars) return meta;
        } catch {
            return meta;
        }
    }
    return null;
}

/**
 * Schedules the 100% pack completion modal ~1.5s after Discovery Toast if not already shown.
 */
export function schedulePackCompleteCheck({
    pack,
    unlockedCount,
    daily,
    shownSet,
    getActivePackId,
    getPackSummary,
    audioService,
    onSwitchPack,
    onOpenFeedback
}) {
    if (!pack || unlockedCount < pack.totalChars || shownSet.has(pack.packId)) return;
    cancelPackCompleteTimer();

    const targetPackId = pack.packId;
    completeTimer = setTimeout(async () => {
        completeTimer = null;
        if (getActivePackId() !== targetPackId || shownSet.has(targetPackId)) return;
        shownSet.add(targetPackId);

        const nextMeta = await findNextIncompletePack(targetPackId, getPackSummary);
        const modal = document.getElementById('packCompleteModal');
        if (!modal) return;

        document.getElementById('packCompleteSub').textContent =
            `Chúc mừng! Bạn đã mở khóa toàn bộ ý niệm của gói "${pack.title}".`;
        document.getElementById('packCompleteStats').innerHTML = `
            <div class="rounded-2xl bg-white/5 border border-amber-400/25 p-2.5">
                <div class="text-[10px] text-purple-200/75 font-semibold">Từ đã mở</div>
                <div class="text-base font-black text-amber-300 mt-0.5">${unlockedCount}/${pack.totalChars}</div>
            </div>
            <div class="rounded-2xl bg-white/5 border border-emerald-400/25 p-2.5">
                <div class="text-[10px] text-purple-200/75 font-semibold">Mục tiêu hôm nay</div>
                <div class="text-base font-black text-emerald-300 mt-0.5">${(daily?.count ?? 0)}/${(daily?.goal ?? 10)} • 🔥 ${(daily?.streak ?? 0)}</div>
            </div>
        `;

        const nextBtn = document.getElementById('btnNextIncompletePack');
        const stayBtn = document.getElementById('btnStayWorkspace');
        const hintEl = document.getElementById('packCompleteHint');

        if (nextMeta) {
            hintEl.classList.add('hidden');
            nextBtn.classList.remove('hidden');
            nextBtn.textContent = `Sang gói ${nextMeta.icon} ${nextMeta.label}`;
            nextBtn.onclick = () => {
                closePackCompleteModal();
                onSwitchPack(nextMeta.id);
            };
        } else {
            nextBtn.classList.add('hidden');
            hintEl.classList.remove('hidden');
            hintEl.textContent = `🌟 Bạn đã chinh phục tất cả ${PACK_REGISTRY.length}/${PACK_REGISTRY.length} gói chủ đề!`;
        }

        stayBtn.onclick = () => closePackCompleteModal();
        const fbBtn = document.getElementById('btnPackFeedback');
        if (fbBtn) {
            fbBtn.onclick = () => {
                closePackCompleteModal();
                if (onOpenFeedback) onOpenFeedback();
            };
        }
        if (audioService) audioService.playSFX('quest');
        openModalWithFocus(modal);
    }, 1500);
}

