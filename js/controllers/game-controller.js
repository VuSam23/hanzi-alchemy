import { getPackMeta } from '../config/packs.js';
import { sessionTracker } from '../models/session-tracker.js';
import { stateModel } from '../models/state-model.js';
import { audioService } from '../services/audio-service.js';
import { canTriggerRift, createRiftTriggerTracker, updateGhostSlotPill } from '../services/board-hints.js';
import { computeHskCoverage, getAllCachedPacks, loadPack, lookupRecipe, preloadAllPacks } from '../services/pack-service.js';
import { ModalView } from '../views/modal-view.js';
import { cancelPackCompleteTimer, closePackCompleteModal, schedulePackCompleteCheck } from '../views/pack-complete-modal.js';
import { RiftView } from '../views/rift-view.js';
import { closeSettingsModal, openSettingsModal } from '../views/settings-modal.js';
import { SidebarView } from '../views/sidebar-view.js';
import { spawnFireworks, spawnShockwaveRing } from '../views/tile-renderer.js';
import { TILE_H, TILE_W, WorkspaceView } from '../views/workspace-view.js';
import { bindToolbarControls } from './toolbar-controller.js';

/**
 * Coordinates game state, pack switching, merging, Memory Rift, and view updates.
 */
class GameController {
    constructor() {
        this.activePack = null;
        this.hintPair = [];
        this.packSwitchToken = 0;
        this.lastAttemptedPackId = null;
        this.completedNotifiedPacks = new Set();
        this.riftTracker = createRiftTriggerTracker();

        this.modalView = new ModalView();
        const shared = {
            getWorkspaceRect: () => this.workspaceView.getRect(),
            isStudyMode: () => stateModel.studyMode,
            isMastered: (c) => stateModel.isMastered(c),
            isUndiscoveredPair: (a, b) => this.isUndiscoveredPair(a, b),
            onPickup: () => audioService.playSFX('pickup')
        };
        this.workspaceView = new WorkspaceView({
            ...shared, onDropSound: () => audioService.playSFX('drop'), onTapSpeak: (c) => audioService.speakHanzi(c),
            onReveal: (c) => { audioService.playSFX('reveal'); audioService.speakHanzi(c); },
            onDuplicate: (t) => this.duplicateTile(t), onAttemptMerge: (a, b) => this.attemptMerge(a, b),
            onBoardChanged: () => this.updateGhostSlot()
        });
        this.sidebarView = new SidebarView({
            ...shared, findClosestTile: (o, d, fn) => this.workspaceView.findClosestTile(o, d, fn),
            highlightDropTarget: (id, on) => this.workspaceView.highlightDropTarget(id, on),
            highlightResonance: (id) => this.workspaceView.highlightResonance(id),
            clearResonanceVisuals: () => this.workspaceView.clearResonanceVisuals(),
            onSummon: (c) => this.summonToCenter(c), onDropFromSidebar: (c, x, y, p) => this.handleDropFromSidebar(c, x, y, p)
        });
        this.riftView = new RiftView({
            ...shared,
            onFail: (ch) => { audioService.playSFX('fail'); if (ch) { stateModel.recordQuizOutcome(ch, false); this.updateProgressUI(); } },
            onDismissed: () => this.workspaceView.setRiftActive(false), onSealed: (item, cx, cy) => this.handleRiftSealed(item, cx, cy)
        });
    }

    async init() {
        bindToolbarControls(this);
        stateModel.loadFromStorage();
        audioService.setEnabled(stateModel.soundEnabled);
        await this.switchPack(stateModel.activePackId, true);
        if (stateModel.pendingFreezeNotice) {
            const kept = stateModel.pendingFreezeNotice;
            stateModel.pendingFreezeNotice = null;
            this.modalView.showStatusToast('🧊 Đóng Băng giữ chuỗi', `Đã dùng Đóng Băng giữ chuỗi ${kept} ngày!`);
        }
    }

    async switchPack(packId, isInitial = false) {
        if (!isInitial && this.activePack && this.activePack.packId === packId) return;
        const token = ++this.packSwitchToken;
        this.lastAttemptedPackId = packId;
        this.modalView.showLoading(`Đang nạp gói "${getPackMeta(packId).label}"...`);

        try {
            const pack = await loadPack(packId);
            if (token !== this.packSwitchToken) return;

            this.activePack = pack;
            sessionTracker.resetCombo();
            this.hintPair = [];
            this.modalView.hideHintBanner();
            this.modalView.hideToast();
            cancelPackCompleteTimer();
            closePackCompleteModal();
            this.workspaceView.clearImmediately();
            if (this.riftView.isActive()) this.riftView.dismiss();
            document.getElementById('searchInput').value = '';

            stateModel.bindPack(pack);
            this.modalView.hideLoading();
            this.renderAll();
            preloadAllPacks();

            if (this.modalView.isEncyclopediaOpen()) await this.openEncyclopedia();
        } catch (err) {
            if (token !== this.packSwitchToken) return;
            this.modalView.showLoadError(`Không thể nạp gói dữ liệu (${err.message}). Hãy chạy qua server HTTP/GitHub Pages.`);
        }
    }

    renderAll() { if (this.activePack) { this.renderSidebar(); this.updateProgressUI(); } }

    renderSidebar() {
        if (!this.activePack) return;
        this.sidebarView.render({
            pack: this.activePack, unlocked: stateModel.current.discovered, lastDiscovered: stateModel.current.lastDiscovered,
            hideDepleted: stateModel.hideDepleted, studyMode: stateModel.studyMode, hintPair: this.hintPair, getRemainingCount: (c) => stateModel.getRemainingRecipeCount(c)
        });
    }

    updateGhostSlot() {
        if (this.activePack) updateGhostSlotPill(this.workspaceView.tiles, this.activePack, stateModel.current.discovered);
    }

    updateProgressUI() {
        if (!this.activePack) return;
        const cur = stateModel.current;
        this.sidebarView.updateHeader({
            unlockedCount: cur.discovered.length, totalChars: this.activePack.totalChars,
            daily: stateModel.daily, streak: stateModel.streak, freeHints: stateModel.freeHints,
            baseCount: this.activePack.baseElements.length,
            activeIngredientCount: cur.discovered.filter(c => !stateModel.isElementDepleted(c)).length,
            hideDepleted: stateModel.hideDepleted, studyMode: stateModel.studyMode,
            soundEnabled: stateModel.soundEnabled, packMeta: getPackMeta(this.activePack.packId)
        });
        this.updateGhostSlot();
    }

    isUndiscoveredPair(charA, charB) {
        const res = lookupRecipe(this.activePack, charA, charB);
        return Boolean(res && !stateModel.current.discovered.includes(res));
    }

    summonToCenter(char) {
        const item = this.activePack?.db[char];
        if (!item) return;
        audioService.playSFX('pickup');
        const spot = this.workspaceView.findOpenCenterSpot();
        this.workspaceView.spawnTile(item, spot.x, spot.y, true, false);
    }

    duplicateTile(tileObj) {
        const item = this.activePack?.db[tileObj.char];
        if (!item) return;
        audioService.playSFX('clone');
        const wsRect = this.workspaceView.getRect();
        const offsetX = (tileObj.x + TILE_W + 28 < wsRect.width) ? 56 : -56;
        const offsetY = (tileObj.y + TILE_H + 20 < wsRect.height) ? 14 : -14;
        this.workspaceView.spawnTile(item, tileObj.x + offsetX, tileObj.y + offsetY, true, false);
    }

    handleDropFromSidebar(char, dropX, dropY, mergePartner) {
        const item = this.activePack?.db[char];
        if (!item) return;
        const { tileObj } = this.workspaceView.spawnTile(item, dropX, dropY, false, false);
        if (mergePartner) this.attemptMerge(tileObj, mergePartner);
        else audioService.playSFX('drop');
    }

    attemptMerge(tileA, tileB) {
        const resultChar = lookupRecipe(this.activePack, tileA.char, tileB.char);
        if (!resultChar) {
            sessionTracker.resetCombo();
            this.riftTracker.consecutiveFails += 1;
            audioService.playSFX('fail');
            this.workspaceView.shakeAndSeparate(tileA, tileB);
            if (this.riftTracker.consecutiveFails >= 2) this.triggerRiftIfReady();
            return;
        }
        this.riftTracker.consecutiveFails = 0;
        this.riftTracker.mergesSinceRift += 1;

        const midX = (tileA.x + tileB.x) / 2;
        const midY = (tileA.y + tileB.y) / 2;
        const wsRect = this.workspaceView.getRect();
        const screenX = wsRect.left + midX + TILE_W / 2;
        const screenY = wsRect.top + midY + TILE_H / 2;
        const charA = tileA.char;
        const charB = tileB.char;

        this.workspaceView.removeTile(tileA.id);
        this.workspaceView.removeTile(tileB.id);

        const { isNew } = stateModel.recordMerge(resultChar);
        const combo = sessionTracker.registerMerge(isNew);
        if (isNew) {
            audioService.playSFX('new', combo);
            spawnShockwaveRing(screenX, screenY);
            spawnFireworks(screenX, screenY, 28);
            this.clearHint();
            const count = stateModel.current.newUnlockCount;
            if (count > 0 && count % 15 === 0) {
                setTimeout(() => {
                    if (!this.modalView.isEncyclopediaOpen()) {
                        this.modalView.showStatusToast('💾 Nhắc sao lưu', 'Đã mở thêm từ mới — Xuất bản sao lưu trong ⚙?');
                    }
                }, 9300);
            }
        } else {
            audioService.playSFX('known', combo);
            spawnShockwaveRing(screenX, screenY);
            spawnFireworks(screenX, screenY, 12);
        }

        const resultItem = this.activePack.db[resultChar];
        this.workspaceView.spawnTile(resultItem, midX, midY, true, isNew);
        this.workspaceView.refreshMasteryLabels();
        this.renderAll();

        this.modalView.showDiscoveryToast({
            item: resultItem, itemA: this.activePack.db[charA], itemB: this.activePack.db[charB],
            isNew, combo, onSpeak: (c) => audioService.speakHanzi(c)
        });
        setTimeout(() => audioService.speakHanzi(resultChar), 140);
        if (isNew) {
            schedulePackCompleteCheck({
                pack: this.activePack, unlockedCount: stateModel.current.discovered.length, daily: stateModel.daily,
                shownSet: this.completedNotifiedPacks, getActivePackId: () => this.activePack?.packId,
                getPackSummary: (pid) => stateModel.getPackSummary(pid), audioService, onSwitchPack: (pid) => this.switchPack(pid),
                onOpenFeedback: () => openSettingsModal({ packTitle: this.activePack?.title || '', focusFeedback: true })
            });
        }
    }

    triggerRiftIfReady() {
        const now = Date.now();
        if (!canTriggerRift(this.riftTracker, this.activePack, stateModel.current.discovered, this.riftView.isActive(), now)) return false;
        if (!this.riftView.spawn(this.activePack, stateModel.current.discovered)) return false;
        this.riftTracker.consecutiveFails = 0;
        this.riftTracker.mergesSinceRift = 0;
        this.riftTracker.lastRiftAt = now;
        this.workspaceView.setRiftActive(true);
        return true;
    }

    handleRiftSealed(item, cx, cy) {
        stateModel.recordQuizOutcome(item.char, true);
        sessionTracker.registerRecall();
        stateModel.addFreeHint(1);
        this.workspaceView.setRiftActive(false);
        this.workspaceView.refreshMasteryLabels();
        this.updateProgressUI();
        audioService.playSFX('rift');
        audioService.speakHanzi(item.char);
        spawnShockwaveRing(cx, cy);
        spawnFireworks(cx, cy, 36);
        this.modalView.showRiftRewardToast(item);
    }

    clearHint() {
        this.hintPair = [];
        this.modalView.hideHintBanner();
        this.renderSidebar();
    }

    async openEncyclopedia() {
        if (!this.activePack) return;
        await preloadAllPacks();
        this.modalView.openEncyclopedia({
            pack: this.activePack, unlocked: stateModel.current.discovered, activePackId: stateModel.activePackId,
            dueCount: stateModel.getDueCount(), getDueCount: () => stateModel.getDueCount(),
            hskCoverage: computeHskCoverage(stateModel.packs, stateModel.vocab),
            allCachedPacks: getAllCachedPacks(), packsState: stateModel.packs,
            getPackSummary: (pid) => stateModel.getPackSummary(pid),
            onSelectPack: (pid) => this.switchPack(pid), onSpeak: (char) => audioService.speakHanzi(char),
            isKnown: (char) => stateModel.isKnown(char), isMastered: (char) => stateModel.isMastered(char),
            onToggleKnown: (char) => { const k = stateModel.toggleKnown(char); this.workspaceView.refreshMasteryLabels(); return k; }
        });
    }

    confirmReset() {
        cancelPackCompleteTimer();
        closePackCompleteModal();
        if (this.activePack) this.completedNotifiedPacks.delete(this.activePack.packId);
        stateModel.resetActivePack();
        sessionTracker.resetCombo();
        if (this.riftView.isActive()) this.riftView.dismiss();
        this.workspaceView.clearImmediately();
        this.clearHint();
        this.modalView.hideToast();
        this.modalView.closeResetModal();
        closeSettingsModal();
        this.modalView.closeEncyclopedia();
        this.workspaceView.refreshMasteryLabels();
        this.renderAll();
        audioService.playSFX('clear');
    }

    handleResize() { if (this.riftView.isActive()) this.riftView.render(); }
}

export const gameController = new GameController();
