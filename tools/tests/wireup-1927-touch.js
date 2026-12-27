'use strict';
// #1927: the engine checks do not prove the page. This drags with real touches in headless Chrome at phone
// width and reads the canvas: the ring must show while the finger is down (also on the supply and the probe
// of a voltage level, which the first version left out), and a drag past the wire budget must never blank
// the board, which is what the report saw.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const WWW = path.join(ROOT, 'www');

  const serve = (seedOf) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seedOf()); return; }
      const f = path.join(WWW, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });

  async function session(chrome, run) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wireup-touch-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore'] });
    let ws = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) return { error: 'Chrome did not open its debugging port' };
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
      };
      let id = 0;
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Runtime.enable', {});
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await send('Emulation.setTouchEmulationEnabled', { enabled: true });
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
    async testWireUpRealTouch() {
      head('Wire Up: real touch drags show the ring and keep the board (#1927)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to drag on the board');
      if (!chrome) return;
      const E = loadEngine('wireup', 'WireUpEngineFactory');
      const volt = E.LEVELS.length + E.BLINK.length;
      let done = 0; // levels before this one count as solved, so the page opens it
      const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.wireup.tutSeen', 'true');
localStorage.setItem('chogan.wireup.prog', JSON.stringify({ v: 1, stars: new Array(${done}).fill(3) }));
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/wireup/index.html');
</script>`;
      const srv = await serve(seedOf);
      const base = 'http://127.0.0.1:' + srv.address().port;
      try {
        const res = await session(chrome, async (c) => {
          const open = async (level, def) => {
            done = level;
            await c.send('Page.navigate', { url: base + '/_seed.html' });
            for (let i = 0; i < 100 && !(await c.ev("location.pathname.indexOf('/games/wireup/') === 0 && document.readyState === 'complete' && !!document.querySelector('.wu-canvas') && document.querySelector('.wu-canvas').width > 0")); i++) await sleep(100);
            await c.ev('document.fonts.ready.then(function(){return 1;})');
            await sleep(600);
            const r = await c.ev("(function(){var b=document.querySelector('.wu-canvas').getBoundingClientRect();return {x:b.left,y:b.top,w:b.width};})()");
            const w = def.r[0].length, size = r.w / w;
            return { at: (col, row) => ({ x: r.x + (col + 0.5) * size, y: r.y + (row + 0.5) * size }), size };
          };
          const touch = async (type, p) => { await c.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] }); await sleep(60); };
          // a point on the left side of the ring of one cell, clear of the wire stubs and the part drawn inside
          const ring = (col, row, w) => c.ev(`(function(){var v=document.querySelector('.wu-canvas'),s=v.width/${w};
            return Array.prototype.slice.call(v.getContext('2d').getImageData(Math.round(${col}*s+2*v.width/v.getBoundingClientRect().width),Math.round((${row}+0.3)*s),1,1).data).join(',');})()`);
          // how many different colours a coarse grid over the board holds: one means it went blank
          const colours = () => c.ev("(function(){var v=document.querySelector('.wu-canvas'),g=v.getContext('2d'),seen={},i,j;for(i=1;i<20;i++)for(j=1;j<20;j++)seen[g.getImageData(Math.floor(v.width*i/20),Math.floor(v.height*j/20),1,1).data.join(',')]=1;return Object.keys(seen).length;})()");
          const out = {};

          // voltage level 1 has resistors only: a tap on an empty cell must place one without picking first
          let first = await open(volt, E.VOLT[0]);
          out.picked = await c.ev("(document.querySelector('.wu-tool[aria-pressed=\"true\"]')||{getAttribute:function(){return null;}}).getAttribute('data-tool')");
          const cell = () => c.ev("(function(){var v=document.querySelector('.wu-canvas'),s=v.width/5;return Array.prototype.slice.call(v.getContext('2d').getImageData(Math.round(1.5*s),Math.round(1.32*s),1,1).data).join(',');})()");
          out.empty = await cell();
          await touch('touchStart', first.at(1, 1));
          await touch('touchEnd');
          await sleep(200);
          out.placed = await cell();

          // voltage level 5, the first with a wire: "S.V.Z" on top, one wire between the supply and the probe
          let b = await open(volt + 4, E.VOLT[4]);
          const probes = async () => [await ring(0, 0, 5), await ring(2, 0, 5), await ring(4, 0, 5)];
          out.before = await probes();
          await touch('touchStart', b.at(1, 0));
          out.during = await probes();
          await touch('touchEnd');
          out.after = await probes();

          // logic level 4: from beside lamp 1, down the right side and past lamp 3, on further than the budget
          b = await open(3, E.LEVELS[3]);
          const lamp = () => ring(4, 3, 6);
          out.lampBefore = await lamp();
          const way = [[3, 1], [4, 1], [4, 2], [5, 2], [5, 3], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 3]];
          await touch('touchStart', b.at(way[0][0], way[0][1]));
          out.counts = [];
          for (let i = 1; i < way.length; i++) {
            await touch('touchMove', b.at(way[i][0], way[i][1]));
            out.counts.push(await colours());
            if (way[i][0] === 5 && way[i][1] === 3) out.lampDuring = await lamp();
          }
          await touch('touchEnd');
          out.counts.push(await colours());
          out.errors = c.errors.slice();
          return out;
        });
        const v = res.value;
        ok(!res.error && v, 'the board was opened and dragged' + (res.error ? ': ' + res.error : ''));
        if (!v) return;
        ok(v.picked === E.VOLT[0].tools.charAt(0) && v.placed !== v.empty, 'on a level without a wire the first part is picked and one tap places it (picked ' + v.picked + ', ' + v.empty + ' -> ' + v.placed + ')');
        ok(v.during[0] !== v.before[0] && v.during[1] !== v.before[1], 'the supply and the probe are ringed while the wire beside them is under the finger (' + JSON.stringify([v.before, v.during]) + ')');
        ok(v.during[2] === v.before[2], 'the ground two cells away is not ringed');
        ok(v.after[0] === v.before[0] && v.after[1] === v.before[1], 'the ring goes when the finger lifts');
        ok(v.lampDuring && v.lampDuring !== v.lampBefore, 'on level 4 the lamp the drag passes is ringed (' + v.lampBefore + ' -> ' + v.lampDuring + ')');
        ok(v.counts.length === 12 && v.counts.every((n) => n > 3), 'the board is never blank, past the budget too (' + v.counts.join(' ') + ')');
        ok(v.errors.length === 0, 'no page error (' + v.errors.join(' | ') + ')');
      } finally {
        srv.close();
      }
    }
  };
};
