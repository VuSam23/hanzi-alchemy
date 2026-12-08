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

    await new Promise(r => { ws.onopen = r; });
    ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id && pend.has(m.id)) {
            const { resolve, reject } = pend.get(m.id);
            pend.delete(m.id);
            m.error ? reject(m.error) : resolve(m.result);
        } else if (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')) {
            consoleErrors.push(JSON.stringify(m.params));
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

    // 1. Merge 水 + 土 = 泥
    await evalJs(`['水', '土'].forEach(c => { const el = document.querySelector('#sidebarList [data-sidebar-char="' + c + '"]'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerType: 'mouse' })); });`);
    await wait(300);
    const boxes = await evalJs(`Array.from(document.querySelectorAll('.workspace-tile')).map(el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })`);
    await drag(boxes[0].x, boxes[0].y, boxes[1].x, boxes[1].y);
    await wait(450);
    const mergeRes = await evalJs(`({ progress: document.querySelector('#progressText')?.textContent, xp: document.querySelector('#xpText')?.textContent })`);

    // 2. Study Mode toggle
    await evalJs(`document.querySelector('#btnStudyMode').click()`);
    await wait(150);
    const studyOn = await evalJs(`({ pressed: document.querySelector('#btnStudyMode').getAttribute('aria-pressed'), hidden: document.querySelector('.workspace-tile .meaning-label')?.classList.contains('hidden') })`);
    await evalJs(`document.querySelector('#btnStudyMode').click()`);

    // 3. Encyclopedia topmost, Escape close, MP3 200 OK, Import JSON
    await evalJs(`document.querySelector('#btnEncyclopedia').click()`);
    await wait(200);
    const modalTopmost = await evalJs(`Boolean(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('#encyclopediaModal'))`);
    const closeBtnRect = await evalJs(`(() => { const r = document.querySelector('#btnCloseEncyclopedia').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()`);
    await evalJs(`document.querySelector('#encyclopediaGrid [data-ency-char="泥"]').click()`);
    await wait(500);
    const importRes = await evalJs(`(async () => {
        const { stateModel } = await import('./js/models/state-model.js');
        const modified = stateModel.exportPayload();
        modified.packs.nature.xp = 120;
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify(modified)], 'hanzi-alchemy-backup.json', { type: 'application/json' }));
        const input = document.querySelector('#importJsonInput');
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 350));
        return document.querySelector('#xpText')?.textContent;
    })()`);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(150);
    const closedByEscape = await evalJs(`document.querySelector('#encyclopediaModal').classList.contains('hidden')`);

    // 4. Mobile 375x812 layout & touch targets
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
    await wait(200);
    const mobileAudit = await evalJs(`(() => {
        const rects = {};
        ['btnClear', 'btnEncyclopedia', 'btnHint', 'btnSound', 'btnStudyMode', 'activePackPill', 'btnHideDepleted'].forEach(id => {
            const r = document.getElementById(id)?.getBoundingClientRect();
            if (r) rects[id] = { w: Math.round(r.width), h: Math.round(r.height) };
        });
        return { overflow: document.documentElement.scrollWidth > window.innerWidth, rects };
    })()`);

    ws.close();
    const report = { consoleErrors, failedNet, audioResponses, mergeRes, studyOn, modalTopmost, closeBtnRect, importRes, closedByEscape, mobileAudit };
    console.log(JSON.stringify(report, null, 2));
    if (consoleErrors.length || failedNet.length || !modalTopmost || !closedByEscape || mobileAudit.overflow) {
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
