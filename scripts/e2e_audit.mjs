#!/usr/bin/env node
/**
 * Reusable headless Chrome CDP E2E audit for Hanzi Alchemy (Desktop + Mobile 375x812).
 * Usage: node scripts/e2e_audit.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8098;
const CDP_PORT = 9238;
const BROWSER_CANDIDATES = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
];
const BROWSER_BIN = BROWSER_CANDIDATES.find(p => fs.existsSync(p));
if (!BROWSER_BIN) {
    console.error('[FAIL] Chrome or Edge executable not found.');
    process.exit(1);
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hanzi-e2e-'));
const server = spawn('python', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const browser = spawn(BROWSER_BIN, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDataDir}`, 'about:blank'
], { stdio: 'ignore' });

const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function getWsUrl() {
    for (let i = 0; i < 30; i++) {
        try {
            const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
            const page = list.find(t => t.type === 'page');
            if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
        } catch {}
        await wait(200);
    }
    throw new Error('CDP connection timeout');
}

async function run() {
    for (let i = 0; i < 20; i++) {
        try { if ((await fetch(`http://127.0.0.1:${PORT}/index.html`)).ok) break; } catch {}
        await wait(150);
    }

    const ws = new WebSocket(await getWsUrl());
    let seq = 0;
    const pend = new Map();
    const consoleErrors = [];
    const failedNet = [];
    const audioResponses = [];
    const requestUrls = [];

    await new Promise(r => { ws.onopen = r; });
    ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id && pend.has(m.id)) {
            const { resolve, reject } = pend.get(m.id);
            pend.delete(m.id);
            m.error ? reject(m.error) : resolve(m.result);
        } else if (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')) {
            consoleErrors.push(JSON.stringify(m.params));
        } else if (m.method === 'Network.requestWillBeSent') {
            requestUrls.push(m.params.request.url);
        } else if (m.method === 'Network.responseReceived') {
            const { url, status } = m.params.response;
            if (url.includes('/assets/audio/')) audioResponses.push({ url, status });
            if (status >= 400) failedNet.push(`${status} ${url}`);
        }
    };

    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++seq;
        pend.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });
    const evalJs = async (expr) => {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
        return r.result?.value;
    };
    const drag = async (x1, y1, x2, y2) => {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 8; i++) {
            await send('Input.dispatchMouseEvent', {
                type: 'mouseMoved', x: x1 + (x2 - x1) * (i / 8), y: y1 + (y2 - y1) * (i / 8), button: 'left'
            });
            await wait(18);
        }
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });

    for (let i = 0; i < 25; i++) {
        if (await evalJs(`Boolean(document.querySelector('#sidebarList [data-sidebar-char="水"]'))`)) break;
        await wait(200);
    }
    if (!await evalJs(`Boolean(document.querySelector('#sidebarList [data-sidebar-char="水"]'))`)) {
        const diag = await evalJs(`({ ready: document.readyState, body: document.body?.innerText?.slice(0, 120), sidebar: document.getElementById('sidebarList')?.innerHTML?.slice(0, 120) })`);
        throw new Error('Sidebar missing: ' + JSON.stringify({ consoleErrors, failedNet, diag }));
    }

    // 1. First-run hint visible initially, disappears after Merge 水 + 土 = 泥
    const hintBeforeMerge = await evalJs(`!document.getElementById('firstRunHint')?.classList.contains('hidden')`);
    await evalJs(`['水', '土'].forEach(c => { const el = document.querySelector('#sidebarList [data-sidebar-char="' + c + '"]'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerType: 'mouse' })); });`);
    await wait(300);
    const boxes = await evalJs(`Array.from(document.querySelectorAll('.workspace-tile')).map(el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })`);
    await drag(boxes[0].x, boxes[0].y, boxes[1].x, boxes[1].y);
    await wait(450);
    const mergeRes = await evalJs(`({ progress: document.querySelector('#progressText')?.textContent, dailyGoal: document.querySelector('#dailyGoalText')?.textContent, streak: document.querySelector('#streakText')?.textContent, hintBeforeMerge: ${hintBeforeMerge}, hintAfterMerge: !document.getElementById('firstRunHint')?.classList.contains('hidden') })`);

    // 2. Study Mode toggle
    await evalJs(`document.querySelector('#btnStudyMode').click()`);
    await wait(150);
    const studyOn = await evalJs(`({ pressed: document.querySelector('#btnStudyMode').getAttribute('aria-pressed'), hidden: document.querySelector('.workspace-tile .meaning-label')?.classList.contains('hidden') })`);
    await evalJs(`document.querySelector('#btnStudyMode').click()`);

    // 3. Encyclopedia topmost, HSK Coverage, Radical mode, Card order, Quick Quiz, Settings + Focus Trap + Import JSON
    await evalJs(`document.querySelector('#btnEncyclopedia').click()`);
    await wait(300);
    const modalTopmost = await evalJs(`Boolean(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('#encyclopediaModal'))`);
    const closeBtnRect = await evalJs(`(() => { const r = document.querySelector('#btnCloseEncyclopedia').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()`);
    const hskText = await evalJs(`document.getElementById('hskCoverageBar')?.textContent?.trim() || ''`);
    const cardCheck = await evalJs(`(() => { const txt = document.querySelector('#encyclopediaGrid [data-ency-char="泥"]')?.textContent || ''; return { hasMnemonic: txt.includes('Mẹo ghép nhớ nghĩa:'), hasSrsBadge: txt.includes('Cần ôn') || txt.includes('Đã thuộc'), hasExample: txt.includes('💬') }; })()`);
    await evalJs(`document.getElementById('btnModeRadicals').click()`);
    await wait(150);
    const radicalsCheck = await evalJs(`(() => { const g = document.getElementById('encyclopediaGrid')?.textContent || ''; return { hasVariants: g.includes('10 Biến thể bộ thủ cốt lõi'), sampleCount: document.querySelectorAll('[data-radical-speak]').length }; })()`);
    await evalJs(`document.getElementById('btnModeVocab').click()`);
    await wait(150);
    await evalJs(`document.querySelector('#encyclopediaGrid [data-ency-char="泥"]').click()`);
    await wait(500);
    const knownToggleText = await evalJs(`(() => { const b = document.querySelector('#encyclopediaGrid [data-mark-known="泥"]'); b.click(); const after = b.textContent; b.click(); return after; })()`);
    const dueBadgeText = await evalJs(`document.getElementById('quizDueBadge')?.textContent`);
    const srsMergeOk = await evalJs(`(async () => { const { stateModel } = await import('./js/models/state-model.js'); const e = stateModel.vocab['泥']; return Boolean(e && e.seen === 1 && e.correct === 0 && stateModel.getDueCount(['水','火','土','风']) === 0); })()`);
    await evalJs(`document.getElementById('btnQuickQuiz').click()`);
    await wait(200);
    await evalJs(`document.getElementById('btnQuizUnknown')?.click()`);
    await wait(150);
    const quizCheck = await evalJs(`(() => { const fb = document.getElementById('quizFeedbackStrip')?.textContent || ''; const hasNext = Boolean(document.getElementById('btnQuizNext')); const badgeAfter = document.getElementById('quizDueBadge')?.textContent; document.getElementById('btnQuizNext')?.click(); return { fbOk: fb.includes('Đáp án:'), hasNext, badgeAfter, nextSub: document.getElementById('quickQuizSub')?.textContent || '' }; })()`);
    const quizModesOk = await evalJs(`(async () => {
        const { buildWeightedQuestions, generateToneVariants } = await import('./js/services/quiz-builder.js');
        const { gameController } = await import('./js/controllers/game-controller.js');
        const pack = gameController.activePack;
        const pool = pack.allKeys.slice(0, 14);
        const modes = new Set();
        let clozeValid = false;
        for (let i = 0; i < 20; i++) {
            buildWeightedQuestions({ pack, discovered: pool, vocab: {}, canPlayAudio: true }).forEach(q => {
                modes.add(q.mode);
                if (q.mode === 'cloze_hanzi' && q.clozeZh?.includes('____') && !q.clozeZh.includes(q.target.char)) clozeValid = true;
            });
        }
        const tones = generateToneVariants('nǚ');
        return { modes: Array.from(modes).sort(), toneVariants: tones, clozeValid };
    })()`);
    const swCheck = await evalJs(`(async () => { const resp = await fetch('./sw.js'); const reg = await navigator.serviceWorker.getRegistration(); return { swStatus: resp.status, registered: Boolean(reg) }; })()`);
    await evalJs(`document.getElementById('btnCloseQuickQuiz').click()`);
    await wait(120);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(150);
    const closedByEscape = await evalJs(`document.querySelector('#encyclopediaModal').classList.contains('hidden')`);

    await evalJs(`document.getElementById('btnSettings').click()`);
    await wait(150);
    const settingsOpen = await evalJs(`!document.getElementById('settingsModal').classList.contains('hidden')`);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await wait(80);
    const focusInsideSettings = await evalJs(`Boolean(document.activeElement?.closest('#settingsModal'))`);
    const inAppDetectOk = await evalJs(`(async () => { const { detectInAppBrowser } = await import('./js/views/settings-modal.js'); return detectInAppBrowser('Zalo/24.0') && !detectInAppBrowser('Chrome/130'); })()`);
    const feedbackCheck = await evalJs(`(async () => {
        window.__fbPayloads = [];
        const origFetch = window.fetch.bind(window);
        window.fetch = async (url, opts) => {
            if (String(url).includes('script.google.com')) {
                window.__fbPayloads.push(JSON.parse(opts.body));
                return new Response(null, { status: 200 });
            }
            return origFetch(url, opts);
        };
        const input = document.getElementById('feedbackInput');
        const countEl = document.getElementById('feedbackCount');
        const sendBtn = document.getElementById('btnSendFeedback');
        const statusEl = document.getElementById('feedbackStatus');

        input.value = 'ab';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        sendBtn.click();
        await new Promise(r => setTimeout(r, 60));
        const shortKept = input.value === 'ab' && statusEl.textContent.includes('3 ký tự');

        document.querySelector('#feedbackCatGroup [data-fb-cat="🐛 Báo lỗi"]').click();
        input.value = 'Nút gợi ý rất ổn';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const countTxt = countEl.textContent;
        sendBtn.click();
        await new Promise(r => setTimeout(r, 80));
        const sentCleared = input.value === '' && window.__fbPayloads.length === 1;

        input.value = 'Thử spam';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        sendBtn.click();
        await new Promise(r => setTimeout(r, 60));
        const cooldownKept = input.value === 'Thử spam' && statusEl.textContent.includes('giây') && window.__fbPayloads.length === 1;

        window.fetch = origFetch;
        return { shortKept, countTxt, sentCleared, cooldownKept, payload: window.__fbPayloads[0] };
    })()`);
    const importRes = await evalJs(`(async () => {
        const { stateModel } = await import('./js/models/state-model.js');
        const modified = stateModel.exportPayload();
        modified.streak = { ...(modified.streak || {}), current: 5, freezesLeft: 1 };
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify(modified)], 'hanzi-alchemy-backup.json', { type: 'application/json' }));
        const input = document.querySelector('#importJsonInput');
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 350));
        return document.querySelector('#streakText')?.textContent;
    })()`);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(150);
    const settingsClosedByEscape = await evalJs(`document.getElementById('settingsModal').classList.contains('hidden')`);

    // 4. Empty clear shouldn't show undo; Tap tile to speak + Clear & Undo 5s
    await evalJs(`document.getElementById('btnClear').click()`);
    await wait(100);
    const emptyClearHasUndo = await evalJs(`Boolean(document.querySelector('#discoveryToast [data-undo-clear]'))`);
    await evalJs(`(() => { const el = document.querySelector('#sidebarList [data-sidebar-char="水"]'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerType: 'mouse' })); })()`);
    await wait(250);
    const tapBox = await evalJs(`(() => { const r = document.querySelector('.workspace-tile').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: tapBox.x, y: tapBox.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tapBox.x, y: tapBox.y, button: 'left', clickCount: 1 });
    await wait(350);
    await evalJs(`document.getElementById('btnClear').click()`);
    await wait(150);
    const undoBtnVisible = await evalJs(`Boolean(document.querySelector('#discoveryToast [data-undo-clear]'))`);
    await evalJs(`document.querySelector('#discoveryToast [data-undo-clear]')?.click()`);
    await wait(200);
    const restoredCount = await evalJs(`document.querySelectorAll('.workspace-tile').length`);

    // 5. Mobile 375x812 1-hand layout: Bottom Bar, permanent right Sidebar (112px), drag to workspace
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
    await wait(250);
    const fireRect = await evalJs(`(() => { const r = document.querySelector('#sidebarList [data-sidebar-char="火"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`);
    await drag(fireRect.x, fireRect.y, 90, 320);
    await wait(320);
    const mobileAudit = await evalJs(`(() => {
        const rects = {};
        ['btnClear', 'btnEncyclopedia', 'btnHint', 'btnSound', 'btnStudyMode', 'btnSettings', 'btnSessionSummary', 'activePackPill', 'btnHideDepleted'].forEach(id => {
            const r = document.getElementById(id)?.getBoundingClientRect();
            if (r) rects[id] = { w: Math.round(r.width), h: Math.round(r.height) };
        });
        const tb = document.getElementById('toolbar').getBoundingClientRect();
        const sb = document.getElementById('sidebar').getBoundingClientRect();
        return {
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            toolbar: { top: Math.round(tb.top), bottom: Math.round(tb.bottom), w: Math.round(tb.width) },
            sidebar: { left: Math.round(sb.left), w: Math.round(sb.width) },
            workspaceWidth: Math.round(document.getElementById('workspace').getBoundingClientRect().width),
            tileCount: document.querySelectorAll('.workspace-tile').length,
            rects
        };
    })()`);

    ws.close();
    const cdnTailwindRequests = requestUrls.filter(u => u.includes('cdn.tailwindcss.com')).length;
    const sheetRequests = requestUrls.filter(u => u.includes('script.google.com')).length;
    const report = { consoleErrors, failedNet, cdnTailwindRequests, sheetRequests, swCheck, audioResponses, mergeRes, studyOn, modalTopmost, closeBtnRect, hskText, cardCheck, radicalsCheck, knownToggleText, dueBadgeText, quizCheck, quizModesOk, settingsOpen, focusInsideSettings, inAppDetectOk, feedbackCheck, settingsClosedByEscape, importRes, closedByEscape, emptyClearHasUndo, undoBtnVisible, restoredCount, mobileAudit };
    console.log(JSON.stringify(report, null, 2));
    const modesValid = quizModesOk.modes.length === 5 && quizModesOk.clozeValid && quizModesOk.toneVariants.length === 4;
    const fbValid = feedbackCheck.shortKept && feedbackCheck.countTxt === '16/500' && feedbackCheck.sentCleared && feedbackCheck.cooldownKept && Boolean(feedbackCheck.payload?.version) && feedbackCheck.payload?.packId === 'nature';
    if (consoleErrors.length || failedNet.length || cdnTailwindRequests > 0 || sheetRequests > 0 || swCheck.swStatus !== 200 || !swCheck.registered || !mergeRes.hintBeforeMerge || mergeRes.hintAfterMerge || !modalTopmost || !hskText.includes('HSK 1: 1/150') || !cardCheck.hasMnemonic || !cardCheck.hasSrsBadge || !cardCheck.hasExample || !radicalsCheck.hasVariants || radicalsCheck.sampleCount < 4 || knownToggleText !== '✓ Đã biết' || dueBadgeText !== '1' || !srsMergeOk || !quizCheck.fbOk || !quizCheck.hasNext || Number(quizCheck.badgeAfter) < 1 || !quizCheck.nextSub.includes('Câu 2/5') || !modesValid || !settingsOpen || !focusInsideSettings || !inAppDetectOk || !fbValid || !settingsClosedByEscape || importRes !== '🔥 5' || !closedByEscape || emptyClearHasUndo || !undoBtnVisible || restoredCount < 1 || mobileAudit.overflow || mobileAudit.toolbar.top < 700 || mobileAudit.sidebar.w !== 84 || mobileAudit.sidebar.left !== 291) {
        process.exitCode = 1;
    }
}

try {
    await run();
} finally {
    browser.kill();
    server.kill();
    await wait(300);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
