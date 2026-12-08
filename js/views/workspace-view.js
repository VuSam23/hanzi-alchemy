import { applyTileLabelVisibility, getTileInnerHtml } from './tile-renderer.js';
import {
    animateSuctionClear,
    applyResonancePull,
    findClosestTile,
    findOpenCenterSpot,
    nextBoundedZ,
    resetResonanceVisuals,
    scheduleActiveRecall,
    stepRepulsion,
    syncMatchGlow,
    TILE_H, TILE_W
} from './workspace-physics.js';

export { TILE_H, TILE_W };

const TOUCH_OFFSET_Y = -48;
const RESONANCE_DIST = 90;

/**
 * Manages the freeform tabletop canvas: tile spawning, drag/drop, touch offset,
 * double-tap cloning, repulsion physics, magnetic resonance, and active recall hold.
 */
export class WorkspaceView {
    constructor(callbacks) {
        this.callbacks = callbacks;
        this.tiles = [];
        this.nextTileId = 1;
        this.topZIndex = 1;
        this.activeDragTileId = null;
        this.repulsionRaf = null;
        this.lastTapMap = new Map();
        this.hasActiveRift = false;
    }

    getRect() {
        return document.getElementById('workspace').getBoundingClientRect();
    }

    setRiftActive(active) {
        this.hasActiveRift = Boolean(active);
        this.updateEmptyWatermark();
    }

    updateEmptyWatermark() {
        const wm = document.getElementById('emptyWatermark');
        if (wm) {
            wm.style.opacity = (this.tiles.length > 0 || this.hasActiveRift) ? '0' : '1';
        }
    }

    findOpenCenterSpot() {
        return findOpenCenterSpot(this.getRect(), this.tiles);
    }

    findClosestTile(dragged, maxDist = 68, filterFn = null) {
        return findClosestTile(this.tiles, dragged, maxDist, filterFn);
    }

    highlightDropTarget(tileId, active) {
        const el = document.getElementById(`wtile-${tileId}`);
        if (el) el.classList.toggle('tile-drop-target', active);
    }

    highlightResonance(tileId) {
        const el = document.getElementById(`wtile-${tileId}`);
        if (el) el.classList.add('tile-resonance');
    }

    clearResonanceVisuals() {
        resetResonanceVisuals(this.tiles);
    }

    runRepulsion() {
        if (this.repulsionRaf) cancelAnimationFrame(this.repulsionRaf);
        let steps = 0;

        const tick = () => {
            steps++;
            const movedAny = stepRepulsion(this.tiles, this.getRect(), this.activeDragTileId);
            if (movedAny && steps < 28) {
                this.repulsionRaf = requestAnimationFrame(tick);
            } else {
                this.repulsionRaf = null;
            }
        };

        this.repulsionRaf = requestAnimationFrame(tick);
    }

    spawnTile(item, x, y, animatePop = true, isNewHighlight = false) {
        const ws = document.getElementById('workspace');
        const rect = ws.getBoundingClientRect();
        const clampedX = Math.max(6, Math.min(rect.width - TILE_W - 6, x));
        const clampedY = Math.max(6, Math.min(rect.height - TILE_H - 6, y));

        this.topZIndex = nextBoundedZ(this.tiles, this.topZIndex);
        const tileObj = { id: this.nextTileId++, char: item.char, x: clampedX, y: clampedY, z: this.topZIndex };
        this.tiles.push(tileObj);

        const el = document.createElement('div');
        el.id = `wtile-${tileObj.id}`;
        el.dataset.id = tileObj.id;
        el.className = `workspace-tile alchemy-element ${animatePop ? 'animate-tile-pop' : ''} ${isNewHighlight ? 'tile-new-aura' : ''} flex flex-col items-center justify-center p-1 select-none`;
        el.style.width = `${TILE_W}px`;
        el.style.height = `${TILE_H}px`;
        el.style.left = `${clampedX}px`;
        el.style.top = `${clampedY}px`;
        el.style.zIndex = tileObj.z;
        el.innerHTML = getTileInnerHtml(item, {
            compact: false,
            studyMode: this.callbacks.isStudyMode(),
            mastered: this.callbacks.isMastered(item.char)
        });

        this.attachTileEvents(el, tileObj);
        ws.appendChild(el);
        this.updateEmptyWatermark();
        this.runRepulsion();
        return { tileObj, el };
    }

    removeTile(id) {
        this.tiles = this.tiles.filter(t => t.id !== id);
        const el = document.getElementById(`wtile-${id}`);
        if (el) el.remove();
        this.updateEmptyWatermark();
    }

    clearImmediately() {
        if (this.repulsionRaf) { cancelAnimationFrame(this.repulsionRaf); this.repulsionRaf = null; }
        this.tiles.forEach(t => document.getElementById(`wtile-${t.id}`)?.remove());
        this.tiles = [];
        this.lastTapMap.clear();
        this.updateEmptyWatermark();
    }

    clearWithSuction() {
        if (this.tiles.length === 0) return false;
        const toRemove = [...this.tiles];
        this.tiles = [];
        animateSuctionClear(toRemove, this.getRect(), () => this.updateEmptyWatermark());
        return true;
    }

    shakeAndSeparate(tileA, tileB) {
        const elA = document.getElementById(`wtile-${tileA.id}`);
        const elB = document.getElementById(`wtile-${tileB.id}`);
        if (elA) {
            elA.classList.add('animate-tile-shake');
            const wsRect = this.getRect();
            tileA.x = Math.max(8, Math.min(wsRect.width - TILE_W - 8, tileB.x + (tileA.x >= tileB.x ? 64 : -64)));
            elA.style.left = `${tileA.x}px`;
        }
        if (elB) elB.classList.add('animate-tile-shake');
        this.runRepulsion();
    }

    refreshMasteryLabels() {
        const studyMode = this.callbacks.isStudyMode();
        this.tiles.forEach(t => {
            const el = document.getElementById(`wtile-${t.id}`);
            if (!el || el.dataset.tempRevealed === '1') return;
            applyTileLabelVisibility(el, t.char, { studyMode, mastered: this.callbacks.isMastered(t.char), forceReveal: false });
        });
    }

    attachTileEvents(el, tileObj) {
        el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            e.preventDefault();
            e.stopPropagation();

            const isTouch = e.pointerType === 'touch';
            const now = Date.now();
            const lastTap = this.lastTapMap.get(tileObj.id) || 0;
            const startX = e.clientX;
            const startY = e.clientY;
            const origX = tileObj.x;
            const origY = tileObj.y;
            let moved = false;
            let longPressTriggered = false;

            let longPressTimer = scheduleActiveRecall(
                el, tileObj.char, this.callbacks.isStudyMode, this.callbacks.isMastered,
                () => moved, () => { longPressTriggered = true; }, this.callbacks.onReveal
            );

            this.topZIndex = nextBoundedZ(this.tiles, this.topZIndex);
            tileObj.z = this.topZIndex;
            el.style.zIndex = tileObj.z;
            el.classList.remove('animate-tile-pop', 'animate-tile-shake');
            this.callbacks.onPickup();
            el.setPointerCapture(e.pointerId);

            let currentHoverTarget = null;
            let currentResonanceTarget = null;
            let currentMatchTargetId = null;
            const sidebar = document.getElementById('sidebar');
            const deleteOverlay = document.getElementById('sidebarDeleteOverlay');
            const sbRect = sidebar.getBoundingClientRect();

            const onMove = (ev) => {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                if (!moved && Math.hypot(dx, dy) > 5) {
                    moved = true;
                    this.activeDragTileId = tileObj.id;
                    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
                    el.classList.add('tile-dragging');
                }
                if (!moved) return;

                const touchShift = isTouch ? TOUCH_OFFSET_Y : 0;
                tileObj.x = origX + dx;
                tileObj.y = origY + dy + touchShift;
                el.style.left = `${tileObj.x}px`;
                el.style.top = `${tileObj.y}px`;

                const overSidebar = ev.clientX >= sbRect.left - 12;
                sidebar.classList.toggle('sidebar-delete-zone', overSidebar);
                deleteOverlay.classList.toggle('hidden', !overSidebar);

                if (currentHoverTarget) {
                    this.highlightDropTarget(currentHoverTarget.id, false);
                    currentHoverTarget = null;
                }
                if (currentResonanceTarget) {
                    this.clearResonanceVisuals();
                    el.classList.remove('tile-resonance');
                    currentResonanceTarget = null;
                }

                if (!overSidebar) {
                    currentHoverTarget = this.findClosestTile(tileObj, 68);
                    if (currentHoverTarget) this.highlightDropTarget(currentHoverTarget.id, true);

                    currentResonanceTarget = this.findClosestTile(tileObj, RESONANCE_DIST, (o) => this.callbacks.isUndiscoveredPair(tileObj.char, o.char));
                    if (currentResonanceTarget) {
                        applyResonancePull(el, tileObj, currentResonanceTarget);
                    }
                }
                const matchTarget = (!overSidebar && currentHoverTarget && this.callbacks.isUndiscoveredPair(tileObj.char, currentHoverTarget.char)) ? currentHoverTarget : null;
                currentMatchTargetId = syncMatchGlow(el, currentMatchTargetId, matchTarget);
            };

            const onUp = (ev) => {
                if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
                this.activeDragTileId = null;
                el.releasePointerCapture(e.pointerId);
                el.removeEventListener('pointermove', onMove);
                el.removeEventListener('pointerup', onUp);
                el.removeEventListener('pointercancel', onUp);
                el.classList.remove('tile-dragging', 'tile-resonance');
                this.clearResonanceVisuals();
                currentMatchTargetId = syncMatchGlow(el, currentMatchTargetId, null);

                sidebar.classList.remove('sidebar-delete-zone');
                deleteOverlay.classList.add('hidden');
                if (currentHoverTarget) this.highlightDropTarget(currentHoverTarget.id, false);

                if (!moved) {
                    if (longPressTriggered) return;
                    if (now - lastTap < 330) {
                        this.lastTapMap.delete(tileObj.id);
                        this.callbacks.onDuplicate(tileObj);
                    } else {
                        this.lastTapMap.set(tileObj.id, now);
                    }
                    return;
                }

                const sbRect = sidebar.getBoundingClientRect();
                if (ev.clientX >= sbRect.left - 12) {
                    this.callbacks.onDropSound();
                    this.removeTile(tileObj.id);
                    return;
                }

                const wsRect = this.getRect();
                tileObj.x = Math.max(6, Math.min(wsRect.width - TILE_W - 6, tileObj.x));
                tileObj.y = Math.max(6, Math.min(wsRect.height - TILE_H - 6, tileObj.y));
                el.style.left = `${tileObj.x}px`;
                el.style.top = `${tileObj.y}px`;

                const mergePartner = currentHoverTarget || currentResonanceTarget;
                if (mergePartner) {
                    this.callbacks.onAttemptMerge(tileObj, mergePartner);
                } else {
                    this.callbacks.onDropSound();
                    this.runRepulsion();
                }
            };

        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
    });
}
}
