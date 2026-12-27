'use strict';
// #1848: Number Nimble's engine tests passed while the page could not finish a Quickfire level: after the
// 12th right answer winQ() rendered a question that no longer existed, threw a TypeError, and the result
// screen never opened. This group plays both modes in the real page in headless Chrome, through its own
// pad and tiles, and reads back the result screen and the saved progress.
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

  // Independent solver for Make the number: the first merge, as values, of any way to reach the target
  const SOLVER = `
    function stepOf(nums, target) {
      var P = function (a, op, b) { return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : (b !== 0 && a % b === 0 ? a / b : null); };
      function go(t) {
        if (t.length === 1) return t[0] === target ? [] : null;
        for (var i = 0; i < t.length; i++) for (var j = 0; j < t.length; j++) {
          if (i === j) continue;
          var ops = ['+', '-', '*', '/'];
          for (var k = 0; k < 4; k++) {
            var r = P(t[i], ops[k], t[j]); if (r === null) continue;
            var rest = t.filter(function (_, x) { return x !== i && x !== j; }).concat([r]);
            var tail = go(rest);
            if (tail) return [{ a: t[i], op: ops[k], b: t[j] }].concat(tail);
          }
        }
        return null;
      }
      var p = go(nums); return p && p[0];
    }`;

  async function session(chrome, port, run) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'nimble-play-'));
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
    async testNimblePlay() {
      head('Number Nimble: both modes can be finished in the real page (#1848)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play Number Nimble');
      if (!chrome) return;
      let mode = 'q';
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.nimble.tutSeen', 'true');
localStorage.setItem('chogan.nimble.mode', ${JSON.stringify(JSON.stringify(mode))});
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/nimble/index.html');
</script>`;
      const open = async (c, selector) => {
        await c.send('Page.navigate', { url: 'http://127.0.0.1:' + c.port + '/_seed.html' });
        for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/nimble/') === 0 && document.readyState === 'complete' && !!document.querySelector('" + selector + "')")); i++) await sleep(100);
        await sleep(400);
      };
      const RESULT = `(function () {
        var m = document.querySelector('.ch-modal');
        if (!m) return null;
        var lit = 0; m.querySelectorAll('svg').forEach(function (s) { if (s.getAttribute('fill') === 'currentColor') lit++; });
        var prog = JSON.parse(localStorage.getItem('chogan.nimble.prog') || 'null');
        var r = m.getBoundingClientRect();
        return { stars: lit, shown: r.width > 0 && r.height > 0, text: m.textContent.replace(/\\s+/g, ' ').slice(0, 80), prog: prog };
      })()`;
      const waitResult = async (c) => { let v = null; for (let i = 0; i < 60 && !(v && v.shown); i++) { await sleep(150); v = await c.ev(RESULT); } return v; };

      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nimble-play-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root, seedOf);
      try {
        // Quickfire level 1: read each sum, type its answer on the pad, twelve times
        mode = 'q';
        const q = await session(chrome, srv.address().port, async (c) => {
          c.port = srv.address().port;
          await open(c, '.nn-pad .nn-key');
          const out = { asked: 0, before: await c.ev("localStorage.getItem('chogan.nimble.prog')") };
          for (let n = 0; n < 12; n++) {
            const r = await c.ev(`(function () {
              var t = document.querySelector('.nn-ask').textContent, m = /^(-?\\d+|−\\d+) ([+−×÷]) (-?\\d+|−\\d+) = \\?$/.exec(t.replace(/\\u2212(?=\\d)/g, '\\u2212'));
              if (!m) return { bad: t };
              var num = function (s) { return +s.replace('−', '-'); }, a = num(m[1]), b = num(m[3]);
              var ans = m[2] === '+' ? a + b : m[2] === '−' ? a - b : m[2] === '×' ? a * b : a / b;
              var keys = {}; document.querySelectorAll('.nn-key').forEach(function (k) { keys[k.textContent] = k; });
              String(ans).replace('-', '−').split('').forEach(function (ch) { keys[ch].click(); });
              document.querySelector('.nn-key--ok').click();
              return { t: t, ans: ans };
            })()`);
            if (!r || r.bad) { out.badAsk = r; break; }
            out.asked++;
            await sleep(60);
          }
          out.result = await waitResult(c);
          out.errors = c.errors.slice();
          return out;
        });
        ok(!q.error && q.value, 'Quickfire level 1 was played in the page' + (q.error ? ': ' + q.error : ''));
        if (q.value) {
          const v = q.value;
          ok(v.asked === 12 && !v.badAsk, 'twelve sums were read from the page and answered (' + JSON.stringify(v.badAsk || v.asked) + ')');
          ok(v.errors.length === 0, 'Quickfire raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.result && v.result.shown && v.result.stars >= 1, 'the Quickfire result screen opened with stars (' + JSON.stringify(v.result && { stars: v.result.stars, text: v.result.text }) + ')');
          ok(v.result && v.result.prog && v.result.prog.q[0] >= 1 && v.result.prog.q[0] === v.result.stars, 'saved progress holds the Quickfire level 1 stars the screen showed (' + JSON.stringify(v.result && v.result.prog && v.result.prog.q.slice(0, 3)) + ')');
        }

        // Make the number level 1: solve it with an independent solver, tapping two tiles and an operator
        mode = 'm';
        const m = await session(chrome, srv.address().port, async (c) => {
          c.port = srv.address().port;
          await open(c, '.nn-tile');
          const out = { steps: 0 };
          for (let n = 0; n < 6; n++) {
            const r = await c.ev(`(function () {
              ${SOLVER}
              var tiles = [].slice.call(document.querySelectorAll('.nn-tile'));
              if (tiles.length < 2) return { none: true };
              var nums = tiles.map(function (t) { return +t.getAttribute('aria-label').replace('−', '-'); });
              var target = +document.querySelector('.nn-target').textContent.replace('−', '-');
              var s = stepOf(nums, target);
              if (!s) return { stuck: nums, target: target };
              var i = nums.indexOf(s.a), j = nums.indexOf(s.b, s.a === s.b ? i + 1 : 0);
              tiles[i].click();
              document.querySelectorAll('.nn-opb')[['+', '-', '*', '/'].indexOf(s.op)].click();
              tiles[j].click();
              return { nums: nums, target: target, step: s };
            })()`);
            if (!r || r.none) break;
            if (r.stuck) { out.stuck = r; break; }
            out.steps++; out.target = r.target;
            await sleep(60);
          }
          out.result = await waitResult(c);
          out.errors = c.errors.slice();
          return out;
        });
        ok(!m.error && m.value, 'Make the number level 1 was played in the page' + (m.error ? ': ' + m.error : ''));
        if (m.value) {
          const v = m.value;
          ok(v.steps >= 1 && !v.stuck, 'the tiles were merged by tapping tile, operator, tile (' + JSON.stringify(v.stuck || v.steps) + ')');
          ok(v.errors.length === 0, 'Make the number raised no page error (' + v.errors.join(' | ') + ')');
          ok(v.result && v.result.shown && v.result.stars >= 1, 'the Make the number result screen opened with stars (' + JSON.stringify(v.result && { stars: v.result.stars, text: v.result.text }) + ')');
          ok(v.result && v.result.prog && v.result.prog.m[0] >= 1 && v.result.prog.m[0] === v.result.stars, 'saved progress holds the Make the number level 1 stars the screen showed (' + JSON.stringify(v.result && v.result.prog && v.result.prog.m.slice(0, 3)) + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
