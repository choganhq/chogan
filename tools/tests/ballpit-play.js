'use strict';
// #1863: Bounce Lab's engine tests (tools/tests/ballpit.js) cannot see the page. This group opens challenge 1 in the real page
// in headless Chrome through the level list, grabs the ball near the top with a real mouse press, lets go, and reads back the
// result screen and the saved stars. It then tries the keyboard (an arrow turns gravity) and the free-play ball picker.
// A page error, a ball that does not drop, or a result screen that never opens fails it.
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
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ballpit-play-'));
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
    async testBallpitPlay() {
      head('Bounce Lab: challenge 1 can be won in the real page (#1863)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play Bounce Lab');
      if (!chrome) return;
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.ballpit.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/ballpit/index.html');
</script>`;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ballpit-play-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root, seedOf);
      try {
        const r = await session(chrome, srv.address().port, async (c) => {
          const port = srv.address().port;
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html' });
          for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/ballpit/') === 0 && document.readyState === 'complete' && !!document.querySelector('.bl-canvas')")); i++) await sleep(100);
          await sleep(500);
          const out = {};
          const click = async (x, y) => {
            await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
            await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
            await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
          };
          const centre = (sel) => c.ev("(function () { var e = document.querySelector(" + JSON.stringify(sel) + "); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()");
          out.startLabel = await c.ev("document.querySelector('.ch-side .bl-lvrow > .ch-btn').textContent");
          // free play first: the arrow key turns gravity up and the ball sticks to the ceiling
          const cv = await centre('.bl-canvas');
          const x0 = cv.x, y0 = cv.y - cv.h * 0.2;
          await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 });
          await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
          await c.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
          await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0, y: y0, button: 'left', buttons: 0, clickCount: 1 });
          await sleep(1800);
          out.upHeld = await c.ev("(function () { var p = document.querySelectorAll('.bl-pill__value'); return { h: p[0].textContent, drops: p[4].textContent, on: !!document.querySelector('.bl-up.bl-key--on') }; })()");
          await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
          await sleep(350);
          out.justAfter = await c.ev("document.querySelectorAll('.bl-pill__value')[0].textContent");
          await sleep(2800);
          out.afterUp = await c.ev("(function () { var p = document.querySelectorAll('.bl-pill__value'); return { h: p[0].textContent, on: !!document.querySelector('.bl-up.bl-key--on') }; })()");
          // the ball picker
          const st = await centre('.bl-ball:nth-child(2)');
          await click(st.x, st.y);
          await sleep(200);
          out.steelPicked = await c.ev("!!document.querySelectorAll('#app .bl-row .bl-ball, .bl-row .bl-ball')[1].classList.contains('bl-key--pick')");
          // challenge 1 through the level list
          const lv = await centre('.ch-side .bl-lvrow > .ch-btn');
          await click(lv.x, lv.y);
          await sleep(400);
          const one = await centre('.bl-lv[aria-label="Level 1"]');
          out.listed = !!one;
          if (one) await click(one.x, one.y);
          await sleep(400);
          out.label = await c.ev("document.querySelector('.ch-side .bl-lvrow > .ch-btn').textContent");
          const cv2 = await centre('.bl-canvas');
          const x1 = cv2.x, y1 = cv2.y - cv2.h * 0.4;
          await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1 });
          await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
          await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 });
          const MODAL = `(function () {
            var m = document.querySelector('.ch-modal'); if (!m) return null;
            var lit = 0; m.querySelectorAll('svg').forEach(function (s) { if (s.getAttribute('fill') === 'currentColor') lit++; });
            var r = m.getBoundingClientRect();
            return { stars: lit, shown: r.width > 0 && r.height > 0, text: m.textContent.replace(/\\s+/g, ' ').slice(0, 80),
              starsSaved: JSON.parse(localStorage.getItem('chogan.ballpit.stars') || 'null') };
          })()`;
          out.result = null;
          for (let i = 0; i < 60 && !(out.result && out.result.shown); i++) { await sleep(200); out.result = await c.ev(MODAL); }
          out.bars = await c.ev("document.querySelectorAll('.bl-bar').length");
          out.errors = c.errors.slice();
          return out;
        });
        ok(!r.error && r.value, 'the page was played' + (r.error ? ': ' + r.error : ''));
        if (r.value) {
          const v = r.value;
          ok(v.errors.length === 0, 'Bounce Lab raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.startLabel === 'Free play', 'a first visit opens free play (' + v.startLabel + ')');
          ok(v.upHeld && v.upHeld.on && v.upHeld.drops === '1', 'a real press and release dropped the ball and ArrowUp lit the up key (' + JSON.stringify(v.upHeld) + ')');
          // Height is measured from the surface gravity pulls towards: held up it is the gap to the ceiling (near 0), and a moment
          // after letting go it is the gap to the grass, which is large because the ball started at the ceiling.
          ok(v.upHeld && v.afterUp && parseFloat(v.upHeld.h) < 2 && parseFloat(v.justAfter) > 6 && !v.afterUp.on, 'held up the ball sat at the ceiling (' + (v.upHeld && v.upHeld.h) + '), let go it dropped from there (' + v.justAfter + ' m a moment later)');
          ok(v.steelPicked === true, 'tapping Steel picks the steel ball');
          ok(v.listed && v.label.indexOf('Level 1') === 0, 'the level list opens challenge 1 (' + v.label + ')');
          ok(v.result && v.result.shown && v.result.stars === 3, 'the result screen opened with three stars (' + JSON.stringify(v.result && { stars: v.result.stars, text: v.result.text }) + ')');
          ok(v.result && v.result.starsSaved && v.result.starsSaved['1'] === 3, 'the saved stars hold challenge 1 with 3 (' + JSON.stringify(v.result && v.result.starsSaved) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    },

    // #1919: the height lines and the ruler can be hidden from the gear. The ruler is read back from the canvas pixels (a tick at
    // the left edge against the sky beside it), and the choice must survive a reload.
    async testBallpitGuides() {
      head('Bounce Lab: the height lines and ruler can be hidden from the gear (#1919)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to open Bounce Lab');
      if (!chrome) return;
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.ballpit.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/ballpit/index.html');
</script>`;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ballpit-guides-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root, seedOf);
      try {
        const r = await session(chrome, srv.address().port, async (c) => {
          const port = srv.address().port;
          const ready = async () => { for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/ballpit/') === 0 && document.readyState === 'complete' && !!document.querySelector('.bl-canvas')")); i++) await sleep(100); await sleep(500); };
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html' });
          await ready();
          const click = async (x, y) => {
            await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
            await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
            await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
          };
          const centre = (sel) => c.ev("(function () { var e = document.querySelector(" + JSON.stringify(sel) + "); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
          // the tick at 5 m is 12 units wide; the sky beside it is the same colour in a vertical gradient
          const TICK = "(function () { var cv = document.querySelector('.bl-canvas'), sc = cv.width / 400, g = cv.getContext('2d'); " +
            "function px(x, y) { var d = g.getImageData(Math.round(x * sc), Math.round(y * sc), 1, 1).data; return d[0] + d[1] + d[2]; } " +
            "return Math.abs(px(4, 180.75) - px(30, 180.75)); })()";
          const out = {};
          out.tickShown = await c.ev(TICK);
          out.gearThere = !!(await centre('button[aria-label="Settings"]'));
          const gear = await centre('button[aria-label="Settings"]');
          if (gear) await click(gear.x, gear.y);
          await sleep(400);
          out.switchThere = !!(await centre('.ch-modal .ch-switch'));
          const sw = await centre('.ch-modal .ch-switch');
          out.startsOn = await c.ev("(document.querySelector('.ch-modal .ch-switch') || {}).getAttribute && document.querySelector('.ch-modal .ch-switch').getAttribute('aria-checked')");
          if (sw) await click(sw.x, sw.y);
          await sleep(300);
          out.tickHidden = await c.ev(TICK);
          out.saved = await c.ev("localStorage.getItem('chogan.ballpit.guides')");
          await c.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/games/ballpit/index.html' });
          await ready();
          out.tickAfterReload = await c.ev(TICK);
          const gear2 = await centre('button[aria-label="Settings"]');
          if (gear2) await click(gear2.x, gear2.y);
          await sleep(400);
          out.offAfterReload = await c.ev("(document.querySelector('.ch-modal .ch-switch') || { getAttribute: function () { return null; } }).getAttribute('aria-checked')");
          const sw2 = await centre('.ch-modal .ch-switch');
          if (sw2) await click(sw2.x, sw2.y);
          await sleep(300);
          out.tickBack = await c.ev(TICK);
          out.errors = c.errors.slice();
          return out;
        });
        ok(!r.error && r.value, 'the page was opened' + (r.error ? ': ' + r.error : ''));
        if (r.value) {
          const v = r.value;
          ok(v.errors.length === 0, 'Bounce Lab raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.gearThere && v.switchThere, 'the gear opens a window with a switch');
          ok(v.startsOn === 'true', 'the lines start shown, as before (' + v.startsOn + ')');
          ok(v.tickShown > 30, 'the ruler tick is drawn on a first visit (pixel difference ' + v.tickShown + ')');
          ok(v.tickHidden < 3, 'a real tap on the switch hides the ruler at once (pixel difference ' + v.tickHidden + ')');
          ok(v.saved === 'false', 'the choice is saved (' + v.saved + ')');
          ok(v.tickAfterReload < 3 && v.offAfterReload === 'false', 'after a reload the ruler stays hidden and the switch is off (' + v.tickAfterReload + ', ' + v.offAfterReload + ')');
          ok(v.tickBack > 30, 'switching it on again brings the ruler back (pixel difference ' + v.tickBack + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
