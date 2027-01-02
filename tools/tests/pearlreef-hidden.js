'use strict';
// #2091: two people on one phone with hidden creatures. Four ways the board once showed one
// player the other's creatures (a redraw or player 2's card during the hand-over, leaving the
// app with a creature chosen, leaving it while arranging), and the open-pieces option, where
// nothing is hidden at all. Played in real headless Chrome, reading what the board draws.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT, loadEngine, rng } = T;
  const http = require('http');
  const E = loadEngine('pearlreef', 'ReefEngineFactory');
  const L1 = E.autoLayout(1, rng(3)), L2 = E.autoLayout(2, rng(4));
  // a quiet first move for side 1: into an empty post
  const S0 = E.newSetup(L1, L2);
  const move = E.actions(S0, 1).find((m) => !S0.board[m.to]);
  const KINDS = ['Crab', 'Fish', 'Squid', 'Octopus', 'Turtle', 'Seal', 'Dolphin', 'Shark', 'Whale', 'Pufferfish', 'Sea urchin', 'Pearl'];
  const playing = (over) => Object.assign({ mode: '2p', game: 'setup', level: 'medium', elapsed: 1000, start: [L1, L2], moves: [] }, over);
  const arranging = (over) => Object.assign({ mode: '2p', game: 'setup', level: 'medium', elapsed: 1000, placing: 1, layouts: [L1, L2] }, over);
  const seed = (o) => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.pearlreef.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
localStorage.setItem('chogan.pearlreef.session', ${JSON.stringify(JSON.stringify({ s: o.s }))});
location.replace('/games/pearlreef/index.html');
</script>`;

  // seen(): the sides whose creatures can be told apart on the board, with how many of each
  const LIB = `var tick = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 40); }); };
    var all = function (q) { return [].slice.call(document.querySelectorAll(q)); };
    var svg = document.querySelector('.pr-svg');
    var seen = function () { var o = { a: 0, b: 0 }; all('.pr-svg path[transform]').forEach(function (p) { o[p.previousElementSibling.getAttribute('fill') === 'var(--pr-a)' ? 'a' : 'b']++; }); return o; };
    var marks = function () { return all('.pr-svg [stroke="var(--pr-mark)"], .pr-svg [fill="var(--pr-mark)"]').length; };
    var status = function () { return document.querySelector('.pr-status').textContent; };
    var told = function () { return ${JSON.stringify(KINDS)}.filter(function (k) { return status().indexOf(k) >= 0; }); };
    var button = function (t) { return all('button').filter(function (b) { return b.textContent.indexOf(t) === 0 && b.offsetParent; })[0]; };
    var covered = function () { return !!button('Pass to'); };
    // side 1's seat, phone upright; read through the window a chosen creature opens (#2131)
    var tap = function (p) { var r = svg.getBoundingClientRect(), row = Math.floor(p / 5), x = (p % 5) * 72 + 36, y = 31 + row * 50 + (row > 5 ? 28 : 0), v = svg.getAttribute('viewBox').split(' ').map(Number);
      svg.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + (x - v[0]) / v[2] * r.width, clientY: r.top + (y - v[1]) / v[3] * r.height })); };
    var away = function () { window.dispatchEvent(new Event('pagehide')); };
    var out = {};`;
  const js = (body) => `(async function () { ${LIB}\n${body}\nreturn out; })()`;

  const serve = (root, page) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(page.html); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // one Chrome for the whole group; play(seedOptions, script) loads a fresh seeded game each time
  async function withPage(fn) {
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available to play the page');
    if (!chrome) return;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pearlreef-hidden-root-')), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pearlreef-hidden-'));
    for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
    const page = { html: '' }, srv = await serve(root, page);
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
    let ws = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      const list = await (await fetch('http://127.0.0.1:' + fs.readFileSync(portFile, 'utf8').split('\n')[0] + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {}; let id = 0;
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d); };
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.result && r.result.exceptionDetails) return { __error: (r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text };
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: false });
      const ready = "location.pathname.indexOf('/games/pearlreef/') === 0 && document.readyState === 'complete' && !!document.querySelector('.pr-svg path')";
      await fn(async (o, body) => {
        page.html = seed(o);
        await send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html' });
        await sleep(200);
        for (let i = 0; i < 100 && (await ev(ready)) !== true; i++) await sleep(100);
        await sleep(200);
        const r = await ev(js(body));
        ok(!!r && !r.__error, 'the driver finished' + (r && r.__error ? ': ' + r.__error : ''));
        return r || {};
      });
    } catch (e) {
      ok(false, 'the page could be driven: ' + ((e && e.message) || e));
    } finally {
      if (ws) ws.close();
      child.kill();
      srv.close();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
      fs.rmSync(root, { recursive: true, force: true });
    }
  }

  const only1 = (o) => !!o && o.a === 25 && o.b === 0;
  const none = (o) => !!o && o.a === 0 && o.b === 0;
  const J = JSON.stringify;

  return {
    async testPearlReefHandOver() {
      head('Pearl Reef: two on one phone never see each other\'s creatures (#2091)');
      ok(!!move, 'the fixed deal has a quiet first move');
      await withPage(async (play) => {
        const begin = `out.cover0 = covered(); out.seen0 = seen(); button('Pass to').click(); await tick(); out.mine = seen(); `;
        const moved = `tap(${move.from}); await tick(400); tap(${move.to}); await tick(); out.moved = seen(); out.open = !covered(); `;
        let o = await play({ s: playing() }, begin + moved + `
          window.dispatchEvent(new Event('resize')); await tick(); out.turned = seen(); out.still = !covered();
          await tick(1500); out.after = seen(); out.end = covered();`);
        ok(o.cover0 && none(o.seen0) && only1(o.mine) && o.open && only1(o.moved), 'the game opens covered, then shows player 1 only their own creatures (' + J([o.seen0, o.mine, o.moved]) + ')');
        ok(o.still && only1(o.turned), 'a redraw during the hand-over, as when the phone turns, keeps the mover\'s view (' + J(o.turned) + ')');
        ok(o.end && none(o.after), 'then the cover hides both sides (' + J(o.after) + ')');

        o = await play({ s: playing() }, begin + moved + `
          document.querySelector('.pr-player.ch-tap').click(); await tick();
          out.dialog = !!document.querySelector('.ch-scrim input');
          button('OK').click(); await tick(); out.renamed = seen(); out.still = !covered();`);
        ok(o.dialog && o.still && only1(o.renamed), 'renaming player 2 during the hand-over keeps the mover\'s view (' + J(o.renamed) + ')');

        o = await play({ s: playing() }, begin + `tap(${move.from}); await tick(); out.marks0 = marks(); out.told0 = told().length;
          away(); await tick(); out.cover = covered(); out.seen = seen(); out.marks = marks(); out.told = told();`);
        ok(o.marks0 > 1 && o.told0 > 0, 'a chosen creature is named and its moves are shown');
        ok(o.cover && none(o.seen) && o.marks === 0 && o.told.length === 0, 'leaving the app then hides its name and its moves too (' + J([o.marks, o.told]) + ')');

        o = await play({ s: arranging() }, begin + `tap(${move.from}); await tick();
          away(); await tick(); out.cover = covered(); out.seen = seen(); out.marks = marks();
          if (out.cover) { button('Pass to').click(); await tick(); out.back = seen(); }`);
        ok(only1(o.mine) && o.cover && none(o.seen) && o.marks === 0, 'leaving the app while arranging covers the arrangement (' + J([o.cover, o.seen]) + ')');
        ok(only1(o.back), 'and the same player uncovers it again');

        o = await play({ s: playing() }, begin + moved + `
          all('.pr-top .ch-badge')[0].click(); await tick();
          button('Start game').click(); await tick(300); tap(30); await tick(); out.marks = marks();`);
        ok(o.marks > 0, 'a new game started during the hand-over takes taps at once (' + o.marks + ')');
      });
    },

    async testPearlReefOpenPieces() {
      head('Pearl Reef: open pieces show both sides to both players (#2091)');
      await withPage(async (play) => {
        const both = (o) => !!o && o.a === 25 && o.b === 25;
        let o = await play({ s: playing({ open: true }) }, `out.cover = covered(); out.seen = seen();
          tap(${move.from}); await tick(400); tap(${move.to}); await tick(1500); out.after = seen(); out.cover2 = covered(); out.status = status();
          away(); await tick(); out.cover3 = covered();
          out.saved = JSON.parse(localStorage.getItem('chogan.pearlreef.session')).s;`);
        ok(!o.cover && both(o.seen), 'an open arranged game shows all fifty creatures and no cover (' + J(o.seen) + ')');
        ok(!o.cover2 && !o.cover3 && both(o.after) && /Player 2/.test(o.status || ''), 'it passes the turn without a cover (' + o.status + ')');
        ok(o.saved && o.saved.open === true && o.saved.moves.length === 1, 'the save keeps the option');

        o = await play({ s: arranging({ open: true }) }, `out.one = seen(); button('Ready').click(); await tick(); out.two = seen(); out.cover = covered();
          button('Ready').click(); await tick(); out.play = seen(); out.cover2 = covered();`);
        ok(only1(o.one) && !!o.two && o.two.a === 0 && o.two.b === 25 && !o.cover, 'each side arranges on its own first (' + J([o.one, o.two]) + ')');
        ok(both(o.play) && !o.cover2, 'and once both are ready everything is open (' + J(o.play) + ')');

        o = await play({ s: playing() }, `all('.pr-top .ch-badge')[0].click(); await tick();
          ['Shuffled', 'Open', 'Two players'].forEach(function (t) { button(t).click(); });
          button('Start game').click(); await tick(300); out.seen = seen(); out.cover = covered(); out.badge = all('.pr-top .ch-badge')[0].textContent; out.status = status();`);
        ok(both(o.seen) && !o.cover, 'the options start an open shuffled game, all face up (' + J(o.seen) + ')');
        ok(/Shuffled.*Open/.test(o.badge || '') && !/shell/i.test(o.status || 'shell'), 'its badge says so and no shell is offered to turn (' + o.badge + ' | ' + o.status + ')');
      });
    }
  };
};
