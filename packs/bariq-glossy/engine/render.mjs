import puppeteer from 'puppeteer-core';
import { execSync } from 'child_process';
try { execSync('pkill -x chrome'); } catch (e) {}
await new Promise(r => setTimeout(r, 800));
import fs from 'fs';

const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const FPS = Number(args.fps || 30);
const from = Number(args.from || 0);
const to = Number(args.to || -1);
const outDir = args.out || 'frames';
const only = args.only ? args.only.split(',').map(Number) : null;

fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb',
         '--font-render-hinting=none', '--disable-lcd-text', '--allow-file-access-from-files'],
});
const page = await browser.newPage();
page.on('console', m => { if (m.type() === 'error') console.error('PAGE ERROR:', m.text()); });
page.on('pageerror', e => console.error('PAGE EXCEPTION:', e.message));
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:8791/bariq/page.html', { waitUntil: 'networkidle0', timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction('window.__ready === true', { timeout: 30000 });
await page.waitForFunction('window.__fitted === true', { timeout: 30000 });
const dur = await page.evaluate(() => window.__duration);
const total = Math.round(FPS * dur);
const last = to < 0 ? total : Math.min(to, total);

let frames = only ? only : Array.from({ length: last - from }, (_, i) => from + i);
if (args.resume) { const have = new Set(fs.readdirSync(outDir).map(f => parseInt(f.slice(2), 10))); frames = frames.filter(f => !have.has(f)); }
const t0 = Date.now();
for (const i of frames) {
  const t = i / FPS;
  await page.evaluate((tt) => window.__seek(tt), t);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: `${outDir}/f_${String(i).padStart(5, '0')}.png`, clip: { x: 0, y: 0, width: 1080, height: 1920 } });
  if (frames.indexOf(i) % 60 === 0) console.log('frame', i, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
console.log('done', frames.length, 'frames in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
await browser.close();
