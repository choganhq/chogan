'use strict';
// #2027: a resumed game or a restored snapshot shows the last entry (cell and digit), and a
// pad digit that cannot be written lights its notes. #2016: solved counts, best and average
// times per difficulty. Both are played in real headless Chrome.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT, LOCALE_CODES } = T;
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
${o.stats ? `localStorage.setItem('chogan.app.stats', ${JSON.stringify(JSON.stringify(o.stats))});` : ''}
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
    var sel = function () { return all('.sd-cell').findIndex(function (c) { return c.classList.contains('sd-cell--sel'); }); };
    var pencil = function () { return tool('Notes').getAttribute('aria-pressed'); };
    var toasts = function () { return all('.ch-toast').map(function (t) { return t.textContent; }).join('|'); };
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
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-2027-root-')), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-2027-'));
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
    testSudoku2027Texts() {
      head('Sudoku: last entry and history are written in every language (#2027, #2016)');
      const html = fs.readFileSync(path.join(ROOT, PAGE), 'utf8');
      const missing = LOCALE_CODES.filter((l) => {
        const block = (html.match(new RegExp('\\n      ' + l + ': \\{\\n[\\s\\S]*?\\n      \\}')) || [''])[0];
        return !['history', 'hSolved', 'hAvg'].every((k) => new RegExp('[ ,]' + k + ": '[^']+'").test(block)) ||
          !/hEarlier: '[^']*\{n\}[^']*'/.test(block) || !/lastEntry: '(?=[^']*\{v\})(?=[^']*\{r\})(?=[^']*\{c\})[^']+'/.test(block);
      });
      ok(LOCALE_CODES.length >= 14 && !missing.length, 'every language has the new strings' + (missing.length ? '; missing: ' + missing.join(' ') : ''));
    },

    async testSudoku2027LastEntry() {
      head('Sudoku: the last entry comes back on resume and with a snapshot (#2027)');
      await withPage(async (play) => {
        // 40, 41 and 80 are open; 40 and 41 take different digits
        const s = game([40, 41, 80]);
        const v40 = solution[40], v41 = solution[41];
        let o = await play({ s }, `
          cell(40).click(); pad(${v40}).click(); await tick();
          cell(41).click(); pad(${v41}).click(); await tick();
          out.last = saved().s.last || null;
          tool('Undo').click(); await tick(); out.undone = saved().s.last || null;
          cell(41).click(); tool('Erase').click(); await tick();
          cell(80).click(); tool('Notes').click(); pad(${v40}).click(); await tick();
          out.note = saved().s.last || null; out.session = saved().s;`);
        ok(o.last && o.last.c === 41 && o.last.v === v41, 'the save holds the last digit and its cell (' + JSON.stringify(o.last) + ')');
        ok(o.undone && o.undone.c === 40 && o.undone.v === v40, 'undo brings back the entry before it (' + JSON.stringify(o.undone) + ')');
        ok(o.note && o.note.c === 80 && o.note.v === v40 && o.note.note === true, 'a note is an entry too (' + JSON.stringify(o.note) + ')');
        o = await play({ s: o.session || s }, `
          out.sel = sel(); out.marked = marked(); out.pencil = pencil(); out.toast = toasts(); out.pressed = pad(${v40}).getAttribute('aria-pressed');
          cell(0).click(); await tick(); out.after = marked();`);
        ok(o.sel === 80, 'resuming selects the cell of the last entry (' + o.sel + ')');
        ok(o.marked === String(v40) && o.pressed === 'true', 'and lights its digit, in the note and on the pad (' + o.marked + ', ' + o.pressed + ')');
        ok(o.pencil === 'true', 'the pencil is on again after a note (' + o.pencil + ')');
        ok(/row 9, column 9/.test(o.toast) && o.toast.indexOf(String(v40)) >= 0, 'and says the digit and cell in words (' + o.toast + ')');
        ok(o.after === '', 'the next choice replaces it (' + o.after + ')');

        o = await play({ s }, `
          cell(40).click(); pad(${v40}).click(); await tick();
          tool('Snapshots').click(); await tick(150);
          all('.ch-scrim .ch-modal__actions button')[0].click(); await tick();
          out.mini = all('.sd-mini__last').length; out.stored = (saved().s.snaps[0] || {}).last || null;
          await close();
          cell(41).click(); pad(${v41}).click(); await tick();
          tool('Snapshots').click(); await tick(150);
          all('.sd-snap .ch-btn--primary')[0].click(); await tick(300);
          out.sel = sel(); out.marked = lit(); out.toast = toasts();`);
        ok(o.mini === 1 && o.stored && o.stored.c === 40, 'a snapshot keeps its last entry and frames it in the picture (' + o.mini + ', ' + JSON.stringify(o.stored) + ')');
        ok(o.sel === 40 && o.marked === String(v40), 'restoring it selects that cell and digit (' + o.sel + ', ' + o.marked + ')');
        ok(/row 5, column 5/.test(o.toast || ''), 'and says where (' + o.toast + ')');

        // a save from before this change
        o = await play({ s }, `out.sel = sel(); out.marked = marked(); out.cells = all('.sd-cell').length;`);
        ok(o.cells === 81 && o.sel === -1 && o.marked === '', 'an older save loads with nothing selected (' + o.sel + ')');
      });
    },

    async testSudoku2027PadDigit() {
      head('Sudoku: a pad digit with nowhere to go lights its notes (#2027)');
      await withPage(async (play) => {
        const notes = lists(); notes[40] = [3, 8];
        const s = game([40, solution.lastIndexOf(3), solution.lastIndexOf(8)], { notes });
        const o = await play({ s }, `
          pad(3).click(); await tick(); out.none = marked() + '/' + lit();
          pad(8).click(); await tick(); out.moved = marked();
          pad(8).click(); await tick(); out.off = marked();
          cell(${s.grid.indexOf(8)}).click(); await tick(); pad(3).click(); await tick(); out.given = marked();
          cell(${s.grid.indexOf(8)}).click(); await tick(); out.both = marked() + '/' + lit();
          pad(8).click(); await tick(); out.swap = marked() + '/' + lit();
          out.grid = saved().s.grid.join('');`);
        ok(o.none === '3/3', 'with no cell chosen, 3 lights the 3s and their notes (' + o.none + ')');
        ok(o.moved === '8' && o.off === '', 'another digit moves the light and the same one puts it out (' + o.moved + ', ' + o.off + ')');
        ok(o.given === '3', 'on a given 8, the pad 3 moves the light to the 3s (' + o.given + ')');
        ok(o.grid === s.grid.join(''), 'and nothing was written');
        ok(o.both === '38/38', 'a given tapped after the pad 3 lights both digits (' + o.both + ')');
        ok(o.swap === '8/8', 'and the next pad choice leaves only its own (' + o.swap + ')');
      });
    },

    async testSudoku2027TwoDigits() {
      head('Sudoku: fill run holds one digit and a tapped given adds its own (#2027)');
      await withPage(async (play) => {
        const notes = lists(); notes[40] = [3, 8];
        const s = game([40, solution.lastIndexOf(3), solution.lastIndexOf(8)], { notes });
        const at8 = s.grid.indexOf(8), at3 = s.grid.indexOf(3);
        const o = await play({ s, prefs: { fillRun: true } }, `
          pad(3).click(); await tick(); cell(${at8}).click(); await tick(); out.both = marked() + '/' + lit();
          cell(${at3}).click(); await tick(); out.same = marked();
          cell(${at8}).click(); await tick(); pad(8).click(); await tick(); out.swap = marked() + '/' + lit();`);
        ok(o.both === '38/38', 'holding 3, a tapped 8 lights the 3s, the 8s and both notes (' + o.both + ')');
        ok(o.same === '3', 'the next board digit replaces the 8, the held 3 stays (' + o.same + ')');
        ok(o.swap === '8/8', 'switching the held digit drops the old ones (' + o.swap + ')');
      });
    },

    async testSudoku2016History() {
      head('Sudoku: solved counts, best and average time per difficulty (#2016)');
      await withPage(async (play) => {
        const s = game([40], { elapsed: 90000 });
        // one Easy and one Expert were solved before the history existed
        const stats = { plays: 2, timeMs: 0, days: {}, daily: {}, streak: { count: 0, last: '' }, byGame: { sudoku: { plays: 2, wins: 2, timeMs: 0, best: { 'time-expert': 600000 } } } };
        const o = await play({ s, stats }, `
          cell(40).click(); pad(${solution[40]}).click(); await tick(600);
          out.stored = JSON.parse(localStorage.getItem('chogan.sudoku.history'));
          await close();
          document.querySelector('.sd-gear').click(); await tick(150);
          document.querySelector('.sd-history-open').click(); await tick(300);
          out.tables = all('.sd-history').length;
          out.rows = all('.sd-history tr').map(function (r) { return [].map.call(r.children, function (c) { return c.textContent; }).join(','); });
          out.text = all('.ch-scrim').pop().textContent;
          out.open = all('.ch-scrim').length;`);
        const h = o.stored && o.stored['time-easy'];
        ok(h && h.n === 1 && h.ms >= 90000 && h.ms < 100000, 'a solve adds one and its time (' + JSON.stringify(h) + ')');
        ok(o.tables === 1 && o.open === 1, 'one table (no Killer solved yet) in one dialog (' + o.tables + ', ' + o.open + ')');
        const rows = o.rows || [];
        ok(/^Easy,1,1:3\d,1:3\d$/.test(rows[1] || ''), 'Easy shows one solve, best and average (' + rows[1] + ')');
        ok(rows[2] === 'Medium,0,—,—', 'a level never solved shows zero (' + rows[2] + ')');
        ok(rows[4] === 'Expert,—,10:00,—', 'a best from before shows, its count unknown rather than zero (' + rows[4] + ')');
        ok(/no times kept\): 2/.test(o.text || ''), 'and the earlier solves are mentioned (' + o.text + ')');
      });
    }
  };
};
