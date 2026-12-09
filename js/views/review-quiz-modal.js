import { escapeHtml } from './tile-renderer.js';
import { buildWeightedQuestions } from '../services/quiz-builder.js';
import { closeModalWithFocus, openModalWithFocus } from './settings-modal.js';

let quizTimers = [];
let activeContinueHandler = null;

function clearQuizTimers() {
    quizTimers.forEach(t => clearTimeout(t));
    quizTimers = [];
    if (activeContinueHandler) {
        window.removeEventListener('keydown', activeContinueHandler);
        activeContinueHandler = null;
    }
}

export function isQuickQuizOpen() {
    const modal = document.getElementById('quickQuizModal');
    return Boolean(modal && !modal.classList.contains('hidden'));
}

export function closeQuickQuizModal(audioService) {
    clearQuizTimers();
    if (audioService) audioService.stopSpeech();
    const modal = document.getElementById('quickQuizModal');
    if (!modal) return;
    closeModalWithFocus(modal);
}

function buildPromptHtml(q, canAudio) {
    const priorityTag = q.isPriority
        ? '<div class="inline-block mb-1.5 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-[10px] font-bold text-amber-200">🔁 Cần ôn theo SRS</div>'
        : '';

    if (q.mode === 'audio_meaning') {
        return `<div class="text-center py-1.5">
            ${priorityTag}
            <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-2">Nghe phát âm & chọn nghĩa đúng</div>
            <button id="btnQuizSpeak" type="button" class="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-amber-100 text-xs font-extrabold transition active:scale-95">
                <span>🔊</span><span>Nghe lại phát âm</span>
            </button>
        </div>`;
    }
    if (q.mode === 'hanzi_hanviet') {
        return `<div class="text-center py-1.5">
            ${priorityTag}
            <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-1">Chọn âm Hán-Việt đúng của chữ</div>
            <div class="font-hanzi text-4xl font-black text-amber-100 leading-tight">${escapeHtml(q.target.char)}</div>
        </div>`;
    }
    if (q.mode === 'tone_pinyin') {
        const speakChip = canAudio
            ? `<button id="btnQuizSpeak" type="button" aria-label="Nghe phát âm" class="ml-2 inline-flex items-center justify-center w-8 h-8 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/45 text-sm align-middle transition active:scale-95">🔊</button>`
            : '';
        return `<div class="text-center py-1.5">
            ${priorityTag}
            <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-1">Chọn thanh điệu Pinyin đúng</div>
            <div class="flex items-center justify-center">
                <span class="font-hanzi text-4xl font-black text-amber-100 leading-tight">${escapeHtml(q.target.char)}</span>${speakChip}
            </div>
            <div class="text-xs text-purple-200/80 mt-0.5">${escapeHtml(q.target.meaning)}</div>
        </div>`;
    }
    if (q.mode === 'cloze_hanzi') {
        return `<div class="text-center py-1.5">
            ${priorityTag}
            <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-1">Điền chữ Hán vào chỗ trống</div>
            <div class="font-hanzi text-2xl sm:text-3xl font-black text-amber-100 leading-snug">${escapeHtml(q.clozeZh)}</div>
            <div class="text-xs text-purple-200/80 mt-1">${escapeHtml(q.clozeVi)}</div>
        </div>`;
    }
    return `<div class="text-center py-1.5">
        ${priorityTag}
        <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-1">Chọn chữ Hán ứng với nghĩa</div>
        <div class="text-lg font-extrabold text-amber-200">"${escapeHtml(q.target.meaning)}"</div>
        <div class="text-[11px] font-semibold text-amber-300/75 mt-0.5">Hán-Việt: ${escapeHtml(q.target.hanviet)}</div>
    </div>`;
}

function buildOptionHtml(q, opt, idx) {
    const labels = ['A', 'B', 'C', 'D'];
    const tag = `<span class="text-[10px] font-extrabold text-purple-300/70 bg-black/25 px-1.5 py-0.5 rounded shrink-0">${labels[idx] || idx + 1}</span>`;
    let mainHtml = '';
    if (q.mode === 'meaning_hanzi' || q.mode === 'cloze_hanzi') {
        mainHtml = `<span class="font-hanzi text-3xl font-black text-amber-100 leading-none">${escapeHtml(opt.label)}</span>`;
    } else if (q.mode === 'tone_pinyin') {
        mainHtml = `<span class="text-base font-extrabold text-emerald-200">${escapeHtml(opt.label)}</span>`;
    } else if (q.mode === 'hanzi_hanviet') {
        mainHtml = `<span class="text-sm font-extrabold text-amber-100">${escapeHtml(opt.label)}</span>`;
    } else {
        mainHtml = `<div class="text-left min-w-0">
            <div class="text-xs sm:text-sm font-extrabold text-amber-100 leading-snug line-clamp-2">${escapeHtml(opt.label)}</div>
            ${opt.sub ? `<div class="text-[10px] font-semibold text-amber-300/75">${escapeHtml(opt.sub)}</div>` : ''}
        </div>`;
    }
    return `<button type="button" data-quiz-opt="${escapeHtml(opt.value)}" data-quiz-correct="${opt.isCorrect ? '1' : '0'}" class="quiz-opt min-h-[64px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 px-3 py-2 flex items-center justify-center gap-2 transition active:scale-95">
        ${tag}${mainHtml}
    </button>`;
}

/**
 * Opens the 5-question SRS-weighted quick review quiz modal.
 */
export function openQuickQuizModal({ pack, unlocked, audioService, getVocab, onRecordAnswer }) {
    const modal = document.getElementById('quickQuizModal');
    const subEl = document.getElementById('quickQuizSub');
    const bodyEl = document.getElementById('quickQuizBody');
    if (!modal || !bodyEl || !pack) return;

    const validCount = unlocked.filter(ch => Boolean(pack.db[ch])).length;
    if (validCount < 4) return;

    let questions = [];
    let index = 0;
    let score = 0;
    let locked = false;

    const closeBtn = document.getElementById('btnCloseQuickQuiz');
    if (closeBtn) closeBtn.onclick = () => closeQuickQuizModal(audioService);

    const startRound = () => {
        clearQuizTimers();
        const canAudio = !audioService || audioService.isEnabled();
        const vocab = getVocab ? getVocab() : {};
        questions = buildWeightedQuestions({ pack, discovered: unlocked, vocab, canPlayAudio: canAudio });
        index = 0;
        score = 0;
        locked = false;
        renderQuestion();
    };

    const renderSummary = () => {
        clearQuizTimers();
        if (audioService) audioService.playSFX('quest');
        subEl.textContent = `${pack.title} • Hoàn thành lượt ôn tập`;
        const ratio = questions.length > 0 ? score / questions.length : 0;
        const badge = ratio >= 0.8 ? '🌟 Xuất sắc!' : (ratio >= 0.6 ? '👍 Rất tốt!' : '💪 Tiếp tục luyện nhé!');

        bodyEl.innerHTML = `
            <div class="text-center py-3">
                <div class="text-3xl font-black text-amber-300">${score}/${questions.length} câu đúng</div>
                <div class="inline-block mt-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-xs font-bold text-emerald-200">${badge}</div>
                <p class="text-xs text-purple-200/80 mt-2.5">Đã ưu tiên ôn ${questions.length} từ theo lịch nhớ SRS.</p>
                <div class="mt-5 flex gap-2.5">
                    <button id="btnQuizRestart" type="button" class="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1E0B24] text-xs font-extrabold transition shadow-lg">🔄 Ôn lượt mới</button>
                    <button id="btnQuizDone" type="button" class="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-purple-100 text-xs font-bold transition">Đóng</button>
                </div>
            </div>
        `;
        document.getElementById('btnQuizRestart').onclick = startRound;
        document.getElementById('btnQuizDone').onclick = () => closeQuickQuizModal(audioService);
    };

    const renderQuestion = () => {
        clearQuizTimers();
        if (index >= questions.length) {
            renderSummary();
            return;
        }

        locked = false;
        const q = questions[index];
        const canAudio = !audioService || audioService.isEnabled();
        subEl.textContent = `${pack.title} • Câu ${index + 1}/${questions.length} • Đúng: ${score}`;

        bodyEl.innerHTML = `
            <div class="rounded-2xl bg-black/25 border border-purple-400/20 px-3 py-2.5 mb-3">${buildPromptHtml(q, canAudio)}</div>
            <div class="grid grid-cols-2 gap-2.5">${q.options.map((opt, idx) => buildOptionHtml(q, opt, idx)).join('')}</div>
            <button id="btnQuizUnknown" type="button" class="mt-2.5 w-full min-h-[44px] rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-purple-200/80 text-xs font-bold transition active:scale-[0.99]">❓ Chưa biết</button>
            <div id="quizFeedbackStrip" class="hidden mt-3 rounded-xl px-3 py-2 text-xs text-center font-bold border"></div>
        `;

        const speakBtn = document.getElementById('btnQuizSpeak');
        if (speakBtn && audioService) {
            speakBtn.onclick = () => audioService.speakHanzi(q.target.char);
            quizTimers.push(setTimeout(() => {
                if (isQuickQuizOpen()) audioService.speakHanzi(q.target.char);
            }, 150));
        }

        bodyEl.querySelectorAll('[data-quiz-opt]').forEach(btn => {
            btn.addEventListener('click', () => handleAnswer(btn, q, false));
        });
        const unknownBtn = document.getElementById('btnQuizUnknown');
        if (unknownBtn) unknownBtn.addEventListener('click', () => handleAnswer(null, q, true));
    };

    const advanceQuestion = () => {
        clearQuizTimers();
        index += 1;
        renderQuestion();
    };

    const handleAnswer = (chosenBtn, q, isUnknown) => {
        if (locked) return;
        locked = true;
        const isCorrect = !isUnknown && chosenBtn?.dataset.quizCorrect === '1';
        const allBtns = Array.from(bodyEl.querySelectorAll('[data-quiz-opt]'));

        allBtns.forEach(b => { b.disabled = true; });
        const unknownBtn = document.getElementById('btnQuizUnknown');
        if (unknownBtn) unknownBtn.disabled = true;

        const correctBtn = allBtns.find(b => b.dataset.quizCorrect === '1');
        if (correctBtn) {
            correctBtn.classList.remove('bg-white/5', 'border-white/15');
            correctBtn.classList.add('bg-emerald-500/25', 'border-emerald-400', 'text-emerald-100');
        }

        if (isCorrect) {
            score += 1;
            if (audioService) audioService.playSFX('known');
        } else {
            if (chosenBtn) {
                chosenBtn.classList.remove('bg-white/5', 'border-white/15');
                chosenBtn.classList.add('bg-rose-500/25', 'border-rose-400', 'text-rose-100', 'animate-tile-shake');
            }
            if (audioService) audioService.playSFX('fail');
        }
        if (onRecordAnswer) onRecordAnswer(q.target.char, isCorrect);

        const fb = document.getElementById('quizFeedbackStrip');
        if (fb) {
            const prefix = isCorrect ? '✅ Chính xác!' : (isUnknown ? '💡 Đáp án:' : '❌ Chưa đúng!');
            fb.className = `mt-3 rounded-xl px-3 py-2 text-xs text-center font-bold border flex flex-col items-center gap-1.5 ${
                isCorrect
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
            }`;
            const answerInfo = `<div>${prefix} <span class="font-hanzi text-sm text-amber-200 ml-1">${escapeHtml(q.target.char)}</span> (${escapeHtml(q.target.pinyin)}) [${escapeHtml(q.target.hanviet)}] — ${escapeHtml(q.target.meaning)}</div>`;
            const nextBtnHtml = isCorrect
                ? ''
                : '<button id="btnQuizNext" type="button" class="px-3.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#1E0B24] text-[11px] font-extrabold transition">Tiếp tục →</button>';
            fb.innerHTML = answerInfo + nextBtnHtml;

            if (!isCorrect) {
                const nextBtn = document.getElementById('btnQuizNext');
                if (nextBtn) nextBtn.onclick = advanceQuestion;
                activeContinueHandler = (e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && isQuickQuizOpen()) {
                        e.preventDefault();
                        advanceQuestion();
                    }
                };
                window.addEventListener('keydown', activeContinueHandler);
            }
        }

        quizTimers.push(setTimeout(advanceQuestion, isCorrect ? 700 : 1800));
    };

    openModalWithFocus(modal);
    startRound();
}
