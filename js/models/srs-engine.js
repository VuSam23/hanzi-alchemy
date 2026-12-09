const DAY_MS = 24 * 60 * 60 * 1000;
const INTERVAL_DAYS = [1, 3, 7, 21];

export function ensureVocabEntry(vocab, char) {
    if (!vocab[char] || typeof vocab[char] !== 'object') {
        vocab[char] = { seen: 0, correct: 0, wrong: 0, dueAt: 0, streak: 0, known: false };
    }
    return vocab[char];
}

/**
 * Updates global SRS schedule for a character after an answer attempt.
 */
export function recordAnswer(vocab, char, isCorrect, now = Date.now()) {
    const entry = ensureVocabEntry(vocab, char);
    entry.seen += 1;

    if (isCorrect) {
        entry.correct += 1;
        entry.streak += 1;
        const days = INTERVAL_DAYS[Math.min(entry.streak - 1, INTERVAL_DAYS.length - 1)];
        entry.dueAt = now + days * DAY_MS;
    } else {
        entry.wrong += 1;
        entry.streak = 0;
        entry.dueAt = now;
        entry.known = false;
    }
    return entry;
}

/**
 * Returns characters in pool currently due for review, prioritizing missed/low-streak items.
 */
export function getDueChars(vocab, pool, now = Date.now(), db = null) {
    const rank = (e) => !e ? 2 : (e.wrong > 0 && e.streak === 0 ? 0 : 1);
    return (pool || [])
        .filter(char => {
            const entry = vocab[char];
            if (entry?.known) return false;
            if (entry) return entry.correct === 0 || entry.dueAt <= now;
            return db?.[char]?.type === 'forged';
        })
        .sort((a, b) => {
            const ea = vocab[a];
            const eb = vocab[b];
            const ra = rank(ea);
            const rb = rank(eb);
            if (ra !== rb) return ra - rb;
            if (!ea || !eb) return 0;
            if (ea.streak !== eb.streak) return ea.streak - eb.streak;
            return ea.dueAt - eb.dueAt;
        });
}

/**
 * Marks or unmarks a character as already known so SRS skips repetitive drills.
 */
export function markKnown(vocab, char, known = true, now = Date.now()) {
    const entry = ensureVocabEntry(vocab, char);
    entry.known = Boolean(known);
    if (entry.known) {
        entry.streak = Math.max(entry.streak, INTERVAL_DAYS.length);
        entry.dueAt = now + INTERVAL_DAYS[INTERVAL_DAYS.length - 1] * DAY_MS;
    } else {
        entry.dueAt = now;
    }
    return entry;
}

export function isSrsMastered(vocab, char) {
    const entry = vocab[char];
    return Boolean(entry && (entry.known || entry.streak >= 2));
}

export function getLocalDateKey(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function getDueCount(vocab, pool, now = Date.now(), db = null) {
    return getDueChars(vocab, pool, now, db).length;
}

export function recordDailyStep(daily, nowDate = new Date()) {
    const today = getLocalDateKey(nowDate);
    const yesterday = new Date(nowDate);
    yesterday.setDate(nowDate.getDate() - 1);
    const yesterdayKey = getLocalDateKey(yesterday);

    if (daily.date !== today) {
        if (daily.lastCompletedDate && daily.lastCompletedDate !== today && daily.lastCompletedDate !== yesterdayKey) {
            daily.streak = 0;
        }
        daily.date = today;
        daily.count = 0;
    }

    daily.count += 1;
    if (daily.count >= daily.goal && daily.lastCompletedDate !== today) {
        daily.streak = daily.lastCompletedDate === yesterdayKey ? (daily.streak + 1) : 1;
        daily.lastCompletedDate = today;
    }
    return daily;
}
