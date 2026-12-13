// INSIDE YOU renderer: serves the scene, drives headless Chrome, muxes with ffmpeg.
// usage:
//   node render.mjs                    full 90 s 1920x1080
//   node render.mjs --preview          half-res, fast
//   node render.mjs --still 240        one PNG at frame 240
//   node render.mjs --from 0 --to 120  frame range (for shards)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(import.meta.dirname);
const args = process.argv.slice(2);
const val = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const preview = args.includes('--preview');
const still = val('--still');
const from = val('--from') ? Number(val('--from')) : null;
const to = val('--to') ? Number(val('--to')) : null;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' };

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(cache)) {
    for (const d of fs.readdirSync(cache).filter(d => d.startsWith('chromium-')).sort().reverse()) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const c = path.join(cache, d, rel);
        if (fs.existsSync(c)) return c;
      }
    }
  }
  throw new Error('No Chromium. Run: npx playwright install chromium, or set $CHROME_PATH');
}

function findFfmpeg() {
  if (process.env.FFMPEG && fs.existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  for (const p of (process.env.PATH || '').split(path.delimiter)) {
    const c = path.join(p, 'ffmpeg');
    if (fs.existsSync(c)) {
      const r = spawnSync(c, ['-hide_banner', '-encoders'], { encoding: 'utf8', maxBuffer: 32 << 20 });
      if (r.stdout && /libx264/.test(r.stdout)) return c;
    }
  }
  throw new Error('No ffmpeg with libx264 on PATH');
}

const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist',
    ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ').filter(Boolean) : [])],
});

const page = await browser.newPage();
page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /REEL|error/i.test(t)) console.log('[browser]', t); });
page.on('pageerror', e => console.log('[pageerror]', e.message));

const W = preview ? 540 : 1080, H = preview ? 960 : 1920;
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/index.html`);
await page.waitForFunction('window.REEL && window.REEL.ready === true', { timeout: 120000 });
if (preview) await page.evaluate((w, h) => {
  document.querySelector('canvas').style.width = w + 'px';
  document.querySelector('canvas').style.height = h + 'px';
  document.body.style.width = w + 'px'; document.body.style.height = h + 'px';
}, W, H);

const info = await page.evaluate(() => ({ total: window.REEL.totalFrames, fps: window.REEL.fps }));
console.log(`REEL: ${info.total} frames @ ${info.fps} fps, ${W}x${H}`);

const outDir = path.join(ROOT, 'out');
fs.mkdirSync(outDir, { recursive: true });

if (still !== null) {
  const list = String(still).split(',').map(Number);
  for (const i of list) {
    await page.evaluate(idx => window.REEL.renderFrame(idx), i);
    const dest = path.join(outDir, `frame-${String(i).padStart(5, '0')}.png`);
    await page.screenshot({ path: dest, type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
    console.log('saved', dest);
  }
  await browser.close(); server.close();
  process.exit(0);
}

const first = from ?? 0, last = to ?? info.total;
const framesDir = path.join(ROOT, 'frames');
fs.mkdirSync(framesDir, { recursive: true });

const t0 = Date.now();
for (let i = first; i < last; i++) {
  const file = path.join(framesDir, `f${String(i).padStart(5, '0')}.png`);
  if (fs.existsSync(file)) continue; // resume
  await page.evaluate(idx => window.REEL.renderFrame(idx), i);
  await page.screenshot({ path: file, type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
  if ((i - first) % 24 === 0) {
    const el = (Date.now() - t0) / 1000;
    console.log(`frame ${i}/${last} (${el.toFixed(0)}s, ${(el / (i - first + 1)).toFixed(2)} s/frame)`);
  }
}
await browser.close();
server.close();
const dir = path.dirname(new URL(import.meta.url).pathname);
console.log(`rendered ${last - first} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

// shard mode: no mux, the workflow merges frames
if (from !== null || to !== null) process.exit(0);

const ffmpeg = findFfmpeg();
const dest = path.join(outDir, `inside-you${preview ? '-preview' : ''}.mp4`);
const res = spawnSync(ffmpeg, [
  '-y', '-loglevel', 'error',
  '-framerate', String(info.fps), '-i', path.join(framesDir, 'f%05d.png'),
  '-i', path.join(ROOT, 'audio.wav'),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', preview ? '20' : '16',
  '-preset', preview ? 'veryfast' : 'medium',
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', dest,
], { encoding: 'utf8', maxBuffer: 64 << 20 });
if (res.error) throw res.error;
if (res.status !== 0) { console.log(res.stderr?.slice(-2000)); throw new Error('ffmpeg failed'); }

console.log('wrote', dest);
