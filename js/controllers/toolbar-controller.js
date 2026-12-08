import { stateModel } from '../models/state-model.js';
import { audioService } from '../services/audio-service.js';
import { downloadBackupJSON, parseBackupFile } from '../services/storage-service.js';
import { closePackCompleteModal, isPackCompleteOpen } from '../views/pack-complete-modal.js';
import { closeQuickQuizModal, isQuickQuizOpen, openQuickQuizModal } from '../views/review-quiz-modal.js';

/**
 * Binds static toolbar/modal DOM controls and handles hints, toggles, and JSON backup.
 */
export function bindToolbarControls(ctrl) {
    document.getElementById('btnClear').addEventListener('click', () => {
        if (ctrl.workspaceView.clearWithSuction()) audioService.playSFX('clear');
    });
    document.getElementById('btnEncyclopedia').addEventListener('click', () => {
        audioService.playSFX('pickup');
        ctrl.openEncyclopedia();
    });
    document.getElementById('activePackPill').addEventListener('click', () => {
        audioService.playSFX('pickup');
        ctrl.openEncyclopedia();
    });
    document.getElementById('btnHint').addEventListener('click', () => handleSmartHint(ctrl));
    document.getElementById('btnClearHint').addEventListener('click', () => ctrl.clearHint());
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
        if (!ctrl.activePack || stateModel.current.unlocked.length < 4) return;
        audioService.playSFX('pickup');
        openQuickQuizModal({ pack: ctrl.activePack, unlocked: stateModel.current.unlocked, audioService });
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

    ['encyclopediaModal', 'resetModal', 'quickQuizModal', 'packCompleteModal'].forEach(id => {
        document.getElementById(id).addEventListener('click', (e) => {
            if (e.target.id !== id) return;
            if (id === 'quickQuizModal') closeQuickQuizModal(audioService);
            else if (id === 'packCompleteModal') closePackCompleteModal();
            else {
                e.target.classList.add('hidden');
                e.target.classList.remove('flex');
            }
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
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
        ctrl.hintPair = [];
        ctrl.modalView.showHintBanner(`🎉 Tuyệt vời! Bạn đã khám phá toàn bộ ${ctrl.activePack.totalChars} ý niệm của gói này!`);
        ctrl.renderSidebar();
        return;
    }

    const targetKey = craftable[Math.floor(Math.random() * craftable.length)];

    const target = ctrl.activePack.db[targetKey];
    ctrl.hintPair = [...target.recipe];

    const searchEl = document.getElementById('searchInput');
    if (searchEl.value) {
        searchEl.value = '';
        document.getElementById('btnClearSearch').classList.add('hidden');
    }

    const ingA = ctrl.activePack.db[ctrl.hintPair[0]];
    const ingB = ctrl.activePack.db[ctrl.hintPair[1]];
    const hintMsg = ctrl.hintPair[0] === ctrl.hintPair[1]
        ? `💡 Thử ghép 2 nguyên tố "${ingA.meaning}" (${ingA.char}) với nhau để tạo "${target.meaning}"!`
        : `💡 Thử ghép "${ingA.meaning}" + "${ingB.meaning}" đang sáng bên phải để tạo "${target.meaning}"!`;

    ctrl.modalView.showHintBanner(hintMsg);
    ctrl.renderSidebar();
    ctrl.sidebarView.scrollToChar(ctrl.hintPair[0]);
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
            `Đã tải xuống hanzi-alchemy-backup.json (toàn bộ các gói, gói hiện tại: ${stateModel.current.unlocked.length}/${ctrl.activePack.totalChars} từ).`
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
            `Đã nạp dữ liệu sao lưu (${stateModel.current.unlocked.length}/${ctrl.activePack.totalChars} từ, ${stateModel.current.xp} XP ở gói hiện tại).`
        );
    } catch {
        audioService.playSFX('fail');
        ctrl.modalView.showStatusToast('❌ File sao lưu không hợp lệ', 'Vui lòng chọn đúng tệp hanzi-alchemy-backup.json hợp lệ.', true);
    }
}

