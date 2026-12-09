import { getLocalDateKey } from './srs-engine.js';

export function getLocalWeekKey(d = new Date()) {
    const tmp = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dayNum = (tmp.getDay() + 6) % 7;
    tmp.setDate(tmp.getDate() - dayNum + 3);
    const firstThu = new Date(tmp.getFullYear(), 0, 4);
    const week = 1 + Math.round(((tmp - firstThu) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
    return `${tmp.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

function shiftedDateKey(nowDate, deltaDays) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + deltaDays);
    return getLocalDateKey(d);
}

export function sanitizeStreakState(raw, nowDate = new Date()) {
    const thisWeek = getLocalWeekKey(nowDate);
    const current = Number.isFinite(raw?.current) && raw.current >= 0 ? Math.floor(raw.current) : 0;
    const lastActiveDate = typeof raw?.lastActiveDate === 'string' && raw.lastActiveDate ? raw.lastActiveDate : null;
    const sameWeek = raw?.lastFreezeWeek === thisWeek;
    const freezesLeft = sameWeek && Number.isFinite(raw?.freezesLeft)
        ? Math.max(0, Math.min(1, Math.floor(raw.freezesLeft)))
        : 1;
    return { current, lastActiveDate, freezesLeft, lastFreezeWeek: thisWeek };
}

/**
 * Checks missed days on startup: consumes 1 weekly Freeze if exactly 1 day was missed,
 * setting lastActiveDate to yesterday so real study today still increments the streak.
 */
export function checkStreakFreezeOnLoad(streak, nowDate = new Date()) {
    const thisWeek = getLocalWeekKey(nowDate);
    if (streak.lastFreezeWeek !== thisWeek) {
        streak.freezesLeft = 1;
        streak.lastFreezeWeek = thisWeek;
    }
    const today = getLocalDateKey(nowDate);
    const yesterday = shiftedDateKey(nowDate, -1);
    const twoDaysAgo = shiftedDateKey(nowDate, -2);

    if (streak.current <= 0 || !streak.lastActiveDate || streak.lastActiveDate === today || streak.lastActiveDate === yesterday) {
        return { freezeUsed: false, reset: false, current: streak.current };
    }
    if (streak.lastActiveDate === twoDaysAgo && streak.freezesLeft > 0) {
        streak.freezesLeft -= 1;
        streak.lastActiveDate = yesterday;
        return { freezeUsed: true, reset: false, current: streak.current };
    }
    streak.current = 0;
    return { freezeUsed: false, reset: true, current: 0 };
}

/**
 * Credits a real learning action (new unlock or correct quiz/rift recall) to the local daily streak.
 */
export function recordStreakActivity(streak, nowDate = new Date()) {
    const thisWeek = getLocalWeekKey(nowDate);
    if (streak.lastFreezeWeek !== thisWeek) {
        streak.freezesLeft = 1;
        streak.lastFreezeWeek = thisWeek;
    }
    const today = getLocalDateKey(nowDate);
    const yesterday = shiftedDateKey(nowDate, -1);
    if (streak.lastActiveDate === today) return false;

    streak.current = streak.lastActiveDate === yesterday ? streak.current + 1 : 1;
    streak.lastActiveDate = today;
    return true;
}

