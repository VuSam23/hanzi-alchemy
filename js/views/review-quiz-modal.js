import { escapeHtml } from './tile-renderer.js';

let quizTimers = [];

function clearQuizTimers() {
    quizTimers.forEach(t => clearTimeout(t));
    quizTimers = [];
}

function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function buildQuestions(pack, unlocked, canPlayAudio) {
    const pool = unlocked.map(ch => pack.db[ch]).filter(Boolean);
    const targets = shuffle(pool).slice(0, Math.min(5, pool.length));
    return targets.map((target, idx) => {
        const distractors = shuffle(pool.filter(it => it.char !== target.char)).slice(0, 3);
        const options = shuffle([target, ...distractors]);
        const mode = canPlayAudio && idx % 2 === 0 ? 'audio' : 'meaning';
        return { target, options, mode };
    });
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
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

/**
 * Opens the 5-question quick review quiz inside the Encyclopedia flow.
 */
export function openQuickQuizModal({ pack, unlocked, audioService }) {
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
        questions = buildQuestions(pack, unlocked, canAudio);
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
                <p class="text-xs text-purple-200/80 mt-2.5">Đã ôn ngẫu nhiên ${questions.length} từ trong ${validCount} từ bạn đã mở.</p>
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

        const promptHtml = q.mode === 'audio'
            ? `<div class="text-center py-2">
                   <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-2">Nghe phát âm & chọn chữ Hán đúng</div>
                   <button id="btnQuizSpeak" type="button" class="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-amber-100 text-xs font-extrabold transition active:scale-95">
                       <span>🔊</span><span>Nghe lại phát âm</span>
                   </button>
               </div>`
            : `<div class="text-center py-2">
                   <div class="text-[11px] font-bold uppercase tracking-wider text-purple-200/75 mb-1">Chọn chữ Hán ứng với nghĩa</div>
                   <div class="text-lg font-extrabold text-amber-200">"${escapeHtml(q.target.meaning)}"</div>
                   ${!canAudio ? '<div class="text-[10px] text-purple-300/65 mt-1">🔇 Đang tắt âm thanh — tự động ôn theo nghĩa</div>' : ''}
               </div>`;

        const labels = ['A', 'B', 'C', 'D'];
        const optionsHtml = q.options.map((opt, idx) => `
            <button type="button" data-quiz-opt="${escapeHtml(opt.char)}" class="quiz-opt min-h-[68px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 px-3 py-2.5 flex items-center justify-center gap-2 transition active:scale-95">
                <span class="text-[10px] font-extrabold text-purple-300/70 bg-black/25 px-1.5 py-0.5 rounded">${labels[idx] || idx + 1}</span>
                <span class="font-hanzi text-3xl font-black text-amber-100 leading-none">${escapeHtml(opt.char)}</span>
            </button>
        `).join('');

        bodyEl.innerHTML = `
            <div class="rounded-2xl bg-black/25 border border-purple-400/20 px-3 py-2.5 mb-3">${promptHtml}</div>
            <div class="grid grid-cols-2 gap-2.5">${optionsHtml}</div>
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
            btn.addEventListener('click', () => handleAnswer(btn, q));
        });
    };

    const handleAnswer = (chosenBtn, q) => {
        if (locked) return;
        locked = true;
        const chosenChar = chosenBtn.dataset.quizOpt;
        const isCorrect = chosenChar === q.target.char;
        const allBtns = Array.from(bodyEl.querySelectorAll('[data-quiz-opt]'));

        allBtns.forEach(b => { b.disabled = true; });
        const correctBtn = allBtns.find(b => b.dataset.quizOpt === q.target.char);
        if (correctBtn) {
            correctBtn.classList.remove('bg-white/5', 'border-white/15');
            correctBtn.classList.add('bg-emerald-500/25', 'border-emerald-400', 'text-emerald-100');
        }

        if (isCorrect) {
            score += 1;
            if (audioService) audioService.playSFX('known');
        } else {
            chosenBtn.classList.remove('bg-white/5', 'border-white/15');
            chosenBtn.classList.add('bg-rose-500/25', 'border-rose-400', 'text-rose-100', 'animate-tile-shake');
            if (audioService) audioService.playSFX('fail');
        }

        const fb = document.getElementById('quizFeedbackStrip');
        if (fb) {
            fb.className = `mt-3 rounded-xl px-3 py-2 text-xs text-center font-bold border ${
                isCorrect
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
            }`;
            fb.innerHTML = `${isCorrect ? '✅ Chính xác!' : '❌ Chưa đúng!'} <span class="font-hanzi text-sm text-amber-200 ml-1">${escapeHtml(q.target.char)}</span> (${escapeHtml(q.target.pinyin)}) — ${escapeHtml(q.target.meaning)}`;
        }

        quizTimers.push(setTimeout(() => {
            index += 1;
            renderQuestion();
        }, 850));
    };

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    startRound();
}

