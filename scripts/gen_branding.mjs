#!/usr/bin/env node
/**
 * Generate PNG branding & Open Graph preview assets in assets/branding/ via headless Chrome.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRAND_DIR = path.join(ROOT, 'assets', 'branding');
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find(p => fs.existsSync(p));
if (!CHROME) throw new Error('Chrome/Edge not found');

const svgSrc = fs.readFileSync(path.join(BRAND_DIR, 'icon.svg'), 'utf8');
const svgFlatBg = svgSrc.replace('<rect width="512" height="512" rx="108" fill="url(#bg)"/>', '<rect width="512" height="512" fill="url(#bg)"/>');
const ogSvg = svgSrc.replace('width="512" height="512"', 'width="240" height="240" style="display:block;"');
const ogHtml = `<!doctype html><html><body style="margin:0;overflow:hidden;width:1200px;height:630px;background:radial-gradient(circle at 22% 30%,#381447 0%,#1E0B24 55%,#16071B 100%);display:flex;align-items:center;justify-content:center;gap:56px;padding:0 72px;box-sizing:border-box;font-family:'Segoe UI',sans-serif;color:#FEF3C7;">
  <div style="width:240px;height:240px;flex-shrink:0;border-radius:52px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.65);">${ogSvg}</div>
  <div style="display:flex;flex-direction:column;gap:14px;">
    <div style="font-size:20px;font-weight:800;letter-spacing:2px;color:#34D399;text-transform:uppercase;">Concept Alchemy • HSK 1–4</div>
    <div style="font-size:60px;font-weight:900;line-height:1.1;color:#FDE68A;">Hanzi Alchemy</div>
    <div style="font-size:30px;font-weight:700;color:#E9D5FF;">Luyện Kim Chữ Hán — Ghép Ý Niệm Trực Quan</div>
    <div style="display:flex;gap:12px;margin-top:10px;font-size:20px;font-weight:700;">
      <span style="padding:8px 16px;border-radius:999px;background:rgba(250,204,21,0.14);border:1.5px solid rgba(250,204,21,0.45);color:#FDE047;">4 Chủ Đề • 140 Từ</span>
      <span style="padding:8px 16px;border-radius:999px;background:rgba(52,211,153,0.14);border:1.5px solid rgba(52,211,153,0.45);color:#6EE7B7;">Giọng Đọc AI Bản Ngữ</span>
    </div>
  </div>
</body></html>`;

const CDP_PORT = 9245;
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hanzi-brand-'));
const browser = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userDataDir}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise(r => setTimeout(r, ms));

let ws;
try {
    let wsUrl = null;
    for (let i = 0; i < 30 && !wsUrl; i++) {
        try { wsUrl = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch {}
        await wait(150);
    }
    ws = new WebSocket(wsUrl);
    let seq = 0;
    const pend = new Map();
    await new Promise(r => { ws.onopen = r; });
    ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
    const send = (method, params = {}) => new Promise(r => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
    const render = async (html, w, h, outName) => {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}` });
        await wait(250);
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(BRAND_DIR, outName), Buffer.from(data, 'base64'));
        console.log('Generated:', outName, `${w}x${h}`);
    };
    const wrapSvg = (s, w, h) => `<!doctype html><html><body style="margin:0;overflow:hidden;background:#16071B;">${s.replace('width="512" height="512"', `width="${w}" height="${h}" style="display:block;"`)}</body></html>`;
    await send('Page.enable');
    await render(wrapSvg(svgSrc, 192, 192), 192, 192, 'icon-192.png');
    await render(wrapSvg(svgSrc, 512, 512), 512, 512, 'icon-512.png');
    await render(wrapSvg(svgFlatBg, 180, 180), 180, 180, 'apple-touch-icon.png');
    await render(ogHtml, 1200, 630, 'og-preview.png');
} finally {
    try { ws?.close(); } catch {}
    try { browser.kill(); } catch {}
    await wait(300);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
