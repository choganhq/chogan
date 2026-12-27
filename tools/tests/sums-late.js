'use strict';
// #1688: with instant feedback turned off a wrong removal is kept silently and taken back by tapping
// the cell again; the mistakes are counted and put right only once every number is decided. With it
// on (the default) a wrong tap is still shown and counted on the spot. The game runs in real
// headless Chrome on a puzzle the real engine made, seeded as a saved game, and is driven by taps.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const serve = (root, seedOf) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seedOf()); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });

  // Opens the game on the seeded save, runs the script in the page and returns what it returned
  async function drive(chrome, port, script) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sums-late-'));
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
      await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html' });
      for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/sums/') === 0 && document.readyState === 'complete' && document.querySelectorAll('.su-cell').length === 25")); i++) await sleep(100);
      await sleep(400);
      return { value: await ev(script) };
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
    async testSumsLateJudgment() {
      head('Sums: instant feedback can be turned off (#1688)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play Sums');
      if (!chrome) return;
      // a real 5x5 puzzle from the game's own engine
      const html = fs.readFileSync(path.join(ROOT, 'www/games/sums/index.html'), 'utf8');
      const m = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//);
      const sb = { module: { exports: {} } };
      require('vm').runInNewContext(m[1], sb);
      let x = 12345; const rnd = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
      const P = sb.SumsEngineFactory().generate(5, rnd);
      ok(P && P.d.length === 25 && P.keep.length === 25, 'the engine made a 5x5 puzzle');
      const keepI = P.keep.indexOf(1);
      ok(keepI >= 0 && P.keep.indexOf(0) >= 0, 'it has numbers to keep and numbers to erase');
      const save = { n: 5, d: P.d, rows: P.rows, cols: P.cols, keep: P.keep, st: new Array(25).fill(0), mistakes: 0, hints: 0, daily: null, miss: [], hinted: [], elapsed: 0 };
      const mkSeed = (prefs) => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.sums.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
localStorage.setItem('chogan.sums.prefs', JSON.stringify(${JSON.stringify(prefs)}));
localStorage.setItem('chogan.sums.session', JSON.stringify(${JSON.stringify(save)}));
location.replace('/games/sums/index.html');
</script>`;
      const HELPERS = `var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
        var cells = function () { return document.querySelectorAll('.su-cell'); };
        var state = function (i) { var c = cells()[i].className; return /gone/.test(c) ? 2 : /kept/.test(c) ? 1 : 0; };
        var status = function () { return document.querySelector('.su-status').textContent; };
        var toasts = function () { return document.querySelectorAll('.ch-toast').length; };
        var erase = function (i) { cells()[i].click(); };
        var keep = function (i) { cells()[i].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); };`;
      const SCRIPT_LATE = `(async function () {
        ${HELPERS}
        var out = {}, KEEP = ${JSON.stringify(P.keep)}, K = ${keepI};
        erase(K); await wait(150);                       // a wrong removal: a number that must stay
        out.afterWrong = { st: state(K), status: status(), toasts: toasts() };
        erase(K); await wait(150);                       // the same tool again takes it back
        out.afterUndo = { st: state(K), status: status() };
        erase(K); await wait(150);                       // wrong again, and left in place
        for (var i = 0; i < 25; i++) { if (i === K) continue; if (KEEP[i]) keep(i); else erase(i); await wait(20); }
        await wait(400);                                 // past the 160ms colour transition
        var t = document.querySelector('.ch-toasts');
        var mc = document.querySelector('.su-cell--miss'), ns = mc ? getComputedStyle(mc) : null, ps = mc ? getComputedStyle(mc, '::after') : null, bs = mc ? getComputedStyle(mc, '::before') : null;
        var ok0 = document.querySelector('.su-cell--kept:not(.su-cell--miss)');
        out.afterFull = { status: status(), miss: document.querySelectorAll('.su-cell--miss').length, toasts: toasts(), text: t ? t.textContent : '',
          // #1707: a corrected cell keeps the ring and digit colours of any kept cell and carries a red dot
          ringSame: !!(ps && ok0) && ps.borderTopColor === getComputedStyle(ok0, '::after').borderTopColor,
          digitSame: !!(ns && ok0) && ns.color === getComputedStyle(ok0).color,
          dot: !!bs && bs.content !== 'none' && bs.backgroundColor !== 'rgba(0, 0, 0, 0)' && bs.backgroundColor !== getComputedStyle(ok0, '::before').backgroundColor };
        return out;
      })()`;
      const SCRIPT_LIVE = `(async function () {
        ${HELPERS}
        erase(${keepI}); await wait(150);
        var c = cells()[${keepI}].className;
        return { status: status(), gone: /gone/.test(c), kept: /kept/.test(c), miss: /miss/.test(c), toasts: toasts() };
      })()`;
      // ring-finished-lines on, instant feedback off: erasing every extra number must not make the game ring the rest
      const SCRIPT_RING = `(async function () {
        ${HELPERS}
        var KEEP = ${JSON.stringify(P.keep)};
        for (var i = 0; i < 25; i++) { if (!KEEP[i]) { erase(i); await wait(20); } }
        await wait(150);
        var ringed = 0; for (var j = 0; j < 25; j++) if (state(j) === 1) ringed++;
        return { ringed: ringed };
      })()`;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sums-late-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      let seed = '';
      const srv = await serve(root, () => seed);
      try {
        seed = mkSeed({ n: 5, late: true });
        const late = await drive(chrome, srv.address().port, SCRIPT_LATE);
        ok(!late.error && late.value, 'Sums played with instant feedback off' + (late.error ? ': ' + late.error : ''));
        if (late.value) {
          const v = late.value;
          ok(v.afterWrong.st === 2 && /: 0$/.test(v.afterWrong.status) && v.afterWrong.toasts === 0, 'off: a wrong removal is accepted silently, no mistake, no toast (' + JSON.stringify(v.afterWrong) + ')');
          ok(v.afterUndo.st === 0 && /: 0$/.test(v.afterUndo.status), 'off: tapping it again takes it back (' + JSON.stringify(v.afterUndo) + ')');
          ok(/: 1$/.test(v.afterFull.status) && v.afterFull.miss === 1, 'off: once every number is decided the wrong one is counted and marked (' + JSON.stringify(v.afterFull) + ')');
          ok(v.afterFull.ringSame && v.afterFull.digitSame, 'a corrected cell keeps the normal ring and digit colours, not red (#1707)');
          ok(v.afterFull.dot, 'a corrected cell carries a coloured corner dot that other kept cells lack (#1707)');
          ok(/1/.test(v.afterFull.text) && v.afterFull.toasts >= 1, 'off: the judgment says how many were wrong (' + v.afterFull.text + ')');
        }
        seed = mkSeed({ n: 5, late: true, autoRing: true });
        const ring = await drive(chrome, srv.address().port, SCRIPT_RING);
        ok(!ring.error && ring.value, 'Sums played with instant feedback off and auto-ring on' + (ring.error ? ': ' + ring.error : ''));
        if (ring.value) ok(ring.value.ringed === 0, 'off: auto-ring does not ring the finished lines, it would say the erasures were right (' + ring.value.ringed + ' ringed)');
        seed = mkSeed({ n: 5 });
        const live = await drive(chrome, srv.address().port, SCRIPT_LIVE);
        ok(!live.error && live.value, 'Sums played with the default settings' + (live.error ? ': ' + live.error : ''));
        if (live.value) {
          const v = live.value;
          ok(!v.gone && v.kept && v.miss && /: 1$/.test(v.status) && v.toasts >= 1, 'default: a wrong tap is still shown, counted and put right on the spot (' + JSON.stringify(v) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
