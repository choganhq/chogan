'use strict';
// Pearl Reef in real headless Chrome with real touches (CDP Input.dispatchTouchEvent), for the
// test groups about tapping, dragging and pinching its board (#2131): a click made by script
// skips everything that could swallow a finger's tap. Each Chrome, server and profile here is
// its own, and only those are stopped.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { spawn, spawnSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const seed = (o) => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.pearlreef.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', ${JSON.stringify(JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }))});
${Object.keys(o).map((k) => `localStorage.setItem('chogan.pearlreef.${k}', ${JSON.stringify(JSON.stringify(o[k]))});`).join('\n')}
location.replace('/games/pearlreef/index.html');
</script>`;

// fn(page) with page.open(saved) to load the game on saved keys, page.ev(js) to read it, and
// page.tap / drag / pinch in page coordinates
module.exports = async function reefPage(T, fn) {
  const { ok, ROOT } = T;
  const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
  ok(!!chrome, 'Chrome is available to play the page');
  if (!chrome) return;
  const www = path.join(ROOT, 'www'), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'reef-page-'));
  let html = '';
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(html); return; }
    const f = path.join(www, u.endsWith('/') ? u + 'index.html' : u);
    if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
    res.end(fs.readFileSync(f));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
    '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  let ws = null;
  try {
    const portFile = path.join(prof, 'DevToolsActivePort');
    for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
    const list = await (await fetch('http://127.0.0.1:' + fs.readFileSync(portFile, 'utf8').split('\n')[0] + '/json/list')).json();
    ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    const pending = {}; let id = 0;
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) { pending[d.id](d); delete pending[d.id]; } };
    const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text);
      return r.result && r.result.result ? r.result.result.value : undefined;
    };
    const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    const until = async (js, tries) => { for (let i = 0; i < (tries || 100); i++) { if (await ev(js)) return true; await sleep(50); } return false; };
    const load = async (url) => {
      await send('Page.navigate', { url });
      await sleep(200);
      const up = await until("location.pathname.indexOf('/games/pearlreef/') === 0 && document.readyState === 'complete' && !!document.querySelector('.pr-svg path')", 300);
      ok(up, 'the game page loaded');
      await sleep(150);
    };
    await fn({
      ev, sleep, until,
      open: async (saved) => { html = seed(saved); await load('http://127.0.0.1:' + srv.address().port + '/_seed.html'); },
      reload: () => load('http://127.0.0.1:' + srv.address().port + '/games/pearlreef/index.html'),
      tap: async (x, y) => { await touch('touchStart', [[x, y]]); await sleep(30); await touch('touchEnd', []); await sleep(60); },
      drag: async (a, b) => {
        await touch('touchStart', [a]);
        for (let i = 1; i <= 8; i++) { await touch('touchMove', [[a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]]); await sleep(16); }
        await touch('touchEnd', []); await sleep(60);
      },
      pinch: async (m, d0, d1) => {
        const at = (d) => [[m[0] - d / 2, m[1]], [m[0] + d / 2, m[1]]];
        await touch('touchStart', at(d0));
        for (let i = 1; i <= 8; i++) { await touch('touchMove', at(d0 + (d1 - d0) * i / 8)); await sleep(16); }
        await touch('touchEnd', []); await sleep(60);
      },
      // the middle of the first visible element this JS expression names
      tapOn: async function (js) {
        const r = await ev(`(function () { var e = ${js}; if (!e) return null; var r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
        ok(!!r, 'there is something to tap at ' + js);
        if (r) await this.tap(r[0], r[1]);
      }
    });
  } catch (e) {
    ok(false, 'the page could be driven: ' + ((e && e.message) || e));
  } finally {
    if (ws) ws.close();
    child.kill();
    srv.close();
    await sleep(300);
    fs.rmSync(prof, { recursive: true, force: true });
  }
};
