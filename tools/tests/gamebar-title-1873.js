'use strict';
// #1873: at 390px the shared game bar left the title 0-16px (4 games showed nothing, 47 more "L..")
// because back, two scores and four 44px buttons filled the row. Loaded in real headless Chrome at
// the phone width, the title's box is read back: it must keep room for several letters.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  // the games that were clipped hardest in the measurement of #1873, plus one that was fine
  const GAMES = ['sudoku', 'minesweeper', 'nonogram', 'peg', 'dots', 'morris', 'backgammon', 'tower-defence', 'breakout', 'mahjong', 'bubbles', 'chess'];
  const MIN_TITLE = 48; // about five letters at the bar's title size
  const seed = () => `<!doctype html><meta charset="utf-8"><body><script>
var q = new URLSearchParams(location.search);
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.' + q.get('g') + '.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: q.get('lang'), theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/' + q.get('g') + '/index.html');
</script>`;
  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seed()); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const MEASURE = `(function () {
    var t = document.querySelector('.ch-gamebar__title'), fsb = document.querySelector('.ch-gamebar [data-fs]');
    if (!t) return null;
    var r = t.getBoundingClientRect();
    return { w: r.width, sw: t.scrollWidth, fsShown: !!fsb && getComputedStyle(fsb).display !== 'none' };
  })()`;

  async function run(chrome, port) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebar-title-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let ws = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) return { error: 'Chrome did not open its debugging port' };
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {}; let id = 0;
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d); };
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: false });
      const out = [];
      for (const lang of ['en', 'fa']) for (const g of GAMES) {
        await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html?lang=' + lang + '&g=' + g });
        for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/" + g + "/') === 0 && document.readyState === 'complete' && !!document.querySelector('.ch-gamebar__title')")); i++) await sleep(100);
        await ev('document.fonts.ready.then(function () { return 1; })');
        await sleep(200);
        out.push(Object.assign({ lang, g }, (await ev(MEASURE)) || { missing: true }));
      }
      return { out };
    } catch (e) {
      return { error: String((e && e.message) || e) };
    } finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
    }
  }

  return {
    async testGamebarTitle1873() {
      head('Game bar: the title keeps room at 390px (#1873)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to lay the bar out');
      if (!chrome) return;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebar-title-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        const r = await run(chrome, srv.address().port);
        ok(!r.error, 'the games opened in Chrome' + (r.error ? ': ' + r.error : ''));
        if (r.error) return;
        ok(r.out.length === GAMES.length * 2, 'every game was measured in both languages (' + r.out.length + ' of ' + GAMES.length * 2 + ')');
        for (const m of r.out) {
          const at = m.g + ' ' + m.lang;
          ok(!m.missing, at + ': the bar has a title');
          if (m.missing) continue;
          ok(m.w >= MIN_TITLE || m.sw <= m.w + 1, at + ': the title keeps room (' + Math.round(m.w) + 'px of ' + m.sw + 'px, floor ' + MIN_TITLE + ')');
          ok(!m.fsShown, at + ': the fullscreen button steps aside on a phone');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
