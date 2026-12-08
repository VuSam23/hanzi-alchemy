#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8099;
const CDP_PORT = 9240;
const BROWSERS = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
];
const BROWSER_BIN = BROWSERS.find(p => fs.existsSync(p));
if (!BROWSER_BIN) throw new Error('Chrome/Edge not found');

function collectFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(ent => {
        const full = path.join(dir, ent.name);
        return ent.isDirectory() ? collectFiles(full) : (ent.name.endsWith('.js') ? [full] : []);
    });
}

function extractTokens() {
    const files = [path.join(ROOT, 'index.html'), ...collectFiles(path.join(ROOT, 'js'))];
    const set = new Set(['z-[66]', 'fixed', 'top-14', 'left-16', 'right-3', 'sm:left-auto', 'sm:right-4', 'sm:max-w-sm', 'line-clamp-2']);
    const re = /-?[a-zA-Z][a-zA-Z0-9\-:\[\]\/.%#!]*/g;
    for (const file of files) {
        const text = fs.readFileSync(file, 'utf8');
        for (const m of text.matchAll(re)) set.add(m[0]);
    }
    return Array.from(set).filter(t => t.length >= 2 && t.length <= 64).join(' ');
}

const htmlDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<script>tailwind.config={theme:{extend:{fontFamily:{sans:['"Plus Jakarta Sans"','sans-serif'],hanzi:['"Noto Serif SC"','serif']}}}}</script>
</head><body><div class="${extractTokens().replace(/"/g, '&quot;')}"></div></body></html>`;

const server = http.createServer((_, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(htmlDoc); });
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-build-'));
let browser;
try {
    await new Promise(r => server.listen(PORT, '127.0.0.1', r));
    browser = spawn(BROWSER_BIN, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userDataDir}`, `http://127.0.0.1:${PORT}/`], { stdio: 'ignore' });
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let wsUrl = '';
    for (let i = 0; i < 30 && !wsUrl; i++, await wait(200)) {
        try { wsUrl = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl || ''; } catch {}
    }
    if (!wsUrl) throw new Error('CDP connection failed');
    const ws = new WebSocket(wsUrl);
    await new Promise(r => { ws.onopen = r; });
    let id = 0;
    const evalJs = expr => new Promise((resolve, reject) => {
        const cur = ++id;
        const onMsg = ev => { const m = JSON.parse(ev.data); if (m.id === cur) { ws.removeEventListener('message', onMsg); m.error ? reject(m.error) : resolve(m.result?.result?.value); } };
        ws.addEventListener('message', onMsg);
        ws.send(JSON.stringify({ id: cur, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
    });
    let css = '';
    for (let i = 0; i < 40; i++) {
        css = await evalJs(`Array.from(document.querySelectorAll('head style')).map(s => s.textContent).join('\\n')`);
        if (css && css.includes('.font-hanzi') && css.length > 8000) break;
        await wait(200);
    }
    ws.close();
    if (!css || !css.includes('.font-hanzi')) throw new Error('Tailwind JIT CSS output incomplete');
    const outPath = path.join(ROOT, 'css', 'tailwind.min.css');
    fs.writeFileSync(outPath, css.replace(/\n{2,}/g, '\n'), 'utf8');
    console.log(`[PASS] Built css/tailwind.min.css (${Buffer.byteLength(css)} bytes)`);
} finally {
    browser?.kill();
    server.close();
    setTimeout(() => { try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {} }, 300);
}

