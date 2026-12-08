import { applyTileLabelVisibility } from './tile-renderer.js';

export const TILE_W = 104;
export const TILE_H = 112;
const REPULSION_DIST = 52;

/**
 * Finds an open spot near the center of the workspace using spiral search.
 */
export function findOpenCenterSpot(wsRect, tiles) {
    const baseX = Math.max(12, wsRect.width / 2 - TILE_W / 2);
    const baseY = Math.max(12, wsRect.height / 2 - TILE_H / 2);

    for (let attempt = 0; attempt < 24; attempt++) {
        const radius = attempt === 0 ? 0 : 38 + attempt * 14;
        const angle = attempt * 1.15;
        const cx = Math.max(10, Math.min(wsRect.width - TILE_W - 10, baseX + Math.cos(angle) * radius));
        const cy = Math.max(10, Math.min(wsRect.height - TILE_H - 10, baseY + Math.sin(angle) * radius));

        const tooClose = tiles.some(t => {
            const dist = Math.hypot((t.x + TILE_W / 2) - (cx + TILE_W / 2), (t.y + TILE_H / 2) - (cy + TILE_H / 2));
            return dist < 68;
        });
        if (!tooClose) return { x: cx, y: cy };
    }

    return {
        x: Math.max(10, Math.min(wsRect.width - TILE_W - 10, baseX + (Math.random() - 0.5) * 90)),
        y: Math.max(10, Math.min(wsRect.height - TILE_H - 10, baseY + (Math.random() - 0.5) * 90))
    };
}

/**
 * Finds the closest tile within maxDist whose center is nearest to `dragged`.
 */
export function findClosestTile(tiles, dragged, maxDist = 68, filterFn = null) {
    let best = null;
    let minDist = maxDist;
    const cx1 = dragged.x + TILE_W / 2;
    const cy1 = dragged.y + TILE_H / 2;

    for (const other of tiles) {
        if (other.id === dragged.id) continue;
        if (filterFn && !filterFn(other)) continue;
        const cx2 = other.x + TILE_W / 2;
        const cy2 = other.y + TILE_H / 2;
        const d = Math.hypot(cx1 - cx2, cy1 - cy2);
        if (d < minDist) {
            minDist = d;
            best = other;
        }
    }
    return best;
}

/**
 * Runs one repulsion animation step across idle tiles and returns true if any moved.
 */
export function stepRepulsion(tiles, wsRect, activeDragTileId) {
    let movedAny = false;

    for (let i = 0; i < tiles.length; i++) {
        const a = tiles[i];
        if (a.id === activeDragTileId) continue;

        for (let j = i + 1; j < tiles.length; j++) {
            const b = tiles[j];
            if (b.id === activeDragTileId) continue;

            let dx = (b.x + TILE_W / 2) - (a.x + TILE_W / 2);
            let dy = (b.y + TILE_H / 2) - (a.y + TILE_H / 2);
            let dist = Math.hypot(dx, dy);

            if (dist < REPULSION_DIST) {
                if (dist < 0.5) {
                    dx = (Math.random() - 0.5) * 2 || 1;
                    dy = (Math.random() - 0.5) * 2 || 1;
                    dist = Math.hypot(dx, dy);
                }
                const push = (REPULSION_DIST - dist) * 0.28;
                const ux = dx / dist;
                const uy = dy / dist;

                a.x = Math.max(6, Math.min(wsRect.width - TILE_W - 6, a.x - ux * push));
                a.y = Math.max(6, Math.min(wsRect.height - TILE_H - 6, a.y - uy * push));
                b.x = Math.max(6, Math.min(wsRect.width - TILE_W - 6, b.x + ux * push));
                b.y = Math.max(6, Math.min(wsRect.height - TILE_H - 6, b.y + uy * push));

                const elA = document.getElementById(`wtile-${a.id}`);
                const elB = document.getElementById(`wtile-${b.id}`);
                if (elA) { elA.style.left = `${a.x}px`; elA.style.top = `${a.y}px`; }
                if (elB) { elB.style.left = `${b.x}px`; elB.style.top = `${b.y}px`; }
                movedAny = true;
            }
        }
    }

    return movedAny;
}

export function applyResonancePull(el, draggedTile, targetTile) {
    const rEl = document.getElementById(`wtile-${targetTile.id}`);
    el.classList.add('tile-resonance');
    if (rEl) {
        rEl.classList.add('tile-resonance');
        const pullDx = (draggedTile.x - targetTile.x) * 0.14;
        const pullDy = (draggedTile.y - targetTile.y) * 0.14;
        rEl.style.left = `${targetTile.x + pullDx}px`;
        rEl.style.top = `${targetTile.y + pullDy}px`;
        rEl.dataset.pulled = '1';
    }
}

export function resetResonanceVisuals(tiles) {
    document.querySelectorAll('.tile-resonance').forEach(el => {
        el.classList.remove('tile-resonance');
        if (el.dataset.pulled) {
            const id = Number(el.dataset.id);
            const t = tiles.find(item => item.id === id);
            if (t) {
                el.style.left = `${t.x}px`;
                el.style.top = `${t.y}px`;
            }
            delete el.dataset.pulled;
        }
    });
}

/**
 * Toggles .tile-match-glow on both tiles only when the hovered match target changes.
 */
export function syncMatchGlow(draggedEl, prevTargetId, nextTargetTile) {
    const nextId = nextTargetTile ? nextTargetTile.id : null;
    if (prevTargetId === nextId) return nextId;

    if (prevTargetId !== null) {
        document.getElementById(`wtile-${prevTargetId}`)?.classList.remove('tile-match-glow');
    }
    if (nextTargetTile) {
        draggedEl?.classList.add('tile-match-glow');
        document.getElementById(`wtile-${nextId}`)?.classList.add('tile-match-glow');
    } else {
        draggedEl?.classList.remove('tile-match-glow');
    }
    return nextId;
}

export function scheduleActiveRecall(el, char, isStudyMode, isMastered, hasMoved, markTriggered, onReveal) {
    if (!isStudyMode() && !isMastered(char)) return null;
    return setTimeout(() => {
        if (hasMoved()) return;
        markTriggered();
        el.dataset.tempRevealed = '1';
        const opts = { studyMode: isStudyMode(), mastered: isMastered(char) };
        applyTileLabelVisibility(el, char, { ...opts, forceReveal: true });
        onReveal(char);
        if (el._revealTimeout) clearTimeout(el._revealTimeout);
        el._revealTimeout = setTimeout(() => {
            delete el.dataset.tempRevealed;
            applyTileLabelVisibility(el, char, { ...opts, forceReveal: false });
        }, 3000);
    }, 500);
}

export function animateSuctionClear(tiles, wsRect, onDone) {
    const centerX = wsRect.width / 2 - TILE_W / 2;
    const centerY = wsRect.height / 2 - TILE_H / 2;
    tiles.forEach(t => {
        const el = document.getElementById(`wtile-${t.id}`);
        if (el) {
            el.classList.add('tile-suction');
            el.style.left = `${centerX}px`;
            el.style.top = `${centerY}px`;
            setTimeout(() => el.remove(), 390);
        }
    });
    setTimeout(onDone, 390);
}

/**
 * Re-indexes tile z-order into 1..tiles.length so workspace tiles never exceed layer caps (z-40 rift).
 */
export function normalizeZIndices(tiles) {
    const sorted = [...tiles].sort((a, b) => a.z - b.z);
    sorted.forEach((t, idx) => {
        t.z = idx + 1;
        const el = document.getElementById(`wtile-${t.id}`);
        if (el) el.style.zIndex = t.z;
    });
    return sorted.length + 1;
}

export function nextBoundedZ(tiles, topZIndex) {
    const next = topZIndex >= 30 ? normalizeZIndices(tiles) : topZIndex;
    return next + 1;
}

export function clampTileToRect(tileObj, el, wsRect) {
    tileObj.x = Math.max(6, Math.min(wsRect.width - TILE_W - 6, tileObj.x));
    tileObj.y = Math.max(6, Math.min(wsRect.height - TILE_H - 6, tileObj.y));
    el.style.left = `${tileObj.x}px`;
    el.style.top = `${tileObj.y}px`;
}

export function syncDeleteZone(sidebar, deleteOverlay, active) {
    sidebar.classList.toggle('sidebar-delete-zone', active);
    deleteOverlay.classList.toggle('hidden', !active);
}

export function isSidebarInteractive(sidebar) {
    return window.innerWidth >= 640 || sidebar.classList.contains('mobile-drawer-open');
}

export function captureTileSnapshot(tiles) {
    return tiles.map(t => ({ char: t.char, x: t.x, y: t.y }));
}


