'use strict';
// #1960: Fill run and Snapshots are buttons in Sudoku's tool row, not rows behind the gear, and a
// digit held for fill run is highlighted on the board at once. Played in headless Chrome.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const seed = (lang) => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.sudoku.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: '${lang}', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/sudoku/index.html');
</script>`;
  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seed(new URL(req.url, 'http://x').searchParams.get('lang') || 'en')); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const PLAY = `(async function () {
    var out = {}, tick = function () { return new Promise(function (r) { setTimeout(r, 30); }); };
    var all = function (q) { return [].slice.call(document.querySelectorAll(q)); };
    var cells = function () { return all('.sd-cell'); };
    var pads = function () { return all('.sd-num'); };
    var tool = function (name) { return all('.sd-tool').filter(function (b) { return b.textContent.indexOf(name) === 0; })[0]; };
    var close = async function () { var s = all('.ch-scrim'); var b = s[s.length - 1].querySelectorAll('.ch-modal__actions button'); b[b.length - 1].click(); await tick(); await tick(); await tick(); };
    var fill = tool('Fill run'), snaps = tool('Snapshots');
    out.buttons = !!fill && !!snaps && fill.tagName === 'BUTTON' && snaps.tagName === 'BUTTON';
    out.offAtStart = fill ? fill.getAttribute('aria-pressed') : null;
    document.querySelector('.sd-gear').click(); await tick();
    var gear = document.querySelector('.ch-scrim').textContent;
    out.gearClean = gear.indexOf('Fill run') < 0 && gear.indexOf('Snapshots') < 0 && gear.indexOf('keep it selected') < 0;
    await close();
    document.querySelector('[aria-label=Help]').click(); await tick();
    out.helpExplains = document.querySelector('.ch-scrim').textContent.indexOf('keep it selected') >= 0;
    await close();
    if (!fill) return out;
    fill.focus(); fill.click(); await tick();
    out.pressed = fill.getAttribute('aria-pressed');
    out.saved = JSON.parse(localStorage.getItem('chogan.sudoku.session')).prefs.fillRun === true;

    // the cells holding a digit, and which of them are lit
    var holding = function (d) { return cells().filter(function (c) { return c.textContent.trim() === d && !c.querySelector('.sd-notes'); }); };
    var lit = function () { return cells().filter(function (c) { return c.classList.contains('sd-cell--same'); }); };
    var given = {};
    cells().forEach(function (c) { if (c.classList.contains('sd-cell--given')) given[c.textContent.trim()] = 1; });
    var two = Object.keys(given).filter(function (d) { return holding(d).length < 9; }).slice(0, 2);
    var same = function (a, b) { return a.length === b.length && a.every(function (c, i) { return c === b[i]; }); };
    // no cell chosen yet: the pad tap alone must light the digit
    pads()[two[0] - 1].click(); await tick();
    out.count = holding(two[0]).length;
    out.litAtOnce = out.count > 0 && same(lit(), holding(two[0]));
    // another digit moves the highlight
    pads()[two[1] - 1].click(); await tick();
    out.litMoves = holding(two[1]).length > 0 && same(lit(), holding(two[1]));
    // tapping it again drops the run and the highlight
    pads()[two[1] - 1].click(); await tick();
    out.litGone = lit().length === 0;
    // the button switching off drops a held digit and its highlight
    pads()[two[0] - 1].click(); await tick();
    fill.click(); await tick();
    out.offDrops = fill.getAttribute('aria-pressed') === 'false' && lit().length === 0 && !document.querySelector('.sd-num[aria-pressed]');
    return out;
  })()`;

  // every tool button's label stays inside it, and no two buttons overlap
  const FIT = `(function () {
    var bs = [].slice.call(document.querySelectorAll('.sd-tool')), bad = [];
    var r = bs.map(function (b) { return b.getBoundingClientRect(); });
    bs.forEach(function (b, i) {
      var parts = [].slice.call(b.querySelectorAll('span, svg'));
      if (b.scrollWidth > b.clientWidth + 1 || parts.some(function (p) { var q = p.getBoundingClientRect(); return q.left < r[i].left - 0.5 || q.right > r[i].right + 0.5 || q.top < r[i].top - 0.5 || q.bottom > r[i].bottom + 0.5; })) bad.push('clipped ' + b.textContent);
      if (r[i].left < 0 || r[i].right > innerWidth) bad.push('off screen ' + b.textContent);
      for (var j = i + 1; j < bs.length; j++) if (r[i].left < r[j].right - 0.5 && r[j].left < r[i].right - 0.5 && r[i].top < r[j].bottom - 0.5 && r[j].top < r[i].bottom - 0.5) bad.push('overlap ' + b.textContent + ' / ' + bs[j].textContent);
    });
    var last = document.querySelectorAll('.sd-num')[8].getBoundingClientRect();
    return { n: bs.length, bad: bad, padIn: last.bottom <= innerHeight + 0.5 };
  })()`;

  async function run(chrome, port, lang, width, script, height) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-1960-'));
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
        if (r.result && r.result.exceptionDetails) return { __error: JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails.text) };
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Emulation.setDeviceMetricsOverride', { width, height: height || 800, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html?lang=' + lang });
      for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/sudoku/') === 0 && document.readyState === 'complete' && document.querySelectorAll('.sd-cell').length === 81")); i++) await sleep(100);
      await sleep(300);
      return { out: await ev(script) };
    } catch (e) {
      return { error: String((e && e.message) || e) };
    } finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
    }
  }

  async function withServer(fn) {
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available to play the page');
    if (!chrome) return;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-1960-root-'));
    for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
    const srv = await serve(root);
    try {
      await fn((lang, width, script, height) => run(chrome, srv.address().port, lang, width, script, height));
    } finally {
      srv.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  }

  return {
    async testSudoku1960Play() {
      head('Sudoku: Fill run and Snapshots in the tool row, highlight at once (#1960)');
      await withServer(async (play) => {
        const r = await play('en', 390, PLAY);
        const o = r.out;
        ok(!r.error && !!o && !o.__error, 'the driver finished' + (r.error || (o && o.__error) ? ': ' + (r.error || o.__error) : ''));
        if (!o || o.__error) return;
        ok(o.buttons === true, 'Fill run and Snapshots are buttons in the tool row');
        ok(o.offAtStart === 'false' && o.pressed === 'true', 'Fill run shows its pressed state');
        ok(o.saved === true, 'switching it on is kept in the saved game');
        ok(o.gearClean === true, 'the gear no longer holds Fill run, its hint or Snapshots');
        ok(o.helpExplains === true, 'Help explains Fill run');
        ok(o.litAtOnce === true, 'a held digit lights its cells before it is written anywhere (' + o.count + ')');
        ok(o.litMoves === true, 'holding another digit moves the highlight');
        ok(o.litGone === true, 'tapping the held digit again removes the highlight');
        ok(o.offDrops === true, 'switching the button off drops the held digit and its highlight');
      });
    },
    async testSudoku1960Fit() {
      head('Sudoku: seven tool buttons fit at 360px (#1960)');
      await withServer(async (play) => {
        for (const lang of ['de', 'el', 'fr', 'ru']) {
          const r = await play(lang, 360, FIT);
          const o = r.out || {};
          ok(o.n === 7 && Array.isArray(o.bad) && !o.bad.length, lang + ': seven buttons, none clipped or overlapping (' + (r.error || JSON.stringify(o)) + ')');
          // a phone held sideways: the second row must not push the number pad off the screen
          const l = await play(lang, 640, FIT, 360);
          const w = l.out || {};
          ok(w.n === 7 && Array.isArray(w.bad) && !w.bad.length && w.padIn === true, lang + ' 640x360: buttons fit and 9 stays on screen (' + (l.error || JSON.stringify(w)) + ')');
        }
      });
    }
  };
};
