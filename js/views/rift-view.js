const TOUCH_OFFSET_Y = -48;

/**
 * Memory Rift ("Vết Nứt Ký Ức") Active Recall Event View.
 * Uses mobile-safe vertical triangle layout, >=12px edge clamping, and safe dismiss button.
 */
export class RiftView {
    constructor(callbacks) {
        this.callbacks = callbacks;
        this.activeRift = null;
    }

    isActive() {
        return Boolean(this.activeRift);
    }

    spawn(pack, unlocked) {
        const forgedUnlocked = unlocked.filter(c => pack.db[c] && pack.db[c].type === 'forged');
        if (forgedUnlocked.length === 0) return false;

        const recentPool = forgedUnlocked.slice(-6);
        const targetChar = recentPool[Math.floor(Math.random() * recentPool.length)];
        const targetItem = pack.db[targetChar];

        const distractors = pack.allKeys
            .filter(k => k !== targetChar && pack.db[k].meaning !== targetItem.meaning)
            .sort(() => Math.random() - 0.5)
            .slice(0, 2)
            .map(k => ({ char: k, meaning: pack.db[k].meaning, correct: false }));

        if (distractors.length < 2) return false;

        const options = [
            { char: targetChar, meaning: targetItem.meaning, correct: true },
            ...distractors
        ].sort(() => Math.random() - 0.5);

        this.activeRift = { targetChar, targetItem, options, failRecorded: false };
        this.render();
        return true;
    }

    dismiss() {
        this.activeRift = null;
        this.render();
        this.callbacks.onDismissed();
    }

    render() {
        const layer = document.getElementById('memoryRiftLayer');
        if (!layer) return;

        if (!this.activeRift) {
            layer.classList.add('hidden');
            layer.innerHTML = '';
            return;
        }

        const wsRect = this.callbacks.getWorkspaceRect();
        const margin = 12;
        const orbSize = window.innerWidth >= 640 ? 128 : 112;
        const charSizeClass = this.activeRift.targetChar.length > 1 ? 'text-3xl sm:text-4xl' : 'text-5xl';
        const cx = wsRect.width / 2;
        const cy = wsRect.height / 2;

        layer.classList.remove('hidden');
        layer.innerHTML = `
            <div class="absolute inset-0 bg-[#14051A]/55 backdrop-blur-[2px] pointer-events-auto"></div>
            <button id="btnDismissRift" type="button" class="absolute top-2.5 right-2.5 z-50 px-2.5 py-1 rounded-full bg-[#1C0B22]/90 hover:bg-rose-600/80 border border-amber-400/45 text-[11px] font-bold text-amber-100 pointer-events-auto shadow-lg transition active:scale-95">
                Để sau ✕
            </button>
            <div id="riftOrb" class="rift-orb absolute rounded-full w-28 h-28 sm:w-32 sm:h-32 flex flex-col items-center justify-center text-center pointer-events-auto select-none transition-transform px-2"
                 style="left:${Math.round(cx - orbSize / 2)}px; top:${Math.round(cy - orbSize / 2)}px;">
                <span class="text-[9px] font-extrabold uppercase tracking-wider text-amber-300/90">Vết Nứt Ký Ức</span>
                <span class="font-hanzi ${charSizeClass} font-black text-amber-50 leading-none my-1 drop-shadow whitespace-nowrap">${this.activeRift.targetChar}</span>
                <span class="text-[10px] font-bold text-amber-300">+1 💡</span>
            </div>
            <div id="riftHintBar" class="absolute left-1/2 -translate-x-1/2 bottom-3 max-w-[calc(100%-24px)] px-3 py-1.5 rounded-2xl bg-purple-950/90 border border-amber-400/45 text-[11px] font-bold text-amber-100 text-center leading-snug pointer-events-none shadow-lg">
                🔮 Kéo đúng bong bóng nghĩa thả vào quả cầu để phong ấn!
            </div>
        `;

        document.getElementById('btnDismissRift').addEventListener('click', () => this.dismiss());

        const bubbles = this.activeRift.options.map(opt => {
            const bubble = document.createElement('div');
            bubble.className = 'rift-bubble absolute px-3.5 py-2 rounded-full text-xs sm:text-sm font-extrabold text-amber-50 pointer-events-auto select-none flex items-center justify-center min-w-[92px] max-w-[calc(100%-24px)] text-center transition-transform';
            bubble.textContent = opt.meaning;
            layer.appendChild(bubble);
            return { el: bubble, opt, w: bubble.offsetWidth || 104, h: bubble.offsetHeight || 38 };
        });

        const hintBar = document.getElementById('riftHintBar');
        const topSafeY = 44;
        const bottomSafeY = (hintBar ? hintBar.offsetHeight : 36) + 20;

        const clampX = (x, w) => Math.max(margin, Math.min(wsRect.width - w - margin, x));
        const clampY = (y, h) => Math.max(margin, Math.min(wsRect.height - h - margin, y));
        const clampSafeY = (y, h) => Math.max(topSafeY, Math.min(wsRect.height - h - bottomSafeY, y));

        const orbEl = document.getElementById('riftOrb');
        const sideGap = 14;
        const useVerticalStack = wsRect.width < 280 || (bubbles[1].w + bubbles[2].w + sideGap + margin * 2 > wsRect.width);

        const orbLeft = clampX(cx - orbSize / 2, orbSize);
        let orbTop = clampSafeY(cy - orbSize / 2, orbSize);
        let positions = [];

        if (useVerticalStack) {
            const vGap = 14;
            const stackGap = 10;
            const totalH = bubbles[0].h + vGap + orbSize + vGap + bubbles[1].h + stackGap + bubbles[2].h;
            const availH = Math.max(totalH, wsRect.height - topSafeY - bottomSafeY);
            const startY = topSafeY + Math.max(0, (availH - totalH) / 2);

            const b0Top = clampY(startY, bubbles[0].h);
            orbTop = clampY(b0Top + bubbles[0].h + vGap, orbSize);
            const b1Top = clampY(orbTop + orbSize + vGap, bubbles[1].h);
            const b2Top = clampY(b1Top + bubbles[1].h + stackGap, bubbles[2].h);

            positions = [
                { x: clampX(cx - bubbles[0].w / 2, bubbles[0].w), y: b0Top },
                { x: clampX(cx - bubbles[1].w / 2, bubbles[1].w), y: b1Top },
                { x: clampX(cx - bubbles[2].w / 2, bubbles[2].w), y: b2Top }
            ];
        } else {
            const vGap = 18;
            const bottomMaxH = Math.max(bubbles[1].h, bubbles[2].h);
            const totalH = bubbles[0].h + vGap + orbSize + vGap + bottomMaxH;
            const availH = Math.max(totalH, wsRect.height - topSafeY - bottomSafeY);
            const startY = topSafeY + Math.max(0, (availH - totalH) / 2);

            const b0Top = clampY(startY, bubbles[0].h);
            orbTop = clampY(b0Top + bubbles[0].h + vGap, orbSize);
            const bottomRowTop = clampY(orbTop + orbSize + vGap, bottomMaxH);

            const pairTotalW = bubbles[1].w + bubbles[2].w + sideGap;
            const b1Left = clampX(cx - pairTotalW / 2, bubbles[1].w);
            const b2Left = clampX(b1Left + bubbles[1].w + sideGap, bubbles[2].w);

            positions = [
                { x: clampX(cx - bubbles[0].w / 2, bubbles[0].w), y: b0Top },
                { x: b1Left, y: bottomRowTop },
                { x: b2Left, y: bottomRowTop }
            ];
        }

        if (orbEl) {
            orbEl.style.left = `${Math.round(orbLeft)}px`;
            orbEl.style.top = `${Math.round(orbTop)}px`;
        }

        bubbles.forEach((b, idx) => {
            const bx = Math.round(positions[idx].x);
            const by = Math.round(positions[idx].y);
            b.el.style.left = `${bx}px`;
            b.el.style.top = `${by}px`;
            this.attachBubbleEvents(b.el, b.opt, bx, by);
        });
    }

    attachBubbleEvents(bubble, opt, homeX, homeY) {
        bubble.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const isTouch = e.pointerType === 'touch';
            const touchShift = isTouch ? TOUCH_OFFSET_Y : 0;
            const startX = e.clientX;
            const startY = e.clientY;
            const origX = parseFloat(bubble.style.left);
            const origY = parseFloat(bubble.style.top);
            const orbEl = document.getElementById('riftOrb');

            bubble.style.zIndex = 60;
            bubble.style.transform = 'scale(1.1)';
            this.callbacks.onPickup();
            bubble.setPointerCapture(e.pointerId);

            const onMove = (ev) => {
                bubble.style.left = `${origX + (ev.clientX - startX)}px`;
                bubble.style.top = `${origY + (ev.clientY - startY) + touchShift}px`;

                if (orbEl) {
                    const oRect = orbEl.getBoundingClientRect();
                    const bRect = bubble.getBoundingClientRect();
                    const dist = Math.hypot(
                        (oRect.left + oRect.width / 2) - (bRect.left + bRect.width / 2),
                        (oRect.top + oRect.height / 2) - (bRect.top + bRect.height / 2)
                    );
                    orbEl.classList.toggle('rift-orb-hover', dist < 80);
                }
            };

            const onUp = () => {
                bubble.releasePointerCapture(e.pointerId);
                bubble.removeEventListener('pointermove', onMove);
                bubble.removeEventListener('pointerup', onUp);
                bubble.removeEventListener('pointercancel', onUp);
                bubble.style.transform = '';
                bubble.style.zIndex = '';
                if (orbEl) orbEl.classList.remove('rift-orb-hover');

                if (!orbEl || !this.activeRift) return;
                const oRect = orbEl.getBoundingClientRect();
                const bRect = bubble.getBoundingClientRect();
                const dist = Math.hypot(
                    (oRect.left + oRect.width / 2) - (bRect.left + bRect.width / 2),
                    (oRect.top + oRect.height / 2) - (bRect.top + bRect.height / 2)
                );

                if (dist < 85 && opt.correct) {
                    const sealedItem = this.activeRift.targetItem;
                    const cx = oRect.left + oRect.width / 2;
                    const cy = oRect.top + oRect.height / 2;
                    this.activeRift = null;
                    this.render();
                    this.callbacks.onSealed(sealedItem, cx, cy);
                } else if (dist < 85) {
                    const failChar = this.activeRift.failRecorded ? null : this.activeRift.targetChar;
                    this.activeRift.failRecorded = true;
                    this.callbacks.onFail(failChar);
                    orbEl.classList.add('animate-tile-shake');
                    bubble.classList.add('animate-tile-shake');
                    setTimeout(() => {
                        orbEl.classList.remove('animate-tile-shake');
                        bubble.classList.remove('animate-tile-shake');
                    }, 380);
                    bubble.style.left = `${homeX}px`;
                    bubble.style.top = `${homeY}px`;
                } else {
                    bubble.style.left = `${homeX}px`;
                    bubble.style.top = `${homeY}px`;
                }
            };

            bubble.addEventListener('pointermove', onMove);
            bubble.addEventListener('pointerup', onUp);
            bubble.addEventListener('pointercancel', onUp);
        });
    }
}

