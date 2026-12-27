'use strict';
// #1697 (same cause as #1685, #1687): in a window that is wide but not wide enough for the side column (about 1.04:1,
// a tall desktop window) the Word Search board was as wide as the whole slot and ran past the bottom of
// the screen, over the status line and the tools. It is loaded in real headless Chrome at several
// window shapes and the boxes are read back: the board must lie inside the game area and above the
// status line, and be square.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');

  const SEED = `<!doctype html><meta charset="utf-8"><body><script>
var q = new URLSearchParams(location.search);
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.wordsearch.tutSeen', 'true');
localStorage.setItem('chogan.wordsearch.prefs', JSON.stringify({ n: 10, mode: 'line', words: '' }));
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: q.get('lang'), theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/wordsearch/index.html');
</script>`;

  const MEASURE = `(function () {
    var main = document.querySelector('.ch-gamemain'), b = document.querySelector('.wd-stage'), st = document.querySelector('.wd-status');
    if (!main || !b || !st) return null;
    var mr = main.getBoundingClientRect(), r = b.getBoundingClientRect(), s = st.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, mt: mr.top, mb: mr.bottom, sTop: s.top, sBottom: s.bottom, beside: s.left >= r.right - 1 || s.right <= r.left + 1,
      vw: innerWidth, vh: innerHeight, cells: b.querySelectorAll('.wd-cell').length };
  })()`;

  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(SEED); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function measureAll(chrome, port, cases) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wordsearch-layout-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errText = '', ws = null;
    child.stderr.on('data', (d) => { errText = (errText + d).slice(-400); });
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) return { error: 'Chrome did not open its debugging port (stderr: ' + errText.replace(/\s+/g, ' ') + ')' };
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {};
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d); };
      let id = 0;
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      const out = [];
      for (const c of cases) {
        await send('Emulation.setDeviceMetricsOverride', { width: c.w, height: c.h, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html?lang=' + c.lang + '&lv=' + c.lv });
        for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/wordsearch/') === 0 && document.readyState === 'complete' && !!document.querySelector('.wd-stage .wd-cell')")); i++) await sleep(100);
        await ev('document.fonts.ready.then(function () { return 1; })');
        await sleep(400);
        out.push(Object.assign({ c }, (await ev(MEASURE)) || { missing: true }));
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
    async testWordSearchLayout() {
      head('Word Search: the board always fits the window (#1697)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to lay Word Search out');
      if (!chrome) return;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wordsearch-layout-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        const cases = [
          { lang: 'en', w: 1338, h: 1280 }, { lang: 'fa', w: 1000, h: 900 }, { lang: 'en', w: 900, h: 1000 },
          { lang: 'en', w: 1280, h: 720 }, { lang: 'fa', w: 390, h: 800 }, { lang: 'en', w: 800, h: 390 }
        ];
        const r = await measureAll(chrome, srv.address().port, cases);
        if (process.env.WSDBG) console.log(JSON.stringify(r));
        ok(!r.error, 'Word Search opened in Chrome at every size' + (r.error ? ': ' + r.error : ''));
        if (r.error) return;
        ok(r.out.length === cases.length, 'every size was measured (' + r.out.length + ' of ' + cases.length + ')');
        for (const m of r.out) {
          const at = m.c.lang + ' ' + m.c.w + 'x' + m.c.h;
          ok(!m.missing, at + ': the board and the status line are on the page');
          if (m.missing) continue;
          ok(m.cells === 100, at + ': the 10x10 board has 100 cells (' + m.cells + ')');
          ok(m.l >= -1 && m.r <= m.vw + 1 && m.t >= m.mt - 1 && m.b <= m.mb + 1, at + ': the board lies inside the game area (' + [m.l, m.t, m.r, m.b].map(Math.round) + ' in ' + m.vw + 'x' + Math.round(m.mb) + ')');
          // beside the board (wide window) the status line has its own column and cannot be covered
          ok(m.beside || m.b <= m.sTop + 1, at + ': the board ends above the status line (' + Math.round(m.b) + ' vs ' + Math.round(m.sTop) + ')');
          ok(Math.abs(m.w - m.h) <= 1, at + ': the board is square (' + Math.round(m.w) + 'x' + Math.round(m.h) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
