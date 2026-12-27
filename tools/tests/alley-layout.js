'use strict';
// #1631: on a 360x640 phone a 5x5 Alley level put the clues about 760px down a page twice the
// screen's height, so reading a clue meant scrolling away from the board and back. The game is
// loaded in real headless Chrome at phone sizes, upright and on its side, in Persian and English,
// and the boxes are read back: the page itself must not scroll, the board, the palette and
// several clues must be on screen together, and the cells must stay large enough to tap.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');

  // Seeds the language, a finished run up to the level asked and the tutorial as seen, then opens the game
  const SEED = `<!doctype html><meta charset="utf-8"><body><script>
var q = new URLSearchParams(location.search), lv = +q.get('lv'), stars = [];
for (var i = 0; i < 50; i++) stars.push(i < lv ? 3 : 0);
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.alley.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: q.get('lang'), theme: 'light', sfx: false, music: false, haptics: false }));
localStorage.setItem('chogan.alley.prog', JSON.stringify({ stars: stars, level: lv }));
location.replace('/games/alley/index.html');
</script>`;

  const MEASURE = `(function () {
    var main = document.querySelector('.ch-gamemain'), list = document.querySelector('.al-clues');
    if (!main || !list) return null;
    var mr = main.getBoundingClientRect(), lr = list.getBoundingClientRect();
    function inside(sel) {
      var els = document.querySelectorAll(sel);
      if (!els.length) return false;
      return [].every.call(els, function (e) { var r = e.getBoundingClientRect(); return r.top >= mr.top - 1 && r.bottom <= mr.bottom + 1 && r.left >= -1 && r.right <= innerWidth + 1; });
    }
    var cells = [].map.call(document.querySelectorAll('.al-cell'), function (c) { var r = c.getBoundingClientRect(); return [r.width, r.height]; });
    var shown = [].filter.call(list.children, function (li) { var r = li.getBoundingClientRect(); return r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1 && r.bottom <= mr.bottom + 1; }).length;
    return {
      pageScrolls: main.scrollHeight > main.clientHeight + 1,
      board: inside('.al-cell'), pal: inside('.al-sym'), tools: inside('.al-tool, .al-mode button'),
      clues: list.children.length, shown: shown,
      listScrolls: list.scrollHeight <= list.clientHeight + 1 || /auto|scroll/.test(getComputedStyle(list).overflowY),
      cellW: Math.min.apply(null, cells.map(function (c) { return c[0]; })), cellH: Math.min.apply(null, cells.map(function (c) { return c[1]; }))
    };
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
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'alley-layout-'));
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
        await send('Emulation.setDeviceMetricsOverride', { width: c.w, height: c.h, deviceScaleFactor: 1, mobile: true });
        await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html?lang=' + c.lang + '&lv=' + c.lv });
        for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/alley/') === 0 && document.readyState === 'complete' && !!document.querySelector('.al-cell')")); i++) await sleep(100);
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
    async testAlleyLayout() {
      head('Alley: board, palette and clues share one phone screen (#1631)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to lay Alley out');
      if (!chrome) return;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'alley-layout-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        // lv is the zero-based level opened: 40 is a 5x5 level, 0 a 3x3 one
        const cases = [
          { lang: 'fa', w: 360, h: 640, lv: 40 }, { lang: 'en', w: 360, h: 640, lv: 40 }, { lang: 'en', w: 360, h: 640, lv: 0 },
          { lang: 'fa', w: 390, h: 844, lv: 40 }, { lang: 'en', w: 640, h: 360, lv: 40 }, { lang: 'fa', w: 844, h: 390, lv: 40 }
        ];
        const r = await measureAll(chrome, srv.address().port, cases);
        if (process.env.ALLEYDBG) console.log(JSON.stringify(r));
        ok(!r.error, 'Alley opened in Chrome at every size' + (r.error ? ': ' + r.error : ''));
        if (r.error) return;
        ok(r.out.length === cases.length, 'every size was measured (' + r.out.length + ' of ' + cases.length + ')');
        for (const m of r.out) {
          const at = m.c.lang + ' ' + m.c.w + 'x' + m.c.h + ' level ' + (m.c.lv + 1);
          ok(!m.missing, at + ': the board and the clue list are on the page');
          if (m.missing) continue;
          ok(m.pageScrolls === false, at + ': the page itself does not scroll; the clues scroll in their own box');
          ok(m.board && m.pal && m.tools, at + ': every cell, palette symbol and tool is on screen (cells ' + m.board + ', palette ' + m.pal + ', tools ' + m.tools + ')');
          ok(m.listScrolls, at + ': clues that do not fit scroll inside their list');
          ok(m.shown >= Math.min(3, m.clues), at + ': several clues are readable beside the board (' + m.shown + ' of ' + m.clues + ' fully shown)');
          ok(m.cellW >= 44 && m.cellH >= 40, at + ': cells stay large enough to tap (' + Math.round(m.cellW) + 'x' + Math.round(m.cellH) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
