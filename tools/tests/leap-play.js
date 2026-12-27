'use strict';
// #1857: Leap's engine tests cannot show that the page works. This group plays level 1 in the real page in
// headless Chrome with real key presses of the lengths a plan made from the engine asks for, and reads back the
// counters, the result screen and the saved progress.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT, vm } = T;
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
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'leap-play-'));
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
    async testLeapPlay() {
      head('Leap: level 1 can be finished in the real page');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play Leap');
      if (!chrome) return;
      // The plan comes from the engine cut out of the page: for each jump, the middle of the run of hold
      // lengths that land on the next stone. The page then gets real key presses of that length.
      const html = fs.readFileSync(path.join(ROOT, 'www/games/leap/index.html'), 'utf8');
      const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
      const sb = {}; vm.createContext(sb); vm.runInContext(engineSrc + ';this.E=LeapEngineFactory();', sb);
      const E = sb.E;
      const plan = []; let S = E.newLevel(1); E.step(S, false);
      for (let k = 0; k < 20 && !S.won; k++) {
        const good = [];
        for (let h = 0; h <= 55; h++) {
          const c = E.clone(S); for (let i = 0; i < h; i++) E.step(c, true);
          for (let n = 0; n < 400; n++) { E.step(c, false); if (!c.air && n > 0) break; }
          if (!c.air && c.falls === 0 && c.on === S.on + 1) good.push(h);
        }
        if (!good.length) break;
        const h = good[Math.floor(good.length / 2)];
        plan.push({ h, width: good.length });
        for (let i = 0; i < h; i++) E.step(S, true);
        for (let n = 0; n < 400; n++) { E.step(S, false); if (!S.air && n > 0) break; }
        E.step(S, false);
      }
      ok(S.won && plan.length === E.level(1).total - 1, 'the plan made from the engine wins level 1 in ' + plan.length + ' jumps');
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.leap.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/leap/index.html');
</script>`;
      const READ = `(function () {
        var v = [].map.call(document.querySelectorAll('.lp-pill__value'), function (e) { return e.textContent; });
        var m = document.querySelector('.ch-modal');
        var lit = 0, r = m && m.getBoundingClientRect();
        if (m) m.querySelectorAll('svg').forEach(function (s) { if (s.getAttribute('fill') === 'currentColor') lit++; });
        var cv = document.querySelector('.lp-canvas');
        return { pills: v, shown: !!(m && r.width > 0 && r.height > 0), stars: lit, text: m ? m.textContent.replace(/\\s+/g, ' ').slice(0, 90) : '', canvas: !!cv && cv.getBoundingClientRect().width > 100,
          prog: JSON.parse(localStorage.getItem('chogan.leap.progress') || 'null'), st: JSON.parse(localStorage.getItem('chogan.leap.stars') || 'null') };
      })()`;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'leap-play-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root, seedOf);
      try {
        const r = await session(chrome, srv.address().port, async (c) => {
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html' });
          for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/leap/') === 0 && document.readyState === 'complete' && !!document.querySelector('.lp-canvas')")); i++) await sleep(100);
          await sleep(500);
          const out = { start: await c.ev(READ), jumps: 0, reads: [] };
          for (const p of plan) {
            // keys go to the page itself: a real key down, a wait, a real key up
            await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
            await sleep(Math.round((p.h + 0.5) * 1000 / 60));
            await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
            out.jumps++;
            await sleep(1500);
            out.reads.push((await c.ev(READ)).pills.join(' '));
            if ((await c.ev(READ)).shown) break;
          }
          for (let i = 0; i < 40; i++) { out.end = await c.ev(READ); if (out.end.shown) break; await sleep(150); }
          out.errors = c.errors.slice();
          return out;
        });
        ok(!r.error && r.value, 'level 1 was played in the page' + (r.error ? ': ' + r.error : ''));
        if (r.value) {
          const v = r.value;
          ok(v.start && v.start.canvas && v.start.pills.length === 3 && /^1\//.test(v.start.pills[0]), 'the page opened on level 1 with its canvas and three counters (' + JSON.stringify(v.start && v.start.pills) + ')');
          ok(v.errors.length === 0, 'playing raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.end && v.end.shown && v.end.stars >= 1, 'the result screen opened with stars (' + JSON.stringify(v.end && { stars: v.end.stars, text: v.end.text, reads: v.reads }) + ')');
          ok(v.end && v.end.prog && v.end.prog.done === 1 && v.end.st && v.end.st['1'] === v.end.stars, 'saved progress holds level 1 and the stars the screen showed (' + JSON.stringify(v.end && { prog: v.end.prog, st: v.end.st, stars: v.end.stars }) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
