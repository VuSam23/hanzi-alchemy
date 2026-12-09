import { stateModel } from '../models/state-model.js';
import { audioService } from './audio-service.js';
import { lookupRecipe } from './pack-service.js';

const RIFT_COOLDOWN_MS = 180000;
let activeHint = null;

export function clearActiveHint() { activeHint = null; }

/**
 * Counts unique undiscovered recipes craftable from tiles currently on the workspace.
 */
export function countCraftableBoardPairs(tiles, pack, discovered) {
    if (!pack || !Array.isArray(tiles) || tiles.length < 2) return 0;
    const seenPairs = new Set();
    for (let i = 0; i < tiles.length; i++) {
        for (let j = i + 1; j < tiles.length; j++) {
            const a = tiles[i].char;
            const b = tiles[j].char;
            const res = lookupRecipe(pack, a, b);
            if (res && !discovered.includes(res)) {
                seenPairs.add([a, b].sort().join('+'));
            }
        }
    }
    return seenPairs.size;
}

export function updateGhostSlotPill(tiles, pack, discovered) {
    const pill = document.getElementById('ghostPairPill');
    if (!pill) return 0;
    const count = countCraftableBoardPairs(tiles, pack, discovered);
    pill.textContent = (typeof window !== 'undefined' && window.innerWidth < 640)
        ? `✨ ? ${count} cặp`
        : `✨ ? Có ${count} cặp trên bàn ghép được`;
    pill.classList.toggle('hidden', count <= 0);
    return count;
}

/**
 * Spawns both hint ingredients with golden aura when spending 1 freeHint.
 */
export function summonGoldenHintPair(ctrl, pair, targetItem) {
    if (!ctrl?.activePack || !Array.isArray(pair) || pair.length !== 2) return;
    pair.forEach(ch => {
        const item = ctrl.activePack.db[ch];
        if (!item) return;
        const spot = ctrl.workspaceView.findOpenCenterSpot();
        ctrl.workspaceView.spawnTile(item, spot.x, spot.y, true, true);
    });
    const ingA = ctrl.activePack.db[pair[0]];
    const ingB = ctrl.activePack.db[pair[1]];
    ctrl.modalView.showHintBanner(`✨ Gợi ý Vàng: Đã triệu hồi "${ingA.meaning}" (${ingA.char}) + "${ingB.meaning}" (${ingB.char}) để tạo "${targetItem.meaning}"!`);
}

export function createRiftTriggerTracker() {
    return { consecutiveFails: 0, mergesSinceRift: 0, lastRiftAt: 0 };
}

export function canTriggerRift(tracker, pack, discovered, isRiftActive, now = Date.now()) {
    if (!pack || isRiftActive) return false;
    const hasForged = (discovered || []).some(c => pack.db[c]?.type === 'forged');
    if (!hasForged) return false;
    return tracker.lastRiftAt === 0 || (now - tracker.lastRiftAt) >= RIFT_COOLDOWN_MS || tracker.mergesSinceRift >= 4;
}

export function handleSmartHint(ctrl) {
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
    if (stateModel.freeHints > 0 && stateModel.consumeFreeHint()) {
        const target = ctrl.activePack.db[craftable[Math.floor(Math.random() * craftable.length)]];
        activeHint = null;
        ctrl.hintPair = [...target.recipe];
        summonGoldenHintPair(ctrl, target.recipe, target);
        audioService.playSFX('quest');
        ctrl.updateProgressUI();
        ctrl.renderSidebar();
        return;
    }
    const searchEl = document.getElementById('searchInput');
    if (searchEl.value) { searchEl.value = ''; document.getElementById('btnClearSearch').classList.add('hidden'); }
    const canAdvance = activeHint && activeHint.packId === ctrl.activePack.packId && ctrl.hintPair.length > 0 && craftable.includes(activeHint.targetKey);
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
    const target = ctrl.activePack.db[candidates[Math.floor(Math.random() * candidates.length)]];
    activeHint = { packId: ctrl.activePack.packId, targetKey: target.char, pair: [...target.recipe], step: 1 };
    ctrl.hintPair = [activeHint.pair[0]];
    const ingA = ctrl.activePack.db[activeHint.pair[0]];
    ctrl.modalView.showHintBanner(`💡 Gợi ý (1/2): Thử kết hợp "${ingA.meaning}" (${ingA.char}) + ? để tạo "${target.meaning}"! (Bấm 💡 lần nữa để xem cả cặp)`);
    ctrl.renderSidebar();
    ctrl.sidebarView.scrollToChar(activeHint.pair[0]);
}
