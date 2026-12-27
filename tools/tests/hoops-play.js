'use strict';
// #1850: Hoop Shot's engine tests (tools/tests/hoops.js) cannot see the page. This group plays level 1 in the real page in
// headless Chrome with real mouse drags on the court (the engine is only used here to compute a throw, the way a person would
// aim), then reads back the result screen and the saved progress. A page error, a drag that does not throw, or a result
// screen that never opens fails it.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT, loadEngine } = T;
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

  async function session(chrome, port, run) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hoops-play-'));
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

  return {
    async testHoopsPlay() {
      head('Hoop Shot: level 1 can be won in the real page (#1850)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play Hoop Shot');
      if (!chrome) return;
      const E = loadEngine('hoops', 'HoopsEngineFactory');
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.hoops.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/hoops/index.html');
</script>`;
      // the throw a person would aim: the most forgiving scoring cell of an angle x power grid, found by the engine's own flight
      const pick = (S) => {
        const A = [], P = [];
        for (let a = 10; a <= 86; a += 2) A.push(a);
        for (let p = 0.25; p <= 1.0001; p += 0.02) P.push(p);
        const hit = A.map((a) => P.map((p) => E.fly(S, a, p).scored));
        let b = null;
        A.forEach((a, i) => P.forEach((p, j) => {
          if (!hit[i][j]) return;
          let nb = 0;
          for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (hit[i + di] && hit[i + di][j + dj]) nb++;
          if (!b || nb > b.nb) b = { a, p, nb };
        }));
        return b;
      };
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hoops-play-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root, seedOf);
      try {
        const r = await session(chrome, srv.address().port, async (c) => {
          const port = srv.address().port;
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html' });
          for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/hoops/') === 0 && document.readyState === 'complete' && !!document.querySelector('.hp-canvas')")); i++) await sleep(100);
          await sleep(500);
          const out = { throws: 0, errors: null, result: null };
          const S = E.newLevel(1);
          const MODAL = `(function () {
            var m = document.querySelector('.ch-modal'); if (!m) return null;
            var lit = 0; m.querySelectorAll('svg').forEach(function (s) { if (s.getAttribute('fill') === 'currentColor') lit++; });
            var r = m.getBoundingClientRect();
            return { stars: lit, shown: r.width > 0 && r.height > 0, text: m.textContent.replace(/\\s+/g, ' ').slice(0, 80),
              progress: JSON.parse(localStorage.getItem('chogan.hoops.progress') || 'null'), starsSaved: JSON.parse(localStorage.getItem('chogan.hoops.stars') || 'null') };
          })()`;
          for (let n = 0; n < 5 && !S.won && !S.dead; n++) {
            const b = pick(S);
            if (!b) { out.noThrow = true; break; }
            const rect = await c.ev("(function () { var r = document.querySelector('.hp-canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; })()");
            const len = b.p * 160 * rect.w / E.W, ang = b.a * Math.PI / 180;
            const x0 = rect.x + rect.w * 0.5, y0 = rect.y + rect.w * 0.3 * 0.6;
            const x1 = x0 - Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
            await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 });
            await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
            for (let s = 1; s <= 6; s++) await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * s / 6, y: y0 + (y1 - y0) * s / 6, button: 'left', buttons: 1 });
            await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 });
            out.throws++;
            E.step(S, E.velocity(b.a, b.p)); let g = 0; while (S.phase === 1 && g++ < 20000) E.step(S, null);
            let m = null;
            for (let i = 0; i < 40 && !(m && m.shown); i++) { await sleep(150); m = await c.ev(MODAL); if (S.phase === 0 && !S.won && i > 20) break; }
            if (m && m.shown) break;
          }
          out.result = null;
          for (let i = 0; i < 60 && !(out.result && out.result.shown); i++) { await sleep(150); out.result = await c.ev(MODAL); }
          out.engineWon = S.won; out.engineStars = S.won ? E.stars(S) : 0;
          out.errors = c.errors.slice();
          return out;
        });
        ok(!r.error && r.value, 'level 1 was played in the page' + (r.error ? ': ' + r.error : ''));
        if (r.value) {
          const v = r.value;
          ok(v.throws >= 2 && !v.noThrow && v.engineWon === true, 'real drags on the court threw the ball (' + v.throws + ' throws; the engine, given the same throws, wins)');
          ok(v.errors.length === 0, 'Hoop Shot raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.result && v.result.shown && v.result.stars >= 1, 'the result screen opened with stars (' + JSON.stringify(v.result && { stars: v.result.stars, text: v.result.text }) + ')');
          ok(v.result && v.result.progress && v.result.progress.done === 1 && v.result.starsSaved && v.result.starsSaved['1'] === v.result.stars, 'saved progress holds level 1 done and the stars the screen showed (' + JSON.stringify(v.result && { p: v.result.progress, s: v.result.starsSaved }) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
