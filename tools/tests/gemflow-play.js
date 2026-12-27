'use strict';
// Gem Flow (#1853): the engine tests do not prove the page. This plays a short run in the real page in
// headless Chrome with real touch swipes, chosen by the engine from the same saved board, and reads back
// the result screen and the saved progress. Since #1916 Gem Flow is a mode of Gem Rows: the run is
// seeded the way an old Gem Flow install left it and opened through the old address with ?from=shortcut,
// so the same play also proves the schema step and the forwarding page in a real browser.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const html = fs.readFileSync(path.join(ROOT, 'www/games/gemrows/index.html'), 'utf8');
  const E = new Function(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1] + '\nreturn GemFlowEngineFactory;')()();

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

  async function session(chrome, port, run) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'gemflow-play-'));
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
      const pending = {}, errors = [];
      ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (pending[d.id]) { pending[d.id](d); return; }
        if (d.method === 'Runtime.exceptionThrown') errors.push('exception: ' + ((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description) || d.params.exceptionDetails.text));
        else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console.error: ' + d.params.args.map((a) => a.value || a.description).join(' '));
        else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && d.params.entry.source !== 'network') errors.push('log: ' + d.params.entry.text);
      };
      let id = 0;
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Runtime.enable', {});
      await send('Log.enable', {});
      await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: false });
      return { value: await run({ send, ev, errors }) };
    } catch (e) {
      return { error: String((e && e.message) || e) };
    } finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
    }
  }

  const RESULT = `(function () {
    var m = document.querySelector('.ch-modal');
    if (!m) return null;
    var lit = 0; m.querySelectorAll('svg').forEach(function (s) { if (s.getAttribute('fill') === 'currentColor') lit++; });
    var prog = JSON.parse(localStorage.getItem('chogan.gemrows.progress') || 'null');
    var r = m.getBoundingClientRect();
    return { stars: lit, shown: r.width > 0 && r.height > 0, text: m.textContent.replace(/\\s+/g, ' ').slice(0, 120), prog: prog };
  })()`;
  const waitResult = async (c) => { let v = null; for (let i = 0; i < 60 && !(v && v.shown); i++) { await sleep(150); v = await c.ev(RESULT); } return v; };

  // #1916: with a Gem Rows level saved, the old address opened that level and never reached Flow.
  const R = new Function(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1] + '\nreturn GemRowsEngineFactory;')()();
  const findChrome = () => ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
  const STATE = `(function () {
    var m = document.querySelector('.ch-modal'), s = JSON.parse(localStorage.getItem('chogan.gemrows.session') || 'null');
    return { modal: m ? m.textContent : null, flow: document.querySelector('.gr-wrap').classList.contains('gr-wrap--flow'), saved: s && { flow: s.flow || 0, level: s.s && s.s.l } };
  })()`;

  return {
    async testGemFlowLinkOverSavedLevel() {
      head('Gem Flow: the old address reaches Flow when a Gem Rows level is saved (#1916)');
      const chrome = findChrome();
      ok(!!chrome, 'Chrome is available to open the old address');
      if (!chrome) return;
      const L = R.newLevel(1), m = R.moves(L)[0];
      R.swap(L, m[0], m[1]);
      const saved = JSON.stringify({ inProgress: true, at: Date.now(), s: R.snapshot(L) });
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.gemrows.tutSeen', 'true');
localStorage.setItem('chogan.gemrows.session', ${JSON.stringify(saved)});
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/gemflow/index.html?from=shortcut');
</script>`;
      const srv = await serve(path.join(ROOT, 'www'), seedOf);
      try {
        const res = await session(chrome, srv.address().port, async (c) => {
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html' });
          for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/gemrows/') === 0 && document.readyState === 'complete' && document.querySelectorAll('.gr-gem').length > 0")); i++) await sleep(100);
          await sleep(500);
          const before = await c.ev(STATE);
          await c.ev("(function(){var b=document.querySelectorAll('.ch-modal .ch-btn--primary, .ch-modal .ch-btn--danger');if(b.length)b[b.length-1].click();})()");
          await sleep(700);
          return { before, after: await c.ev(STATE), errors: c.errors.slice() };
        });
        const v = res.value;
        ok(!res.error && v, 'the page was opened' + (res.error ? ': ' + res.error : ''));
        if (!v) return;
        ok(v.before && /Gem Flow/.test(v.before.modal || '') && !v.before.flow && v.before.saved && v.before.saved.level === 1, 'it asks before leaving the saved level, which is kept (' + JSON.stringify(v.before) + ')');
        ok(v.after && v.after.flow && v.after.modal === null, 'agreeing opens Flow (' + JSON.stringify(v.after) + ')');
        ok(v.errors.length === 0, 'no page error (' + v.errors.join(' | ') + ')');
      } finally {
        srv.close();
      }
    },
    async testGemFlowPlay() {
      head('Gem Flow: a run can be played to its end in the real page (#1853)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play Gem Flow');
      if (!chrome) return;
      // a run with three moves left, so the test plays its whole ending; the page restores it like any saved run
      const S = E.newRun(31337);
      S.moves = 3;
      const saved = JSON.stringify({ inProgress: true, at: Date.now(), s: E.snapshot(S) });
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.gemflow.tutSeen', 'true');
localStorage.setItem('chogan.gemflow.session', ${JSON.stringify(saved)});
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/gemflow/index.html?from=shortcut');
</script>`;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gemflow-play-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root, seedOf);
      try {
        const res = await session(chrome, srv.address().port, async (c) => {
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html' });
          for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/gemrows/') === 0 && document.readyState === 'complete' && document.querySelectorAll('.gr-gem').length === 49")); i++) await sleep(100);
          await sleep(400);
          const out = { swipes: 0, pips: [], lost: null };
          out.landed = await c.ev("location.pathname + location.search");
          out.moved = await c.ev("(function(){var s=JSON.parse(localStorage.getItem('chogan.gemrows.session')||'null');return {flow:s&&s.flow,schema:localStorage.getItem('chogan.app.schema'),tut:!!document.querySelector('.ch-tut__dots'),square:document.querySelector('.gr-wrap').classList.contains('gr-wrap--flow')};})()");
          const pips = () => c.ev("document.querySelectorAll('.gr-pip').length");
          out.start = await pips();
          const T0 = E.restore(E.snapshot(S));
          out.restored = !!T0;
          const rect = await c.ev("(function(){var r=document.querySelector('.gr-board').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};})()");
          while (T0 && !T0.done && out.swipes < 12) {
            // the move with the best first-wave gain, the way a player looks for one
            let best = null, top = -1;
            for (const m of E.moves(T0)) { const k = E.clone(T0), s0 = k.score; E.swap(k, m[0], m[1]); if (k.score - s0 > top) { top = k.score - s0; best = m; } }
            const cell = (i) => ({ x: rect.x + ((i % E.W) + 0.5) * rect.w / E.W, y: rect.y + (Math.floor(i / E.W) + 0.5) * rect.h / E.H });
            const p = cell(best[0]), q = cell(best[1]);
            await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
            await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }] });
            await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: q.x, y: q.y }] });
            await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            E.swap(T0, best[0], best[1]);
            out.swipes++;
            // Wait for the cascade to finish: the board must look the same twice, 500 ms apart. The dots
            // alone cannot say it, since a ripple leaves their number as it was.
            const sig = () => c.ev("(function(){var g=[].slice.call(document.querySelectorAll('.gr-gem'));return g.length+'|'+document.querySelectorAll('.gr-gem--pop').length+'|'+g.map(function(n){return n.style.transform}).join(';')+'|'+document.querySelectorAll('.gr-pip').length+'|'+!!document.querySelector('.ch-modal');})()");
            await sleep(350);
            let prev = null, now = await sig();
            for (let i = 0; i < 60 && now !== prev; i++) { prev = now; await sleep(500); now = await sig(); }
            const got = await pips();
            out.pips.push([got, T0.moves]);
            if (!T0.done && got !== T0.moves) { out.lost = out.swipes; break; }
            if (T0.done) break;
          }
          out.engineScore = T0 ? T0.score : null;
          out.engineStars = T0 ? E.stars(T0) : null;
          out.result = await waitResult(c);
          out.errors = c.errors.slice();
          return out;
        });
        ok(!res.error && res.value, 'a run was played in the page' + (res.error ? ': ' + res.error : ''));
        if (res.value) {
          const v = res.value;
          ok(v.landed === '/games/gemrows/index.html?mode=flow&from=shortcut', 'the old Gem Flow shortcut lands on the Gem Flow mode of Gem Rows (' + v.landed + ')');
          ok(v.moved && v.moved.flow === 1 && Number(v.moved.schema) >= 3 && v.moved.square && !v.moved.tut, 'the old run moved into Gem Rows, on the square board, with no tutorial again (' + JSON.stringify(v.moved) + ')');
          ok(v.restored && v.start === 3, 'the page opened the saved run with its three moves left (' + v.start + ')');
          ok(v.swipes >= 3 && v.lost === null, 'every swipe moved the board as the engine said it would (' + JSON.stringify(v.pips) + ')');
          ok(v.errors.length === 0, 'the run raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.result && v.result.shown && /Run finished/.test(v.result.text), 'the result screen opened (' + JSON.stringify(v.result && v.result.text) + ')');
          ok(v.result && v.result.stars === v.engineStars, 'it shows the stars the engine gives this score (' + (v.result && v.result.stars) + ' of ' + v.engineStars + ')');
          ok(v.result && v.result.prog && v.result.prog.runs === 1 && v.result.prog.flow === v.engineScore && v.engineScore > 0, 'saved progress holds the run and its score (' + JSON.stringify(v.result && v.result.prog) + ' / ' + v.engineScore + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
