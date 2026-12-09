#!/usr/bin/env node
/**
 * Focused E2E audit for Đợt B1 Dopamine mechanisms (Combo 12s, Goal-Gradient, Session Summary).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8096;
const CDP_PORT = 9236;
const BROWSER_BIN = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
if (!BROWSER_BIN) { console.error('[FAIL] Browser not found'); process.exit(1); }

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hanzi-dopamine-'));
const server = spawn('python', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const browser = spawn(BROWSER_BIN, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userDataDir}`, 'about:blank'], { stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));

async function getWsUrl() {
    for (let i = 0; i < 30; i++) {
        try {
            const p = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find(t => t.type === 'page');
            if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl;
        } catch {}
        await wait(200);
    }
    throw new Error('CDP timeout');
}

async function run() {
    for (let i = 0; i < 20; i++) {
        try { if ((await fetch(`http://127.0.0.1:${PORT}/index.html`)).ok) break; } catch {}
        await wait(150);
    }
    const ws = new WebSocket(await getWsUrl());
    await new Promise(r => { ws.onopen = r; });
    let seq = 0;
    const pend = new Map();
    const errors = [];
    ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id && pend.has(m.id)) {
            const { resolve, reject } = pend.get(m.id);
            pend.delete(m.id);
            m.error ? reject(m.error) : resolve(m.result);
        } else if (m.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(m.params));
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
        const id = ++seq;
        pend.set(id, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ id, method, params }));
    });
    const evalJs = async expr => {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
        return r.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    for (let i = 0; i < 25; i++) {
        if (await evalJs(`Boolean(document.querySelector('#sidebarList [data-sidebar-char="水"]'))`)) break;
        await wait(200);
    }

    // 1. Combo 12s & Pitch Multiplier
    const comboRes = await evalJs(`(async () => {
        const { sessionTracker, COMBO_WINDOW_MS } = await import('./js/models/session-tracker.js');
        const { getComboPitchMultiplier } = await import('./js/services/audio-service.js');
        const c1 = sessionTracker.registerMerge(true);
        const c2 = sessionTracker.registerMerge(false);
        sessionTracker.registerRecall();
        return { windowMs: COMBO_WINDOW_MS, c1, c2, m1: getComboPitchMultiplier(1), m4: Number(getComboPitchMultiplier(4).toFixed(4)) };
    })()`);

    // 2. Goal-Gradient countdown & glow at remaining <= 3, then 100%
    const goalRes = await evalJs(`(async () => {
        const { gameController } = await import('./js/controllers/game-controller.js');
        const { stateModel } = await import('./js/models/state-model.js');
        const initTxt = document.getElementById('progressText').textContent;
        const initGlow = document.getElementById('progressText').classList.contains('goal-near-glow');
        stateModel.current.discovered = gameController.activePack.allKeys.slice(0, gameController.activePack.totalChars - 2);
        gameController.updateProgressUI();
        const nearTxt = document.getElementById('progressText').textContent;
        const nearGlow = document.getElementById('progressText').classList.contains('goal-near-glow') && document.getElementById('progressBar').classList.contains('goal-near-glow');
        stateModel.current.discovered = [...gameController.activePack.allKeys];
        gameController.updateProgressUI();
        const fullTxt = document.getElementById('progressText').textContent;
        return { initTxt, initGlow, nearTxt, nearGlow, fullTxt };
    })()`);

    // 3. Session Summary Modal (3 numbers + Study More -> Quick Quiz when dueCount > 0)
    await evalJs(`document.getElementById('btnSessionSummary').click()`);
    await wait(150);
    const summaryRes = await evalJs(`(() => {
        const modal = document.getElementById('sessionSummaryModal');
        const open = Boolean(modal && !modal.classList.contains('hidden'));
        const vals = [document.getElementById('sumNewCount').textContent, document.getElementById('sumRecallCount').textContent, document.getElementById('sumDueCount').textContent];
        const overflow = document.documentElement.scrollWidth > window.innerWidth;
        document.getElementById('btnSessionStudyMore').click();
        return { open, vals, overflow, quizOpened: !document.getElementById('quickQuizModal').classList.contains('hidden') };
    })()`);

    // 4. Đợt B2: Ghost Slot ?, Rare Event Rift + Golden Hint, Streak + 1 Freeze/tuần
    const b2Res = await evalJs(`(async () => {
        const { gameController } = await import('./js/controllers/game-controller.js');
        const { stateModel } = await import('./js/models/state-model.js');
        const { countCraftableBoardPairs } = await import('./js/services/board-hints.js');
        const { checkStreakFreezeOnLoad, recordStreakActivity } = await import('./js/models/streak-engine.js');
        const { getLocalDateKey } = await import('./js/models/srs-engine.js');

        // Reset board & discovered to 5 chars ('水','火','土','风','泥') so craftable recipes exist & Rift can spawn
        stateModel.current.discovered = ['水', '火', '土', '风', '泥'];
        gameController.workspaceView.clearImmediately();
        stateModel.freeHints = 0;
        gameController.updateProgressUI();

        // Ghost Slot ? with 2 craftable tiles (水 + 火 -> 蒸汽, undiscovered) and self-pair safety
        gameController.summonToCenter('水');
        gameController.summonToCenter('火');
        const pill = document.getElementById('ghostPairPill');
        const ghostVisible = !pill.classList.contains('hidden') && pill.textContent.includes('1 cặp');
        const ghostOverflow = document.documentElement.scrollWidth > window.innerWidth;
        const singleSelfCount = countCraftableBoardPairs([{ char: '木' }], { recipeMap: { '木+木': '林' } }, []);
        const doubleSelfCount = countCraftableBoardPairs([{ char: '木' }, { char: '木' }], { recipeMap: { '木+木': '林' } }, []);
        gameController.workspaceView.clearWithSuction();
        const ghostHiddenAfterClear = pill.classList.contains('hidden');

        // Rift near-miss (2 consecutive fails) + reward +1 freeHint + Golden Hint summon
        const t1 = { id: 901, char: '泥', x: 40, y: 120 };
        const t2 = { id: 902, char: '泥', x: 60, y: 120 };
        gameController.attemptMerge(t1, t2);
        const riftAfterOneFail = gameController.riftView.isActive();
        gameController.attemptMerge(t1, t2);
        const riftAfterTwoFails = gameController.riftView.isActive();
        const orbHasLightbulb = (document.getElementById('riftOrb')?.textContent || '').includes('+1 💡');
        gameController.handleRiftSealed(gameController.activePack.db['泥'], 100, 200);
        const badgeEl = document.getElementById('freeHintBadge');
        const badgeAfterSeal = badgeEl?.textContent;
        const btnR = document.getElementById('btnHint').getBoundingClientRect();
        const bR = badgeEl.getBoundingClientRect();
        const badgeGeomOk = bR.height > 0 && bR.height <= 22 && bR.top <= btnR.top && bR.right >= btnR.right - 2;
        document.getElementById('btnHint').click();
        const freeHintsAfterUse = stateModel.freeHints;
        const badgeHiddenAfterUse = getComputedStyle(badgeEl).display === 'none';
        const goldenSpawned = document.querySelectorAll('.workspace-tile.tile-new-aura').length >= 2;

        // Streak Freeze logic (missed 1 day -> consumes 1 freeze, sets lastActiveDate = yesterday)
        const now = new Date(2026, 11, 9, 12, 0, 0);
        const twoDaysAgo = getLocalDateKey(new Date(2026, 11, 7, 12, 0, 0));
        const yesterday = getLocalDateKey(new Date(2026, 11, 8, 12, 0, 0));
        const st = { current: 4, lastActiveDate: twoDaysAgo, freezesLeft: 1, lastFreezeWeek: '2026-W50' };
        const fRes = checkStreakFreezeOnLoad(st, now);
        const freezeOk = fRes.freezeUsed && st.freezesLeft === 0 && st.lastActiveDate === yesterday && st.current === 4;
        const incOk = recordStreakActivity(st, now) && st.current === 5;
        const nextWeekRes = checkStreakFreezeOnLoad(st, new Date(2026, 11, 14, 12, 0, 0));
        const weekRefillOk = nextWeekRes.freezeUsed === false && st.freezesLeft === 1;

        // Check Mobile 84px sidebar, single visible badge & meaning, Study Mode sidebar hiding, & #discoveryToast containment
        const sbRect = document.getElementById('sidebar').getBoundingClientRect();
        const tbRect = document.getElementById('toolbar').getBoundingClientRect();
        const waterCard = document.querySelector('#sidebarList [data-sidebar-char="水"]');
        const isVis = el => Boolean(el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none');
        const mobVisBadges = [...(waterCard?.querySelectorAll('[data-sb-badge]') || [])].filter(isVis);
        const mobSingleBadge = mobVisBadges.length === 1 && mobVisBadges[0].dataset.sbBadge === 'mobile';
        const noDupMeaning = (waterCard?.innerText.split('Nước').length - 1) === 1 && [...(waterCard?.querySelectorAll('.sidebar-meaning') || [])].filter(isVis).length === 1;
        gameController.modalView.showDiscoveryToast({
            item: gameController.activePack.db['泥'],
            itemA: gameController.activePack.db['水'],
            itemB: gameController.activePack.db['土'],
            isNew: true, combo: 2
        });
        await new Promise(r => setTimeout(r, 340));
        const tEl = document.getElementById('discoveryToast');
        const tRect = tEl.getBoundingClientRect();
        const wsRect = document.getElementById('workspaceContainer').getBoundingClientRect();
        const toastInsideWorkspace = tRect.width > 0 && tRect.right <= sbRect.left + 1 && tRect.bottom <= tbRect.top + 1 && tEl.scrollWidth <= tEl.clientWidth + 1;
        const toastLowerHalf = tRect.top > wsRect.top + wsRect.height * 0.4 && tRect.bottom <= wsRect.bottom;
        const toastGeom = { top: Math.round(tRect.top), bottom: Math.round(tRect.bottom), wsTop: Math.round(wsRect.top), wsBottom: Math.round(wsRect.bottom) };
        gameController.modalView.hideToast();
        // Verify Mobile hintBanner wraps cleanly without truncation & vertical touch swipe on sidebar does not spawn tiles
        document.getElementById('btnHint').click();
        const hbEl = document.getElementById('hintBannerText');
        const hintWrapOk = !document.getElementById('hintBanner').classList.contains('hidden') && hbEl.scrollWidth <= hbEl.clientWidth + 1 && hbEl.getBoundingClientRect().right <= wsRect.right + 1;
        document.getElementById('btnClearHint').click();
        const sbListEl = document.getElementById('sidebarList');
        const touchPanYOk = getComputedStyle(sbListEl).touchAction.includes('pan-y');
        const tilesBeforeSwipe = document.querySelectorAll('.workspace-tile').length;
        const labelEl = waterCard.querySelector('.sidebar-meaning');
        const r = labelEl.getBoundingClientRect();
        labelEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + 10, clientY: r.top + 10 }));
        window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: r.left + 10, clientY: r.top - 30 }));
        window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch', clientX: r.left + 10, clientY: r.top - 30 }));
        const swipeNoSpawn = document.querySelectorAll('.workspace-tile').length === tilesBeforeSwipe;
        document.getElementById('btnStudyMode').click();
        const studyHidesSidebarMeaning = [...document.querySelectorAll('#sidebarList [data-sidebar-char="水"] .sidebar-meaning')].every(el => getComputedStyle(el).display === 'none');
        document.getElementById('btnStudyMode').click();

        return { ghostVisible, ghostOverflow, singleSelfCount, doubleSelfCount, ghostHiddenAfterClear, riftAfterOneFail, riftAfterTwoFails, orbHasLightbulb, badgeAfterSeal, badgeGeomOk, badgeHiddenAfterUse, freeHintsAfterUse, goldenSpawned, freezeOk, incOk, weekRefillOk, sbW: Math.round(sbRect.width), sbCssW: getComputedStyle(document.getElementById('sidebar')).width, mobSingleBadge, noDupMeaning, toastInsideWorkspace, toastLowerHalf, toastGeom, hintWrapOk, touchPanYOk, swipeNoSpawn, studyHidesSidebarMeaning };
    })()`);

    // 4b. Packs 5 & 6 (work_hsk3, life_hsk3) unlocked, HSK 3+ (+30 each), 35 MP3 HTTP 200, & 6-pack #packSwitcher on Mobile 375x812
    const workPackRes = await evalJs(`(async () => {
        const { gameController } = await import('./js/controllers/game-controller.js');
        const { stateModel } = await import('./js/models/state-model.js');
        const { computeHskCoverage, preloadAllPacks } = await import('./js/services/pack-service.js');
        await preloadAllPacks();
        const checkPack = async (id, testChars) => {
            const before = computeHskCoverage(stateModel.packs, stateModel.vocab);
            await gameController.switchPack(id);
            const pack = gameController.activePack;
            stateModel.current.discovered = [...pack.allKeys];
            const delta = computeHskCoverage(stateModel.packs, stateModel.vocab).hsk3Plus - before.hsk3Plus;
            gameController.workspaceView.clearImmediately();
            const wsR = document.getElementById('workspace').getBoundingClientRect();
            const tilesOk = testChars.every(ch => {
                gameController.summonToCenter(ch);
                const el = [...document.querySelectorAll('.workspace-tile')].pop();
                const tR = el.getBoundingClientRect(), pR = el.querySelector('.pinyin-label').getBoundingClientRect(), iR = el.querySelector('.el-icon').getBoundingClientRect();
                return tR.right <= wsR.right + 1 && pR.width > 0 && pR.bottom <= iR.top + iR.height * 0.45 && pR.right <= wsR.right + 1;
            });
            const statuses = await Promise.all(pack.allKeys.map(w => fetch('./assets/audio/' + Array.from(w).map(c => 'u' + c.codePointAt(0).toString(16)).join('_') + '.mp3').then(r => r.status)));
            return pack?.packId === id && pack.totalChars === 35 && delta === 30 && tilesOk && statuses.length === 35 && statuses.every(s => s === 200);
        };
        const workOk = await checkPack('work_hsk3', ['完成', '相信', '重要']);
        const lifeOk = await checkPack('life_hsk3', ['锻炼', '空调', '结婚']);
        const cityOk = await checkPack('city_hsk3', ['中间', '地铁', '环境']);
        document.getElementById('btnEncyclopedia').click();
        await new Promise(r => setTimeout(r, 120));
        const ps = document.getElementById('packSwitcher');
        const packSwitcherNoOverflow = ps.querySelectorAll('[data-pack-id]').length === 7 && ps.scrollWidth <= ps.clientWidth + 1;
        document.getElementById('btnCloseEncyclopedia').click();
        const overflow = document.documentElement.scrollWidth > window.innerWidth;
        await gameController.switchPack('nature');
        return { workOk, lifeOk, cityOk, packSwitcherNoOverflow, overflow };
    })()`);

    // 5. Desktop (1280x800) sidebar layout: width >= 260, right <= 1280, Icon -> Meaning above Hanzi -> 1 pill badge
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await wait(120);
    const desktopSidebarRes = await evalJs(`(() => {
        const sbRect = document.getElementById('sidebar').getBoundingClientRect();
        const cards = [...document.querySelectorAll('#sidebarList [data-sidebar-char]')];
        const isVis = el => Boolean(el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none');
        const allSingleBadge = cards.length > 0 && cards.every(c => {
            const vb = [...c.querySelectorAll('[data-sb-badge]')].filter(isVis);
            const hz = c.querySelector('[data-sb-hanzi="pc"]');
            const ctr = c.querySelector('[data-sb-center="pc"]');
            const ico = c.querySelector('.hidden.sm\\\\:flex .el-icon');
            return vb.length === 1 && vb[0].dataset.sbBadge === 'pc' && hz && ctr && ico
                && ico.getBoundingClientRect().right <= ctr.getBoundingClientRect().left + 1
                && vb[0].getBoundingClientRect().left >= ctr.getBoundingClientRect().right - 1;
        });
        const allMeaningAboveHanzi = cards.every(c => {
            const vm = [...c.querySelectorAll('.sidebar-meaning')].filter(isVis);
            const hz = c.querySelector('[data-sb-hanzi="pc"]');
            return vm.length === 1 && hz && vm[0].getBoundingClientRect().bottom <= hz.getBoundingClientRect().top + 2;
        });
        const water = document.querySelector('#sidebarList [data-sidebar-char="水"]');
        const waterNoDupMeaning = Boolean(water && (water.innerText.split('Nước').length - 1) === 1);
        const firstCardTopOk = cards[0].getBoundingClientRect().top >= document.getElementById('sidebarList').getBoundingClientRect().top - 1;
        const overflow = document.documentElement.scrollWidth > window.innerWidth;
        return { count: cards.length, sbRight: Math.round(sbRect.right), sbW: Math.round(sbRect.width), sbCssW: getComputedStyle(document.getElementById('sidebar')).width, allSingleBadge, allMeaningAboveHanzi, waterNoDupMeaning, firstCardTopOk, overflow };
    })()`);

    ws.close();
    console.log(JSON.stringify({ errors, comboRes, goalRes, summaryRes, b2Res, workPackRes, desktopSidebarRes }, null, 2));
    const b2Ok = b2Res.ghostVisible && !b2Res.ghostOverflow && b2Res.singleSelfCount === 0 && b2Res.doubleSelfCount === 1 && b2Res.ghostHiddenAfterClear && !b2Res.riftAfterOneFail && b2Res.riftAfterTwoFails && b2Res.orbHasLightbulb && b2Res.badgeAfterSeal === '1' && b2Res.badgeGeomOk && b2Res.badgeHiddenAfterUse && b2Res.freeHintsAfterUse === 0 && b2Res.goldenSpawned && b2Res.freezeOk && b2Res.incOk && b2Res.weekRefillOk && b2Res.sbW === 84 && b2Res.sbCssW === '84px' && b2Res.mobSingleBadge && b2Res.noDupMeaning && b2Res.toastInsideWorkspace && b2Res.toastLowerHalf && b2Res.hintWrapOk && b2Res.touchPanYOk && b2Res.swipeNoSpawn && b2Res.studyHidesSidebarMeaning;
    const workOk = workPackRes.workOk && workPackRes.lifeOk && workPackRes.cityOk && workPackRes.packSwitcherNoOverflow && !workPackRes.overflow;
    const pcOk = desktopSidebarRes.count > 0 && desktopSidebarRes.sbRight <= 1280 && desktopSidebarRes.sbW >= 260 && desktopSidebarRes.sbCssW === '276px' && desktopSidebarRes.allSingleBadge && desktopSidebarRes.allMeaningAboveHanzi && desktopSidebarRes.waterNoDupMeaning && desktopSidebarRes.firstCardTopOk && !desktopSidebarRes.overflow;
    if (errors.length || comboRes.windowMs !== 12000 || comboRes.c2 !== 2 || comboRes.m4 <= comboRes.m1 || !goalRes.initTxt.startsWith('Còn ') || goalRes.initGlow || !goalRes.nearTxt.startsWith('Còn 2') || !goalRes.nearGlow || goalRes.fullTxt !== '🏆 Đủ 100%' || !summaryRes.open || summaryRes.overflow || !summaryRes.quizOpened || !b2Ok || !workOk || !pcOk) {
        process.exitCode = 1;
    }
}

try { await run(); } finally {
    browser.kill(); server.kill(); await wait(300);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}

