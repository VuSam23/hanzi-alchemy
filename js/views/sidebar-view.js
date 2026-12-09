import { getTileInnerHtml, stripAccents } from './tile-renderer.js';

const TILE_W = 104;
const TILE_H = 112;
const TOUCH_OFFSET_Y = -34;
const RESONANCE_DIST = 90;

/**
 * Renders the right inventory sidebar, progress header, and handles sidebar drag/tap interactions.
 */
export class SidebarView {
    constructor(callbacks) {
        this.callbacks = callbacks;
    }

    render({ pack, unlocked, lastDiscovered, hideDepleted, studyMode = false, hintPair, getRemainingCount }) {
        const list = document.getElementById('sidebarList');
        const searchInput = document.getElementById('searchInput');
        const rawQuery = searchInput.value.trim();
        document.getElementById('btnClearSearch').classList.toggle('hidden', !rawQuery);
        const normQuery = stripAccents(rawQuery);

        const items = unlocked
            .map(c => ({ item: pack.db[c], remaining: getRemainingCount(c) }))
            .filter(({ item, remaining }) => {
                if (!item) return false;
                if (normQuery) {
                    return (
                        item.char.includes(rawQuery) ||
                        stripAccents(item.meaning).includes(normQuery) ||
                        stripAccents(item.pinyin).includes(normQuery) ||
                        stripAccents(item.hanviet).includes(normQuery)
                    );
                }
                if (hideDepleted && remaining === 0) return false;
                return true;
            })
            .sort((a, b) => {
                const aDone = a.remaining === 0 ? 1 : 0;
                const bDone = b.remaining === 0 ? 1 : 0;
                if (aDone !== bDone) return aDone - bDone;
                return a.item.meaning.localeCompare(b.item.meaning, 'vi');
            });

        if (items.length === 0) {
            const emptyMsg = (!normQuery && hideDepleted)
                ? 'Các thẻ hiện có đều đã xong!<br><span class="text-amber-300/80">Tắt "Ẩn thẻ đã xong" để xem lại.</span>'
                : 'Không tìm thấy nguyên tố';
            list.innerHTML = `<div class="text-center text-xs text-purple-300/60 py-8 px-2 leading-relaxed">${emptyMsg}</div>`;
            return;
        }

        list.innerHTML = '';
        items.forEach(({ item, remaining }) => {
            const isHinted = hintPair.includes(item.char);
            const isNew = item.char === lastDiscovered;
            const depleted = remaining === 0;

            const card = document.createElement('div');
            card.dataset.sidebarChar = item.char;
            card.className = `sidebar-element ${depleted ? 'sidebar-depleted' : ''} ${isNew ? 'tile-new-aura' : ''} ${isHinted ? 'tile-hint-pulse' : ''} rounded-xl bg-white/[0.035] border border-white/[0.07] sm:bg-transparent sm:border-0 sm:hover:bg-white/[0.04] sm:px-2.5 sm:py-2 cursor-grab active:cursor-grabbing relative`;
            card.innerHTML = getTileInnerHtml(item, { compact: true, remainingCount: remaining, studyMode });

            this.attachTileEvents(card, item);
            list.appendChild(card);
        });
    }

    attachTileEvents(el, item) {
        el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;

            const isTouch = e.pointerType === 'touch';
            const touchShift = isTouch ? TOUCH_OFFSET_Y : 0;
            const startX = e.clientX;
            const startY = e.clientY;
            let dragging = false;
            let ghost = null;
            let hoverTarget = null;
            let resonanceTarget = null;
            let canceledByScroll = false;

            const startGhostDrag = (clientX, clientY) => {
                dragging = true;
                this.callbacks.onPickup();
                ghost = document.createElement('div');
                ghost.className = 'fixed pointer-events-none z-[95] alchemy-element tile-dragging flex flex-col items-center justify-center p-1 select-none';
                ghost.style.width = `${TILE_W}px`;
                ghost.style.height = `${TILE_H}px`;
                ghost.style.left = `${clientX - TILE_W / 2}px`;
                ghost.style.top = `${clientY - TILE_H / 2 + touchShift}px`;
                ghost.innerHTML = getTileInnerHtml(item, {
                    compact: false,
                    studyMode: this.callbacks.isStudyMode(),
                    mastered: this.callbacks.isMastered(item.char)
                });
                document.body.appendChild(ghost);
            };

            const onMove = (ev) => {
                if (canceledByScroll) return;
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;

                if (!dragging) {
                    if (isTouch) {
                        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
                            canceledByScroll = true;
                            cleanup();
                            return;
                        }
                        if (dx < -14 && Math.abs(dx) >= Math.abs(dy)) {
                            startGhostDrag(ev.clientX, ev.clientY);
                        }
                    } else if (Math.hypot(dx, dy) > 6) {
                        startGhostDrag(ev.clientX, ev.clientY);
                    }
                }

                if (dragging && ghost) {
                    ev.preventDefault();
                    const visualY = ev.clientY + touchShift;
                    ghost.style.left = `${ev.clientX - TILE_W / 2}px`;
                    ghost.style.top = `${visualY - TILE_H / 2}px`;

                    if (hoverTarget) {
                        this.callbacks.highlightDropTarget(hoverTarget.id, false);
                        hoverTarget = null;
                    }
                    this.callbacks.clearResonanceVisuals();
                    ghost.classList.remove('tile-resonance');
                    resonanceTarget = null;

                    const wsRect = this.callbacks.getWorkspaceRect();
                    if (ev.clientX < wsRect.right) {
                        const tempObj = {
                            id: -1,
                            x: ev.clientX - wsRect.left - TILE_W / 2,
                            y: visualY - wsRect.top - TILE_H / 2
                        };
                        hoverTarget = this.callbacks.findClosestTile(tempObj, 68);
                        if (hoverTarget) {
                            this.callbacks.highlightDropTarget(hoverTarget.id, true);
                        }
                        resonanceTarget = this.callbacks.findClosestTile(
                            tempObj,
                            RESONANCE_DIST,
                            (other) => this.callbacks.isUndiscoveredPair(item.char, other.char)
                        );
                        if (resonanceTarget) {
                            ghost.classList.add('tile-resonance');
                            this.callbacks.highlightResonance(resonanceTarget.id);
                        }
                    }
                }
            };

            const onUp = (ev) => {
                cleanup();
                if (canceledByScroll) return;

                const wsRect = this.callbacks.getWorkspaceRect();
                this.callbacks.clearResonanceVisuals();

                if (!dragging) {
                    if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 8) {
                        this.callbacks.onSummon(item.char);
                    }
                    return;
                }

                if (ghost) ghost.remove();
                if (hoverTarget) {
                    this.callbacks.highlightDropTarget(hoverTarget.id, false);
                }

                if (ev.clientX < wsRect.right + 10) {
                    const dropX = ev.clientX - wsRect.left - TILE_W / 2;
                    const dropY = (ev.clientY + touchShift) - wsRect.top - TILE_H / 2;
                    this.callbacks.onDropFromSidebar(item.char, dropX, dropY, hoverTarget || resonanceTarget);
                }
            };

            const onCancel = () => {
                canceledByScroll = true;
                cleanup();
                if (ghost) ghost.remove();
                if (hoverTarget) this.callbacks.highlightDropTarget(hoverTarget.id, false);
                this.callbacks.clearResonanceVisuals();
            };

            const cleanup = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onCancel);
            };

            window.addEventListener('pointermove', onMove, { passive: false });
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onCancel);
        });
    }

    updateHeader({ unlockedCount, totalChars, daily, streak, freeHints = 0, baseCount, activeIngredientCount, hideDepleted, studyMode, soundEnabled, packMeta }) {
        const remaining = totalChars - unlockedCount;
        const pct = totalChars > 0 ? Math.round((unlockedCount / totalChars) * 100) : 0;
        const safeDaily = daily || { count: 0, goal: 10 };
        const safeStreak = streak || { current: 0, freezesLeft: 1 };

        const progressEl = document.getElementById('progressText');
        const barEl = document.getElementById('progressBar');
        const nearGoal = remaining > 0 && remaining <= 3;
        if (progressEl) {
            const mob = typeof window !== 'undefined' && window.innerWidth < 640;
            progressEl.textContent = remaining === 0 ? '🏆 Đủ 100%' : (mob ? `Còn ${remaining}` : `Còn ${remaining} chữ nữa`);
            progressEl.classList.toggle('goal-near-glow', nearGoal);
        }
        const goalEl = document.getElementById('dailyGoalText');
        if (goalEl) goalEl.textContent = window.innerWidth < 640 ? `${safeDaily.count}/${safeDaily.goal}` : `Hôm nay: ${safeDaily.count}/${safeDaily.goal}`;
        const streakEl = document.getElementById('streakText');
        if (streakEl) {
            streakEl.textContent = `🔥 ${safeStreak.current}`;
            streakEl.title = `Chuỗi ${safeStreak.current} ngày • 🧊 Đóng Băng còn ${safeStreak.freezesLeft}/1 tuần này`;
        }
        const hintBadge = document.getElementById('freeHintBadge');
        if (hintBadge) {
            hintBadge.textContent = freeHints > 9 ? '9+' : String(freeHints);
            hintBadge.classList.toggle('hidden', freeHints <= 0);
        }
        const hintEl = document.getElementById('firstRunHint');
        if (hintEl) hintEl.classList.toggle('hidden', unlockedCount > (baseCount || 5));
        if (barEl) {
            barEl.style.width = `${pct}%`;
            barEl.classList.toggle('goal-near-glow', nearGoal);
        }
        const tierBadge = document.getElementById('tierBadge');
        if (tierBadge) tierBadge.textContent = `${unlockedCount}/${totalChars}`;
        document.getElementById('soundIcon').textContent = soundEnabled ? '🔊' : '🔇';

        if (packMeta) {
            document.getElementById('activePackIcon').textContent = packMeta.icon;
            document.getElementById('activePackLabel').textContent = packMeta.label;
        }

        const nextInfo = document.getElementById('nextTierInfo');
        nextInfo.textContent = remaining === 0
            ? '🏆 Đã hoàn thành 100% Bách Khoa!'
            : `Còn ${remaining} từ • ${activeIngredientCount} nguyên tố còn công thức`;

        [
            ['btnHideDepleted', 'hideDepletedTrack', 'hideDepletedKnob'],
            ['toggleHideMastered', 'hideMasteredTrack', 'hideMasteredKnob']
        ].forEach(([btnId, trackId, knobId]) => {
            const btn = document.getElementById(btnId);
            const track = document.getElementById(trackId);
            const knob = document.getElementById(knobId);
            if (!btn || !track || !knob) return;
            btn.setAttribute('aria-checked', hideDepleted ? 'true' : 'false');
            track.className = `relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border transition-colors ${
                hideDepleted ? 'bg-amber-400 border-amber-300' : 'bg-purple-950 border-purple-400/35'
            }`;
            knob.className = `inline-block h-3 w-3 rounded-full transition-transform ${
                hideDepleted ? 'translate-x-[17px] bg-[#1E0B24]' : 'translate-x-0.5 bg-purple-300/80'
            }`;
        });

        const btnStudy = document.getElementById('btnStudyMode');
        if (btnStudy) {
            btnStudy.setAttribute('aria-pressed', studyMode ? 'true' : 'false');
            btnStudy.className = studyMode
                ? 'w-11 h-11 rounded-xl bg-amber-400/25 border-2 border-amber-300 shadow-[0_0_14px_rgba(250,204,21,0.65)] flex items-center justify-center font-hanzi font-black text-lg text-amber-200 transition active:scale-90'
                : 'w-11 h-11 rounded-xl bg-white/5 hover:bg-amber-400/20 border border-white/10 hover:border-amber-400/40 flex items-center justify-center font-hanzi font-black text-lg text-purple-100 transition active:scale-90';
        }
    }

    scrollToChar(char) {
        const el = document.querySelector(`[data-sidebar-char="${char}"]`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

