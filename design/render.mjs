// render.sh から呼ぶ。標準入力の「id 幅 高さ」の行ごとに cards.html を2倍の透過 PNG にする。
// Chrome の起動オプション --screenshot は Chrome 158 で書き出さずに止まったので（2026-12-07）、
// DevTools プロトコルで撮る。追加のライブラリは使わない（Node 22 以上の WebSocket）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DIR, '..', 'assets');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const cards = fs.readFileSync(0, 'utf8').trim().split('\n').map((l) => l.split(/\s+/));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cards-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const timer = setTimeout(() => { console.error('Chrome の応答が無いので止める'); chrome.kill('SIGKILL'); process.exit(1); }, 180000);

const endpoint = await new Promise((resolve, reject) => {
  let log = '';
  chrome.stderr.on('data', (d) => {
    log += d;
    const m = log.match(/DevTools listening on (ws:\S+)/);
    if (m) resolve(m[1]);
  });
  chrome.on('exit', (code) => reject(new Error(`Chrome が終了した（${code}）`)));
});

const ws = new WebSocket(endpoint);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0;
const waiting = new Map();
const events = [];
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id) {
    const { resolve, reject } = waiting.get(msg.id);
    waiting.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else {
    for (const e of events.splice(0)) e.method === msg.method ? e.resolve() : events.push(e);
  }
};
const send = (method, params, sessionId) => new Promise((resolve, reject) => {
  waiting.set(++seq, { resolve, reject });
  ws.send(JSON.stringify({ id: seq, method, params, sessionId }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }, sessionId);

for (const [id, w, h] of cards) {
  await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 2, mobile: false }, sessionId);
  const loaded = new Promise((resolve) => events.push({ method: 'Page.loadEventFired', resolve }));
  await send('Page.navigate', { url: `${pathToFileURL(path.join(DIR, 'cards.html'))}?c=${id}` }, sessionId);
  await loaded;
  // フォント（Google Fonts）と画像が出そろうのを待つ
  await send('Runtime.evaluate', {
    expression: 'document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {})))).then(() => new Promise((r) => setTimeout(r, 800)))',
    awaitPromise: true,
  }, sessionId);
  const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  fs.writeFileSync(path.join(OUT, `${id}.png`), Buffer.from(data, 'base64'));
  console.log(`../assets/${id}.png`);
}

clearTimeout(timer);
chrome.removeAllListeners('exit');
await send('Browser.close', {});
// Chrome の子プロセスが出力の管を握ったままだと終わらないので、ここで終える
chrome.kill('SIGKILL');
process.exit(0);
