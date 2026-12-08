const TONES = {
    a: ['ā', 'á', 'ǎ', 'à'],
    e: ['ē', 'é', 'ě', 'è'],
    i: ['ī', 'í', 'ǐ', 'ì'],
    o: ['ō', 'ó', 'ǒ', 'ò'],
    u: ['ū', 'ú', 'ǔ', 'ù'],
    ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ']
};

const MARK_TO_BASE = Object.fromEntries(
    Object.entries(TONES).flatMap(([base, marks]) => marks.map(m => [m, base]))
);

export function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/**
 * Generates 4 distinct tone variants on the first stressed syllable using standard tone placement.
 */
export function generateToneVariants(pinyin) {
    const raw = String(pinyin || '').trim();
    if (!raw) return null;

    let markIdx = -1;
    let baseChar = '';
    for (let i = 0; i < raw.length; i++) {
        if (MARK_TO_BASE[raw[i]]) {
            markIdx = i;
            baseChar = MARK_TO_BASE[raw[i]];
            break;
        }
    }

    if (markIdx !== -1 && TONES[baseChar]) {
        const variants = TONES[baseChar].map(m => raw.slice(0, markIdx) + m + raw.slice(markIdx + 1));
        return new Set(variants).size === 4 ? variants : null;
    }

    // Fallback: apply a > o/e > iu > i/u/ü rule if syllable is unmarked
    const lower = raw.toLowerCase();
    const iuIdx = lower.indexOf('iu');
    let targetIdx = iuIdx !== -1 ? iuIdx + 1 : -1;
    if (targetIdx === -1) {
        for (const v of ['a', 'o', 'e']) {
            const idx = lower.indexOf(v);
            if (idx !== -1) { targetIdx = idx; break; }
        }
    }
    if (targetIdx === -1) {
        for (let i = lower.length - 1; i >= 0; i--) {
            if ('iuü'.includes(lower[i])) { targetIdx = i; break; }
        }
    }
    if (targetIdx === -1 || !TONES[lower[targetIdx]]) return null;
    const variants = TONES[lower[targetIdx]].map(m => raw.slice(0, targetIdx) + m + raw.slice(targetIdx + 1));
    return new Set(variants).size === 4 ? variants : null;
}

function getWordWeight(char, vocab, now) {
    const e = vocab?.[char];
    if (!e || e.seen === 0) return 3;
    if (e.wrong > 0 && e.streak === 0) return 5;
    if (e.dueAt <= now) return 4;
    return 1;
}

function pickWeightedTargets(candidates, count, vocab, now) {
    const pool = [...candidates];
    const picked = [];
    while (pool.length > 0 && picked.length < count) {
        const weights = pool.map(it => getWordWeight(it.char, vocab, now));
        const total = weights.reduce((s, w) => s + w, 0);
        let roll = Math.random() * total;
        let idx = 0;
        for (; idx < weights.length - 1; idx++) {
            roll -= weights[idx];
            if (roll <= 0) break;
        }
        picked.push(pool.splice(idx, 1)[0]);
    }
    return picked;
}

function pickDistinctDistractors(pool, target, keyFn) {
    const seen = new Set([keyFn(target)]);
    const out = [];
    for (const item of shuffle(pool)) {
        const key = keyFn(item);
        if (key && !seen.has(key)) {
            seen.add(key);
            out.push(item);
            if (out.length === 3) break;
        }
    }
    return out;
}

/**
 * Builds up to 5 weighted SRS questions cycling through 4 recall formats.
 */
export function buildWeightedQuestions({ pack, discovered, vocab = {}, canPlayAudio = true, now = Date.now() }) {
    const allUnlocked = (discovered || []).map(ch => pack.db[ch]).filter(Boolean);
    const notKnown = allUnlocked.filter(it => !vocab[it.char]?.known);
    let candidates = notKnown.length >= 4 ? notKnown : allUnlocked;
    if (allUnlocked.length >= 10) {
        const nonBase = candidates.filter(it => it.type !== 'base');
        if (nonBase.length >= 4) candidates = nonBase;
    }

    const targets = pickWeightedTargets(candidates, Math.min(5, candidates.length), vocab, now);
    const modes = canPlayAudio
        ? ['audio_meaning', 'meaning_hanzi', 'hanzi_hanviet', 'tone_pinyin', 'cloze_hanzi']
        : ['meaning_hanzi', 'hanzi_hanviet', 'tone_pinyin', 'cloze_hanzi'];

    return targets.map((target, idx) => {
        const e = vocab[target.char];
        const isPriority = Boolean(e && !e.known && ((e.wrong > 0 && e.streak === 0) || e.dueAt <= now));
        let mode = modes[idx % modes.length];
        let toneVariants = mode === 'tone_pinyin' ? generateToneVariants(target.pinyin) : null;
        if (mode === 'tone_pinyin' && !toneVariants) mode = 'meaning_hanzi';
        if (mode === 'cloze_hanzi' && !(target.example?.zh && target.example.zh.includes(target.char))) {
            mode = 'meaning_hanzi';
        }

        if (mode === 'tone_pinyin') {
            const options = shuffle(toneVariants).map(py => ({ value: py, label: py, isCorrect: py === target.pinyin }));
            return { target, mode, isPriority, options };
        }
        if (mode === 'cloze_hanzi') {
            const items = shuffle([target, ...pickDistinctDistractors(allUnlocked, target, x => x.char)]);
            const clozeZh = target.example.zh.split(target.char).join('____');
            return { target, mode, isPriority, clozeZh, clozeVi: target.example.vi, options: items.map(it => ({ value: it.char, label: it.char, isCorrect: it.char === target.char })) };
        }
        if (mode === 'audio_meaning') {
            const items = shuffle([target, ...pickDistinctDistractors(allUnlocked, target, x => x.meaning)]);
            return { target, mode, isPriority, options: items.map(it => ({ value: it.char, label: it.meaning, sub: it.hanviet, isCorrect: it.char === target.char })) };
        }
        if (mode === 'hanzi_hanviet') {
            const items = shuffle([target, ...pickDistinctDistractors(allUnlocked, target, x => x.hanviet)]);
            return { target, mode, isPriority, options: items.map(it => ({ value: it.hanviet, label: it.hanviet, isCorrect: it.char === target.char })) };
        }
        const items = shuffle([target, ...pickDistinctDistractors(allUnlocked, target, x => x.char)]);
        return { target, mode: 'meaning_hanzi', isPriority, options: items.map(it => ({ value: it.char, label: it.char, isCorrect: it.char === target.char })) };
    });
}

