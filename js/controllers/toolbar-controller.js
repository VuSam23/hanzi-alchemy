import { stateModel } from '../models/state-model.js';
import { audioService } from '../services/audio-service.js';
import { downloadBackupJSON, parseBackupFile } from '../services/storage-service.js';
import { submitFeedback } from '../services/feedback-service.js';
import { closePackCompleteModal, isPackCompleteOpen } from '../views/pack-complete-modal.js';
import { closeQuickQuizModal, isQuickQuizOpen, openQuickQuizModal } from '../views/review-quiz-modal.js';
import { bindFeedbackForm, closeModalWithFocus, closeSettingsModal, isSettingsOpen, openSettingsModal } from '../views/settings-modal.js';

let activeHint = null;
let undoGeneration = 0;

export function setMobileDrawerOpen(open) {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('mobileDrawerBackdrop');
    const btn = document.getElementById('btnMobileDrawer');
    if (!sidebar) return;
    sidebar.classList.toggle('mobile-drawer-open', open);
    if (backdrop) backdrop.classList.toggle('hidden', !open);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/**
 * Binds static toolbar/modal DOM controls and handles hints, toggles, drawer, and JSON backup.
 */
export function bindToolbarControls(ctrl) {
    document.getElementById('btnClear').addEventListener('click', () => {
        const snapshot = ctrl.workspaceView.clearWithSuction();
        if (!snapshot) return;
        audioService.playSFX('clear');
        const gen = ++undoGeneration;
        const expectedPackId = ctrl.activePack?.packId;
        ctrl.modalView.showUndoClearToast(() => {
            if (gen !== undoGeneration || ctrl.activePack?.packId !== expectedPackId) return;
            ctrl.workspaceView.restoreSnapshot(ctrl.activePack, snapshot);
            audioService.playSFX('pickup');
        });
    });
    document.getElementById('btnMobileDrawer')?.addEventListener('click', () => { audioService.playSFX('pickup'); setMobileDrawerOpen(true); });
    document.getElementById('btnCloseDrawer')?.addEventListener('click', () => setMobileDrawerOpen(false));
    document.getElementById('mobileDrawerBackdrop')?.addEventListener('click', () => setMobileDrawerOpen(false));
    document.getElementById('btnEncyclopedia').addEventListener('click', () => {
        audioService.playSFX('pickup');
        ctrl.openEncyclopedia();
    });
    document.getElementById('activePackPill').addEventListener('click', () => {
        audioService.playSFX('pickup');
        ctrl.openEncyclopedia();
    });
    document.getElementById('btnHint').addEventListener('click', () => handleSmartHint(ctrl));
    document.getElementById('btnClearHint').addEventListener('click', () => { activeHint = null; ctrl.clearHint(); });
    document.getElementById('btnSound').addEventListener('click', () => toggleSound(ctrl));
    document.getElementById('btnStudyMode').addEventListener('click', () => toggleStudyMode(ctrl));
    document.getElementById('btnHideDepleted').addEventListener('click', () => toggleHideDepleted(ctrl));
    document.getElementById('searchInput').addEventListener('input', () => ctrl.renderSidebar());
    document.getElementById('btnClearSearch').addEventListener('click', () => {
        document.getElementById('searchInput').value = '';
        document.getElementById('btnClearSearch').classList.add('hidden');
        ctrl.renderSidebar();
    });

    document.getElementById('btnQuickQuiz').addEventListener('click', () => {
        if (!ctrl.activePack || stateModel.current.discovered.length < 4) return;
        audioService.playSFX('pickup');
        openQuickQuizModal({
            pack: ctrl.activePack,
            unlocked: stateModel.current.discovered,
            audioService,
            getVocab: () => stateModel.vocab,
            onRecordAnswer: (ch, ok) => {
                stateModel.recordQuizOutcome(ch, ok);
                ctrl.updateProgressUI();
                ctrl.modalView.updateQuizDueBadge(stateModel.current.discovered.length, stateModel.getDueCount());
            }
        });
    });
    document.getElementById('btnSettings')?.addEventListener('click', (e) => {
        audioService.playSFX('pickup');
        openSettingsModal({ packTitle: ctrl.activePack?.title || '', triggerEl: e.currentTarget });
    });
    document.getElementById('btnCloseSettings')?.addEventListener('click', () => closeSettingsModal());
    bindFeedbackForm(({ category, message }) => {
        const cur = stateModel.current;
        const progress = ctrl.activePack ? `${cur.discovered.length}/${ctrl.activePack.totalChars}` : '0/0';
        return submitFeedback({
            category,
            message,
            version: document.documentElement.dataset.appVersion || '1.5.1',
            packId: ctrl.activePack?.packId || '',
            progress
        });
    });
    document.getElementById('btnExportJson').addEventListener('click', () => exportProgressJSON(ctrl));
    document.getElementById('btnImportJson').addEventListener('click', () => {
        const input = document.getElementById('importJsonInput');
        input.value = '';
        input.click();
    });
    document.getElementById('importJsonInput').addEventListener('change', (e) => handleImportJSON(ctrl, e));
    document.getElementById('btnOpenReset').addEventListener('click', () => {
        if (ctrl.activePack) ctrl.modalView.openResetModal(ctrl.activePack.title);
    });
    document.getElementById('btnCloseEncyclopedia').addEventListener('click', () => ctrl.modalView.closeEncyclopedia());
    document.getElementById('btnCancelReset').addEventListener('click', () => ctrl.modalView.closeResetModal());
    document.getElementById('btnConfirmReset').addEventListener('click', () => ctrl.confirmReset());
    document.getElementById('btnRetryPack').addEventListener('click', () => {
        if (ctrl.lastAttemptedPackId) ctrl.switchPack(ctrl.lastAttemptedPackId, false);
    });

    ['encyclopediaModal', 'settingsModal', 'resetModal', 'quickQuizModal', 'packCompleteModal'].forEach(id => {
        document.getElementById(id).addEventListener('click', (e) => {
            if (e.target.id !== id) return;
            if (id === 'quickQuizModal') closeQuickQuizModal(audioService);
            else if (id === 'packCompleteModal') closePackCompleteModal();
            else if (id === 'settingsModal') closeSettingsModal();
            else if (id === 'encyclopediaModal') ctrl.modalView.closeEncyclopedia();
            else if (id === 'resetModal') ctrl.modalView.closeResetModal();
            else closeModalWithFocus(e.target);
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const sidebar = document.getElementById('sidebar');
        if (sidebar?.classList.contains('mobile-drawer-open')) {
            setMobileDrawerOpen(false);
            return;
        }
        if (isQuickQuizOpen()) {
            closeQuickQuizModal(audioService);
            return;
        }
        if (isPackCompleteOpen()) {
            closePackCompleteModal();
            return;
        }
        const resetModal = document.getElementById('resetModal');
        if (resetModal && !resetModal.classList.contains('hidden')) {
            ctrl.modalView.closeResetModal();
            return;
        }
        if (isSettingsOpen()) {
            closeSettingsModal();
            return;
        }
        if (ctrl.modalView.isEncyclopediaOpen()) {
            ctrl.modalView.closeEncyclopedia();
        }
    });
}

function handleSmartHint(ctrl) {
    if (!ctrl.activePack) return;
    audioService.playSFX('pickup');
    const craftable = stateModel.getCraftableUndiscovered();

    if (craftable.length === 0) {
        activeHint = null;
        ctrl.hintPair = [];
        ctrl.modalView.showHintBanner(`🎉 Tuyệt vời! Bạn đã khám phá toàn bộ ${ctrl.activePack.totalChars} ý niệm của gói này!`);
        ctrl.renderSidebar();
        return;
    }

    const searchEl = document.getElementById('searchInput');
    if (searchEl.value) {
        searchEl.value = '';
        document.getElementById('btnClearSearch').classList.add('hidden');
    }

    const canAdvance = activeHint
        && activeHint.packId === ctrl.activePack.packId
        && ctrl.hintPair.length > 0
        && craftable.includes(activeHint.targetKey);

    if (canAdvance && activeHint.step === 1) {
        activeHint.step = 2;
        ctrl.hintPair = [...activeHint.pair];
        const target = ctrl.activePack.db[activeHint.targetKey];
        const ingA = ctrl.activePack.db[activeHint.pair[0]];
        const ingB = ctrl.activePack.db[activeHint.pair[1]];
        const hintMsg = activeHint.pair[0] === activeHint.pair[1]
            ? `💡 Gợi ý (2/2): Ghép 2 thẻ "${ingA.meaning}" (${ingA.char}) với nhau để tạo "${target.meaning}"!`
            : `💡 Gợi ý (2/2): Ghép "${ingA.meaning}" (${ingA.char}) + "${ingB.meaning}" (${ingB.char}) để tạo "${target.meaning}"!`;
        ctrl.modalView.showHintBanner(hintMsg);
        ctrl.renderSidebar();
        ctrl.sidebarView.scrollToChar(activeHint.pair[1]);
        return;
    }

    const prevKey = canAdvance ? activeHint.targetKey : null;
    const candidates = (prevKey && craftable.length > 1) ? craftable.filter(k => k !== prevKey) : craftable;
    const targetKey = candidates[Math.floor(Math.random() * candidates.length)];
    const target = ctrl.activePack.db[targetKey];
    activeHint = { packId: ctrl.activePack.packId, targetKey, pair: [...target.recipe], step: 1 };
    ctrl.hintPair = [activeHint.pair[0]];

    const ingA = ctrl.activePack.db[activeHint.pair[0]];
    ctrl.modalView.showHintBanner(
        `💡 Gợi ý (1/2): Thử kết hợp "${ingA.meaning}" (${ingA.char}) + ? để tạo "${target.meaning}"! (Bấm 💡 lần nữa để xem cả cặp)`
    );
    ctrl.renderSidebar();
    ctrl.sidebarView.scrollToChar(activeHint.pair[0]);
}

function toggleSound(ctrl) {
    stateModel.soundEnabled = !stateModel.soundEnabled;
    audioService.setEnabled(stateModel.soundEnabled);
    if (stateModel.soundEnabled) audioService.playSFX('pickup');
    stateModel.save();
    ctrl.updateProgressUI();
}

function toggleHideDepleted(ctrl) {
    stateModel.hideDepleted = !stateModel.hideDepleted;
    audioService.playSFX('pickup');
    stateModel.save();
    ctrl.updateProgressUI();
    ctrl.renderSidebar();
}

function toggleStudyMode(ctrl) {
    stateModel.studyMode = !stateModel.studyMode;
    audioService.playSFX('pickup');
    ctrl.workspaceView.refreshMasteryLabels();
    stateModel.save();
    ctrl.updateProgressUI();
    ctrl.modalView.showStatusToast(
        stateModel.studyMode ? '🎓 Bật Chế độ Luyện Chữ' : '👁️ Tắt Chế độ Luyện Chữ',
        stateModel.studyMode
            ? 'Đã ẩn nghĩa Việt & Pinyin trên bàn chơi. Chạm giữ 0.5s vào thẻ bất kỳ để xem lại.'
            : 'Đã hiển thị lại nghĩa Việt trên bàn chơi.'
    );
}

function exportProgressJSON(ctrl) {
    try {
        downloadBackupJSON(stateModel.exportPayload());
        audioService.playSFX('known');
        ctrl.modalView.showStatusToast(
            '📤 Xuất sao lưu thành công',
            `Đã tải xuống hanzi-alchemy-backup.json (toàn bộ các gói, gói hiện tại: ${stateModel.current.discovered.length}/${ctrl.activePack.totalChars} từ).`
        );
    } catch {
        audioService.playSFX('fail');
        ctrl.modalView.showStatusToast('⚠️ Không thể xuất file', 'Trình duyệt không cho phép tải xuống file sao lưu lúc này.', true);
    }
}

async function handleImportJSON(ctrl, event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    try {
        const parsedResult = await parseBackupFile(file);
        stateModel.importPayload(parsedResult);
        audioService.setEnabled(stateModel.soundEnabled);
        await ctrl.switchPack(stateModel.activePackId, true);
        audioService.playSFX('quest');
        ctrl.modalView.showStatusToast(
            '📥 Khôi phục thành công',
            `Đã nạp dữ liệu sao lưu (${stateModel.current.discovered.length}/${ctrl.activePack.totalChars} từ, ${stateModel.current.xp} XP ở gói hiện tại).`
        );
    } catch {
        audioService.playSFX('fail');
        ctrl.modalView.showStatusToast('❌ File sao lưu không hợp lệ', 'Vui lòng chọn đúng tệp hanzi-alchemy-backup.json hợp lệ.', true);
    }
}

