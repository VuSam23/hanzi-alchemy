/**
 * Web Audio API (Pentatonic Combo SFX) & Mandarin Audio (pre-generated MP3 + Web Speech fallback).
 */
const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function getComboPitchMultiplier(combo = 1) {
    const step = Math.min(Math.max(0, Number(combo) - 1), 6);
    return Math.pow(2, step / 12);
}

class AudioService {
    constructor() {
        this.audioCtx = null;
        this.enabled = true;
        this.speechAudio = typeof Audio !== 'undefined' ? new Audio() : null;
        this.speechToken = 0;
        this.unlocked = false;
        this.failedAudioSet = new Set();
        if (this.speechAudio) {
            this.speechAudio.preload = 'none';
            this.speechAudio.playsInline = true;
            this.speechAudio.setAttribute('playsinline', '');
        }
        this.bindUnlockGesture();
    }

    bindUnlockGesture() {
        if (typeof window === 'undefined') return;
        const unlock = () => {
            if (this.unlocked) return;
            this.unlocked = true;
            this.getAudioCtx();
            if (this.speechAudio && this.speechToken === 0 && this.speechAudio.paused) {
                const tokenAtUnlock = this.speechToken;
                this.speechAudio.muted = true;
                this.speechAudio.src = SILENT_WAV;
                const p = this.speechAudio.play();
                if (p && typeof p.then === 'function') {
                    p.then(() => {
                        if (this.speechToken === tokenAtUnlock) {
                            this.speechAudio.pause();
                            try { this.speechAudio.currentTime = 0; } catch {}
                            this.speechAudio.muted = false;
                        }
                    }).catch(() => {
                        if (this.speechToken === tokenAtUnlock) this.speechAudio.muted = false;
                    });
                }
            }
            ['pointerdown', 'touchstart', 'keydown'].forEach(ev => window.removeEventListener(ev, unlock, true));
        };
        ['pointerdown', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }));
    }

    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
        if (!this.enabled) {
            this.stopSpeech();
        }
    }

    isEnabled() {
        return this.enabled;
    }

    stopSpeech() {
        this.speechToken += 1;
        if (this.speechAudio) {
            this.speechAudio.onerror = null;
            this.speechAudio.pause();
            try { this.speechAudio.currentTime = 0; } catch {}
        }
        if ('speechSynthesis' in window) {
            try { window.speechSynthesis.cancel(); } catch {}
        }
    }

    wordToAudioUrl(word) {
        const hexParts = Array.from(String(word || '').trim())
            .map(ch => `u${ch.codePointAt(0).toString(16)}`);
        return `./assets/audio/${hexParts.join('_')}.mp3`;
    }

    getAudioCtx() {
        if (!this.audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (AudioContextClass) {
                this.audioCtx = new AudioContextClass();
            }
        }
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }
        return this.audioCtx;
    }

    playTone(freq, duration = 0.14, type = 'sine', volume = 0.12, delay = 0) {
        if (!this.enabled) return;
        const ctx = this.getAudioCtx();
        if (!ctx) return;
        try {
            const startTime = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, startTime);
            gain.gain.setValueAtTime(0.0001, startTime);
            gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(startTime);
            osc.stop(startTime + duration + 0.02);
        } catch {
            // Ignore Web Audio autoplay restrictions before first user gesture
        }
    }

    playSFX(kind, combo = 1) {
        if (!this.enabled) return;
        const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
        switch (kind) {
            case 'pickup':
                this.playTone(440, 0.07, 'sine', 0.08);
                break;
            case 'drop':
                this.playTone(320, 0.08, 'triangle', 0.07);
                break;
            case 'clone':
                this.playTone(523.25, 0.08, 'sine', 0.08, 0);
                this.playTone(659.25, 0.1, 'sine', 0.09, 0.05);
                break;
            case 'reveal':
                this.playTone(659.25, 0.12, 'sine', 0.08);
                break;
            case 'known': {
                const mult = getComboPitchMultiplier(combo);
                this.playTone(523.25 * mult, 0.12, 'triangle', 0.1, 0);
                this.playTone(659.25 * mult, 0.16, 'triangle', 0.1, 0.07);
                break;
            }
            case 'new': {
                const mult = getComboPitchMultiplier(combo);
                const baseIdx = Math.min(Math.max(0, combo - 1), pentatonic.length - 2);
                const f1 = pentatonic[baseIdx] * mult;
                const f2 = pentatonic[Math.min(baseIdx + 1, pentatonic.length - 1)] * mult;
                const f3 = f2 * 1.25;
                this.playTone(f1, 0.16, 'triangle', 0.13, 0);
                this.playTone(f2, 0.18, 'triangle', 0.13, 0.08);
                this.playTone(f3, 0.28, 'sine', 0.14, 0.16);
                break;
            }
            case 'quest':
                this.playTone(587.33, 0.14, 'triangle', 0.12, 0.05);
                this.playTone(783.99, 0.16, 'triangle', 0.12, 0.14);
                this.playTone(1046.5, 0.3, 'sine', 0.14, 0.24);
                break;
            case 'rift':
                pentatonic.forEach((f, idx) => this.playTone(f, 0.18, 'sine', 0.11, idx * 0.06));
                break;
            case 'fail':
                this.playTone(210, 0.12, 'sawtooth', 0.07, 0);
                this.playTone(170, 0.16, 'sawtooth', 0.07, 0.09);
                break;
            case 'clear':
                this.playTone(480, 0.09, 'sine', 0.08, 0);
                this.playTone(340, 0.12, 'sine', 0.08, 0.06);
                this.playTone(240, 0.16, 'sine', 0.07, 0.12);
                break;
        }
    }

    speakWithSpeechSynthesis(text) {
        if (!this.enabled || !('speechSynthesis' in window)) return;
        try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = 'zh-CN';
            utter.rate = 0.88;
            utter.pitch = 1.0;
            window.speechSynthesis.speak(utter);
        } catch (e) {
            console.warn('Speech synthesis unavailable:', e);
        }
    }

    speakHanzi(text) {
        const clean = String(text || '').trim();
        if (!this.enabled || !clean) return;

        this.stopSpeech();
        const token = this.speechToken;
        const url = this.wordToAudioUrl(clean);

        if (!this.speechAudio || this.failedAudioSet.has(url)) {
            this.speakWithSpeechSynthesis(clean);
            return;
        }

        const fallbackOnLoadFailure = () => {
            if (token !== this.speechToken || !this.enabled) return;
            this.failedAudioSet.add(url);
            this.speakWithSpeechSynthesis(clean);
        };

        this.speechAudio.onerror = fallbackOnLoadFailure;
        this.speechAudio.muted = false;
        this.speechAudio.src = url;

        const playPromise = this.speechAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((err) => {
                if (token !== this.speechToken || !this.enabled) return;
                if (err && err.name === 'AbortError') return;
                if (err && err.name === 'NotSupportedError') {
                    this.failedAudioSet.add(url);
                }
                this.speakWithSpeechSynthesis(clean);
            });
        }
    }
}

export const audioService = new AudioService();
