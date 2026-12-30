'use strict';
// #2000, three things a player asked for: during fill run only the latest digit is highlighted,
// each snapshot in the list shows its board, and an option marks only digits that visibly repeat.
// The option must never tell a right digit from a wrong one that repeats nowhere, so the same wrong
// digit is played with it off and on in real headless Chrome and every reaction is compared.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, os, spawnSync, ROOT, LOCALE_CODES } = T;
  const http = require('http');
  const PAGE = 'www/games/sudoku/index.html';
  const solution = [];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) solution.push(((r * 3 + ((r / 3) | 0) + c) % 9) + 1);
  const lists = () => Array.from({ length: 81 }, () => []);
  // a game as the page saves it; `empty` cells are open, all others are givens
  const game = (empty, over) => {
    const puzzle = solution.map((v, i) => (empty.includes(i) ? 0 : v));
    return Object.assign({ puzzle, solution, grid: puzzle.slice(), notes: lists(), struck: lists(), hinted: {}, undo: [], snaps: [],
      mistakes: 0, hints: 0, elapsed: 1000, difficulty: 'easy', daily: null, done: false }, over);
  };
  const seed = (o) => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.sudoku.tutSeen', 'true');
localStorage.setItem('chogan.app.coins', '500');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: '${o.lang || 'en'}', theme: 'light', sfx: false, music: false, haptics: false }));
localStorage.setItem('chogan.sudoku.session', ${JSON.stringify(JSON.stringify({ s: o.s, prefs: Object.assign({ showErrors: true, difficulty: 'easy' }, o.prefs) }))});
${o.stored ? `localStorage.setItem('chogan.sudoku.prefs', ${JSON.stringify(JSON.stringify(o.stored))});` : ''}
location.replace('/games/sudoku/index.html');
</script>`;

  const LIB = `var tick = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 40); }); };
    var all = function (q) { return [].slice.call(document.querySelectorAll(q)); };
    var cell = function (i) { return all('.sd-cell')[i]; };
    var pad = function (d) { return all('.sd-num')[d - 1]; };
    var tool = function (name) { return all('.sd-tool').filter(function (b) { return b.textContent.indexOf(name) === 0; })[0]; };
    var saved = function () { return JSON.parse(localStorage.getItem('chogan.sudoku.session')); };
    var bad = function () { return all('.sd-cell').map(function (c, i) { return c.classList.contains('sd-cell--bad') ? i : -1; }).filter(function (i) { return i >= 0; }); };
    var marked = function () { var o = {}; all('.sd-note--same').forEach(function (n) { o[n.textContent] = 1; }); return Object.keys(o).join(''); };
    var lit = function () { var o = {}; all('.sd-cell--same').forEach(function (n) { o[n.textContent] = 1; }); return Object.keys(o).join(''); };
    var close = async function () { var s = all('.ch-scrim'); var b = s[s.length - 1].querySelectorAll('.ch-modal__actions button'); b[b.length - 1].click(); await tick(150); };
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
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-2000-root-')), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-2000-'));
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
      const ready = "location.pathname.indexOf('/games/sudoku/') === 0 && document.readyState === 'complete' && document.querySelectorAll('.sd-cell').length === 81";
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

  return {
    testSudoku2000Static() {
      head('Sudoku: visible conflicts without the solution, and its texts (#2000)');
      const E = loadEngine('sudoku', 'SudokuEngineFactory');
      ok(typeof E.openConflicts === 'function', 'the engine has openConflicts');
      if (typeof E.openConflicts === 'function') {
        const g = new Array(81).fill(0);
        g[0] = 5; g[80] = 7;
        ok(Object.keys(E.openConflicts(g, null)).length === 0, 'digits that repeat nowhere are not conflicts');
        g[8] = 5;
        ok(Object.keys(E.openConflicts(g, null)).sort().join() === '0,8', 'a repeat in a row marks both cells');
        g[8] = 0; g[1] = 3;
        ok(E.openConflicts(g, [{ cells: [0, 1], sum: 9 }])[1] && !E.openConflicts(g, [{ cells: [0, 1], sum: 8 }])[1], 'a full cage with the wrong sum is a conflict, a right one is not');
      }
      const html = fs.readFileSync(path.join(ROOT, PAGE), 'utf8');
      const missing = LOCALE_CODES.filter((l) => {
        const block = (html.match(new RegExp('\\n      ' + l + ': \\{\\n[\\s\\S]*?\\n      \\}')) || [''])[0];
        return !/conflictsOnly: '[^']+'/.test(block) || !/conflictsHint: '[^']+'/.test(block);
      });
      ok(LOCALE_CODES.length >= 14 && !missing.length, 'the option and its hint are written in every language' + (missing.length ? '; missing: ' + missing.join(' ') : ''));
    },

    async testSudoku2000Highlight() {
      head('Sudoku: fill run highlights the held digit and only the latest board one (#2000, #2027)');
      await withPage(async (play) => {
        // 40 and 80 are open and hold notes of both digits; the 8 and the 3 are givens
        const notes = lists(); notes[40] = [3, 8]; notes[80] = [3, 8];
        // one 3 and one 8 are open too, or their pad buttons would be locked
        const s = game([40, 80, solution.lastIndexOf(3), solution.lastIndexOf(8)], { notes });
        const at8 = s.grid.indexOf(8), at3 = s.grid.indexOf(3);
        const o = await play({ s, prefs: { fillRun: true } }, `
          cell(${at8}).click(); await tick(); out.board = marked() + '/' + lit();
          pad(3).click(); await tick(); out.pad = marked() + '/' + lit();
          cell(${at8}).click(); await tick(); out.boardAgain = marked() + '/' + lit();
          cell(${at3}).click(); await tick(); out.board3 = marked();
          pad(8).click(); await tick(); out.pad8 = marked();`);
        ok(o.board === '8/8', 'a tapped 8 lights the 8s (' + o.board + ')');
        ok(o.pad === '3/3', 'choosing 3 on the pad leaves only the 3s lit (' + o.pad + ')');
        ok(o.boardAgain === '38/38', 'tapping the 8 while 3 is held lights both (#2027) (' + o.boardAgain + ')');
        ok(o.board3 === '3' && o.pad8 === '8', 'and so on for every next choice (' + o.board3 + ', ' + o.pad8 + ')');
      });
    },

    async testSudoku2000Preview() {
      head('Sudoku: each snapshot shows its own board (#2000)');
      await withPage(async (play) => {
        const older = game([0, 1, 40]), notes = lists(); notes[40] = [1, 9];
        const grid = older.grid.slice(); grid[0] = solution[0];
        const snap = (n, g, ns) => ({ n, grid: g, notes: JSON.stringify(ns), struck: JSON.stringify(lists()), hinted: '{}', mistakes: 0, ms: 1000 });
        const s = Object.assign(older, { snaps: [snap(1, older.grid.slice(), lists()), snap(2, grid, notes)] });
        const read = `
          tool('Snapshots').click(); await tick(150);
          out.rows = all('.sd-snaps .ch-item').map(function (r) {
            var svg = r.querySelector('.sd-mini svg'); if (!svg) return null;
            var g = new Array(81).fill(0), box = svg.getBoundingClientRect(), row = r.getBoundingClientRect(), u = box.width / 92;
            [].slice.call(svg.querySelectorAll('text')).forEach(function (t) { var b = t.getBoundingClientRect();
              g[Math.floor(((b.top + b.bottom) / 2 - box.top - u) / u / 10) * 9 + Math.floor(((b.left + b.right) / 2 - box.left - u) / u / 10)] = t.textContent; });
            return { g: g, dots: (svg.querySelector('.sd-mini__notes').getAttribute('d').match(/M/g) || []).length, w: box.width, inside: box.left >= row.left && box.right <= row.right && r.scrollWidth <= r.clientWidth + 1,
              user: svg.querySelectorAll('.sd-mini--user').length, d: svg.querySelector('.sd-mini__notes').getAttribute('d') };
          });
          var keys = saved().s.snaps[0]; out.shape = Object.keys(keys).sort().join();`;
        const o = await play({ s }, read);
        const rows = o.rows || [];
        ok(rows.length === 2 && rows.every(Boolean), 'both snapshots show a preview');
        if (!rows.length || !rows.every(Boolean)) return;
        ok(rows[0].g.map(Number).join('') === grid.join('') && rows[1].g.map(Number).join('') === older.grid.join(''), 'every digit is in its own cell, newest first');
        ok(rows[0].user === 1 && rows[1].user === 0, 'the player\'s digit is told apart from the givens');
        ok(rows[0].dots === 2 && rows[1].dots === 0, 'notes show as dots, one each (' + rows[0].dots + ')');
        ok(rows.every((r) => r.inside && r.w >= 120), 'the preview fits its row at 390px and is wide enough to read (' + rows[0].w + ')');
        ok(o.shape === 'grid,hinted,mistakes,ms,n,notes,struck', 'the saved shape is unchanged (' + o.shape + ')');
        const faName = (fs.readFileSync(path.join(ROOT, PAGE), 'utf8').match(/snapshots: '([^']+)'/) || [])[1];
        const fa = await play({ s, lang: 'fa' }, read.replace("tool('Snapshots')", "tool('" + faName + "')"));
        const m = (fa.rows || [])[0];
        ok(!!m && m.g.map((v) => (v ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(v) : 0)).join('') === grid.map((v, i) => grid[((i / 9) | 0) * 9 + 8 - i % 9]).join(''), 'in Persian the preview is mirrored like the board, with Persian digits');
      });
    },

    async testSudoku2000Conflicts() {
      head('Sudoku: only repeated digits, nothing told about the answer (#2000)');
      // With every cell of two digits open, the wrong one of the two repeats nowhere in cell 0.
      // One 3 is open as well, so that its pad button is not locked.
      const a = solution[0], b = solution[1];
      const open = solution.map((v, i) => (v === a || v === b ? i : -1)).filter((i) => i >= 0).concat(solution.lastIndexOf(3));
      const notes = lists(); open.forEach((i) => { notes[i] = [a, b]; });
      const s = () => game(open, { notes });
      // every reaction to digit d in cell 0
      const react = (d) => `
        var shook = 0, real = Element.prototype.animate; Element.prototype.animate = function () { if (this.classList && this.classList.contains('sd-cell')) shook++; return real.apply(this, arguments); };
        var fb = [], f0 = Chogan.feedback; Chogan.feedback = function (n) { fb.push(n); return f0.apply(this, arguments); };
        var sh = Chogan.ui.shake; Chogan.ui.shake = function () { shook++; return sh.apply(this, arguments); };
        cell(0).click(); await tick(); fb = [];
        pad(${d}).click(); await tick();
        out.bad = bad().join(); out.fb = fb.join(); out.shook = shook > 0;
        out.counter = all('.ch-gamebar__stat').some(function (n) { return n.getClientRects().length > 0 && /Mistakes|Errors/.test(n.textContent); });
        out.notes = saved().s.notes[1].join(); out.mistakes = saved().s.mistakes;
        out.done = all('.sd-done').length;`;
      await withPage(async (play) => {
        const on = { conflictsOnly: true };
        const old = await play({ s: s() }, react(b));
        ok(old.bad === '0' && old.fb === 'bad' && old.shook === true && old.mistakes === 1 && old.notes === a + ',' + b, 'off (default): a wrong digit turns red, shakes, counts and keeps the notes, as before (' + JSON.stringify(old) + ')');
        const wrong = await play({ s: s(), prefs: on }, react(b));
        const right = await play({ s: s(), prefs: on }, react(a));
        ok(wrong.bad === '' && wrong.fb === 'place' && wrong.shook === false, 'on: the same wrong digit, repeated nowhere, is not marked (' + JSON.stringify(wrong) + ')');
        ok(old.counter === true && wrong.counter === false && right.counter === false, 'on: the error counter is hidden');
        ok(wrong.notes === String(a) && right.notes === String(b), 'on: right or wrong, the digit leaves the notes of its row (' + wrong.notes + ' / ' + right.notes + ')');
        ok(['bad', 'fb', 'shook', 'counter', 'done'].every((k) => wrong[k] === right[k]), 'on: nothing else differs between the right digit and the wrong one');
        ok(wrong.mistakes === 1, 'the finish card and the flawless award still know about it');
        // a digit whose twin is a given in the same row
        const twin = solution[2];
        const clash = await play({ s: s(), prefs: on }, react(twin));
        ok(clash.bad.split(',').includes('0') && clash.bad.split(',').includes('2') && clash.fb === 'bad' && clash.shook === true && clash.notes === a + ',' + b, 'on: a repeated digit is red in both cells, buzzes, and clears no notes (' + JSON.stringify(clash) + ')');

        // all a and b swapped but one cell: nine of each will be placed, none right
        const grid = solution.map((v) => (v === a ? b : v === b ? a : v));
        const last = grid.indexOf(b); grid[last] = 0; grid[solution.lastIndexOf(3)] = 0;
        const fill = `cell(${last}).click(); await tick(); pad(${b}).click(); await tick(20);
          out.locked = all('.sd-num').map(function (p, i) { return p.disabled ? i + 1 : 0; }).filter(Boolean).join('');
          out.done = all('.sd-done').length; out.finished = saved() ? saved().s.done === true : true; out.bad = bad().join();`;
        const lockOff = await play({ s: s2(grid), prefs: {} }, fill);
        const lockOn = await play({ s: s2(grid), prefs: on }, fill);
        ok(lockOn.locked.includes(String(b)) && !lockOff.locked.includes(String(b)), 'on: nine that repeat nowhere lock their pad button, off: nine right ones (' + lockOn.locked + ' / ' + lockOff.locked + ')');
        ok(lockOn.done > 0 && lockOff.done === 0, 'on: a full row without repeats ripples (' + lockOn.done + ')');

        // a hint goes to an empty cell, not to the wrong digit (which would name it)
        const g2 = s().grid; g2[0] = b;
        // random is pinned to the first candidate, which used to be that wrong digit in cell 0
        const h = await play({ s: s2(g2), prefs: on }, `Math.random = function () { return 0; };
          all('.sd-tool').filter(function (t) { return /Hint/.test(t.textContent); })[0].click(); await tick();
          out.zero = saved().s.grid[0]; out.hints = saved().s.hints;`);
        ok(h.hints === 1 && h.zero === b, 'on: a hint fills an empty cell and leaves the wrong digit alone (' + JSON.stringify(h) + ')');

        // switched on in the daily: the classic save still holds the older copy
        const later = await play({ s: s(), prefs: { conflictsOnly: false }, stored: Object.assign({ showErrors: true, difficulty: 'easy' }, on) },
          `cell(0).click(); await tick(); pad(${b}).click(); await tick(); out.bad = bad().join();
          out.kept = saved().prefs.conflictsOnly === true;`);
        ok(later.bad === '' && later.kept === true, 'a switch made since the save wins over the save\'s old copy (' + JSON.stringify(later) + ')');

        // the switch in the gear
        const sw = await play({ s: s() }, `cell(0).click(); await tick(); pad(${b}).click(); await tick(); out.before = bad().join();
          document.querySelector('.sd-gear').click(); await tick(100);
          var row = all('.ch-scrim .ch-item').filter(function (r) { return r.textContent.indexOf('Only repeated digits') >= 0; })[0];
          out.row = !!row; if (!row) return out;
          var t = row.querySelector('button, input, [role=switch]'); out.off = t.getAttribute('aria-checked') || String(t.checked); t.click(); await tick();
          await close(); out.after = bad().join();
          out.kept = JSON.parse(localStorage.getItem('chogan.sudoku.prefs')).conflictsOnly === true && saved().prefs.conflictsOnly === true;`);
        ok(sw.row === true && sw.off === 'false', 'the gear has the option, off at first');
        ok(sw.before === '0' && sw.after === '' && sw.kept === true, 'switching it on clears the red at once and is kept (' + JSON.stringify(sw) + ')');
      });
      function s2(grid) { return game(open, { grid }); }
    }
  };
};
