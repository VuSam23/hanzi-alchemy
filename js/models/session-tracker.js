export const COMBO_WINDOW_MS = 12000;

class SessionTracker {
    constructor() {
        this.sessionStartedAt = Date.now();
        this.newUnlockedInSession = 0;
        this.recalledInSession = 0;
        this.combo = 0;
        this.comboTimer = null;
    }

    registerMerge(isNew) {
        this.combo += 1;
        if (this.comboTimer) clearTimeout(this.comboTimer);
        this.comboTimer = setTimeout(() => {
            this.combo = 0;
            this.comboTimer = null;
        }, COMBO_WINDOW_MS);
        if (isNew) this.newUnlockedInSession += 1;
        return this.combo;
    }

    resetCombo() {
        this.combo = 0;
        if (this.comboTimer) {
            clearTimeout(this.comboTimer);
            this.comboTimer = null;
        }
    }

    registerRecall() {
        this.recalledInSession += 1;
    }

    getSummary() {
        return {
            newUnlockedInSession: this.newUnlockedInSession,
            recalledInSession: this.recalledInSession,
            sessionStartedAt: this.sessionStartedAt,
            combo: this.combo
        };
    }
}

export const sessionTracker = new SessionTracker();

