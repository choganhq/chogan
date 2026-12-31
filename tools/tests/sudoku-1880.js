'use strict';
// #1880: Sudoku gets two options (buttons in the tool row since #1960). "Fill run" keeps a pad digit selected so each
// tap on a cell writes it; "Snapshots" saves the board any number of times and restores any of
// them. The page is loaded in real headless Chrome and driven through its buttons, then read back
// from the cells and from the saved game, never from timers.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT, LOCALE_CODES } = T;
  const http = require('http');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/sudoku/index.html'), 'utf8');
  const KEYS = ['fillRun', 'fillRunHint', 'snapshots', 'snapSave', 'snapSaved', 'snapRestored', 'snapRestoredSub', 'snapNone', 'snapDel', 'snapRestore'];
  const seed = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.sudoku.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/sudoku/index.html');
</script>`;
  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seed()); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Everything the page does is in one expression run inside it; it returns plain data.
  const SCRIPT = `(async function () {
    var out = {}, tick = function () { return new Promise(function (r) { setTimeout(r, 30); }); };
    var cells = function () { return [].slice.call(document.querySelectorAll('.sd-cell')); };
    var pads = function () { return [].slice.call(document.querySelectorAll('.sd-num')); };
    var empties = function () { return cells().filter(function (c) { return !c.classList.contains('sd-cell--given') && !c.textContent.trim().replace(/[1-9]/g, '') && !/[1-9]/.test(c.textContent); }); };
    var txt = function (c) { return c.textContent.trim(); };
    var save = function () { return JSON.parse(localStorage.getItem('chogan.sudoku.session') || 'null'); };
    var tool = function (name) { return [].slice.call(document.querySelectorAll('.sd-tool')).filter(function (b) { return b.textContent.indexOf(name) === 0; })[0]; };
    var openSnaps = async function () { var t = tool('Snapshots'); if (t) t.click(); await tick(); };
    var restores = function () { return [].slice.call(document.querySelectorAll('.ch-scrim button')).filter(function (b) { return b.textContent === 'Restore'; }); };
    var btn = function (label) { return [].slice.call(document.querySelectorAll('.ch-scrim button')).filter(function (b) { return b.textContent.indexOf(label) === 0; })[0]; };
    var done = async function () { var s = document.querySelectorAll('.ch-scrim'); var b = s[s.length - 1].querySelectorAll('.ch-modal__actions button'); b[b.length - 1].click(); await tick(); await tick(); await tick(); };

    // --- Fill run is off until switched on: a pad tap writes into the selected cell as before
    var e0 = empties(); e0[0].click(); await tick();
    pads()[4].click(); await tick();
    out.offWrites = txt(e0[0]) === '5';
    out.offPressed = pads()[4].getAttribute('aria-pressed');
    e0[0].click(); await tick();

    // --- switch it on with its button in the tool row
    var fr = tool('Fill run');
    out.hasFillButton = !!fr;
    if (fr) { fr.click(); await tick(); }
    out.prefOn = (JSON.parse(localStorage.getItem('chogan.sudoku.prefs') || '{}')).fillRun === true;

    // --- a digit stays selected: three taps on three empty cells write the same digit
    var es = empties();
    pads()[6].click(); await tick();                      // digit 7
    out.pressed = pads()[6].getAttribute('aria-pressed');
    var tgt = es.filter(function (c) { return true; }).slice(1, 4);
    for (var i = 0; i < tgt.length; i++) { tgt[i].click(); await tick(); }
    out.filled = tgt.map(txt);
    out.stillPressed = pads()[6].getAttribute('aria-pressed');
    // the board before the snapshot's last input: what undo must show after a restore (#2067)
    var preInput = cells().map(txt).join('|');
    // a second tap on a cell that already holds it clears it
    tgt[0].click(); await tick();
    out.cleared = txt(tgt[0]) === '';
    // a given cell is selected but never written
    var g = cells().filter(function (c) { return c.classList.contains('sd-cell--given'); })[0];
    var gt = txt(g); g.click(); await tick();
    out.givenKept = txt(g) === gt;
    // tapping the digit again turns it off: the next cell tap writes nothing
    pads()[6].click(); await tick();
    out.offAgain = pads()[6].getAttribute('aria-pressed');
    tgt[0].click(); await tick();
    out.noWriteAfterOff = txt(tgt[0]) === '';

    // --- snapshots: save, change, save again, restore the first
    var before = cells().map(txt).join('|'), mistakesBefore = save() && save().s.mistakes;
    await openSnaps();
    out.hasSave = !!btn('Save');
    out.emptyFirst = restores().length === 0 && /No snapshots yet/.test(document.querySelector('.ch-scrim').textContent);
    if (btn('Save')) btn('Save').click(); await tick();
    out.listedAtOnce = restores().length === 1 && !/No snapshots yet/.test(document.querySelector('.ch-scrim').textContent);
    await done();
    pads()[6].click(); await tick();                       // fill run on again
    var more = empties().slice(0, 4);
    for (var j = 0; j < more.length; j++) { more[j].click(); await tick(); }
    var mid = cells().map(txt).join('|');
    out.changed = mid !== before;
    await openSnaps();
    btn('Save').click(); await tick(); btn('Save').click(); await tick(); btn('Save').click(); await tick();
    await done();
    out.savedCount = save() && save().s.snaps && save().s.snaps.length;
    out.numbers = save() && save().s.snaps && save().s.snaps.map(function (x) { return x.n; });
    // open the list and restore the oldest (last row, newest first)
    await openSnaps();
    var restoreBtns = restores();
    out.listRows = restoreBtns.length;
    var undoAtSave = save().s.snaps[0].undo;
    undoAtSave = undoAtSave ? Math.min(undoAtSave.length, 10) : -1;
    restoreBtns[restoreBtns.length - 1].click(); await new Promise(function (r) { setTimeout(r, 300); });
    out.restored = cells().map(txt).join('|') === before;
    out.dialogsClosed = document.querySelectorAll('.ch-scrim').length === 0;
    var sv = save().s;
    out.historyBack = sv.undo.length === undoAtSave && (sv.redo || []).length === 1;
    out.mistakesBack = sv.mistakes === mistakesBefore;
    out.hintsKept = sv.hints === 0;
    out.snapsKept = sv.snaps.length === 4;
    var same = function (b) { return cells().map(txt).join('|') === b; };
    var undoBtn = document.querySelector('.sd-tool:nth-child(3)'), redoBtn = document.querySelector('.sd-redo');
    // #2067: undo steps back before the last input of the snapshot, not to the board left behind
    undoBtn.click(); await tick();
    out.undoBeforeInput = preInput !== before && same(preInput);
    if (redoBtn) { redoBtn.click(); await tick(); }
    out.redoBrings = same(before);
    if (redoBtn) { redoBtn.click(); await tick(); }
    out.redoReachesLater = same(mid);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true })); await tick();
    out.redoKey = same(before);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', code: 'KeyY', ctrlKey: true })); await tick();
    out.redoKey = out.redoKey && same(mid);
    undoBtn.click(); await tick();
    empties()[0].click(); await tick(); pads()[0].click(); await tick();
    out.newMoveDropsRedo = (save().s.redo || []).length === 0;
    // the undone cell is still selected and empty again (a cell tap would fill it: a digit is held)
    undoBtn.click(); await tick();
    document.querySelector('.sd-tool:nth-child(2)').click(); await tick();
    out.emptyEraseKeepsRedo = (save().s.redo || []).length === 1;
    // two restores with no move between: the board left before the first one is still there
    empties()[empties().length - 1].click(); await tick();   // a move of its own, so the board to keep is no snapshot
    var kept = cells().map(txt).join('|');
    for (var k = 0; k < 2; k++) { await openSnaps(); restores()[restores().length - 1].click(); await tick(); }
    for (k = 0; k < 2; k++) { redoBtn.click(); await tick(); }
    out.twoRestores = same(kept) && kept !== before;
    // delete one from the list
    await openSnaps();
    var dels = [].slice.call(document.querySelectorAll('.ch-scrim button[aria-label=Delete]'));
    dels[0].click(); await tick();
    out.afterDelete = save().s.snaps.length;
    return out;
  })()`;

  async function run(chrome, port) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-1880-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let ws = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) return { error: 'Chrome did not open its debugging port' };
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {}; let id = 0;
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d); };
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.result && r.result.exceptionDetails) return { __error: JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails.text) };
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html' });
      for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/sudoku/') === 0 && document.readyState === 'complete' && document.querySelectorAll('.sd-cell').length === 81")); i++) await sleep(100);
      await sleep(300);
      return { out: await ev(SCRIPT) };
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
    testSudoku1880Strings() {
      head('Sudoku: Fill run and Snapshots strings in every language (#1880)');
      ok(LOCALE_CODES.length >= 14, 'the language list is read (' + LOCALE_CODES.length + ')');
      for (const lang of LOCALE_CODES) {
        const m = html.match(new RegExp('\\n      ' + lang + ': \\{\\n([\\s\\S]*?)\\n      \\}'));
        const block = m ? m[1] : '';
        const missing = KEYS.filter((k) => !new RegExp('\\b' + k + ": '[^']+'").test(block));
        ok(!!m && !missing.length, lang + ' has every new Sudoku string' + (missing.length ? ' (missing ' + missing.join(', ') + ')' : ''));
      }
    },
    async testSudoku1880Play() {
      head('Sudoku: Fill run and Snapshots, played in Chrome (#1880)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to play the page');
      if (!chrome) return;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sudoku-1880-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        const r = await run(chrome, srv.address().port);
        ok(!r.error, 'the page ran to the end' + (r.error ? ': ' + r.error : ''));
        const o = r.out;
        ok(!!o && !o.__error, 'the driver script finished' + (o && o.__error ? ': ' + o.__error : ''));
        if (!o || o.__error) return;
        ok(o.offWrites === true && o.offPressed === null, 'with the option off a pad tap writes the digit as before and nothing stays pressed');
        ok(o.hasFillButton === true, 'the tool row has a Fill run button');
        ok(o.prefOn === true, 'switching it on is saved in the prefs');
        ok(o.pressed === 'true', 'tapping a pad digit leaves it pressed');
        ok(JSON.stringify(o.filled) === '["7","7","7"]', 'three taps on three cells write the same digit (' + JSON.stringify(o.filled) + ')');
        ok(o.stillPressed === 'true', 'the digit is still selected after the taps');
        ok(o.cleared === true, 'a second tap on a cell that holds the digit clears it');
        ok(o.givenKept === true, 'a given cell is never written');
        ok(o.offAgain === null && o.noWriteAfterOff === true, 'tapping the digit again turns the run off and cells stop being written');
        ok(o.hasSave === true, 'the Snapshots button opens a dialog with Save');
        ok(o.emptyFirst === true && o.listedAtOnce === true, 'the list says it is empty, and a saved snapshot shows in it at once');
        ok(o.changed === true, 'the board changed between the snapshots');
        ok(o.savedCount === 4 && JSON.stringify(o.numbers) === '[1,2,3,4]', 'four snapshots are kept in the save, numbered in order (' + JSON.stringify(o.numbers) + ')');
        ok(o.listRows === 4, 'the list shows every snapshot (' + o.listRows + ')');
        ok(o.restored === true, 'restoring the first snapshot brings its board back, cell by cell');
        ok(o.dialogsClosed === true, 'restoring closes the dialogs');
        ok(o.historyBack === true, 'a restore brings back the snapshot\'s undo history, with the board left behind on redo');
        ok(o.mistakesBack === true && o.hintsKept === true, 'the mistake count comes back as with undo, and hints stay as they were');
        ok(o.snapsKept === true, 'the other snapshots are kept after a restore');
        ok(o.undoBeforeInput === true, 'undo after a restore shows the board before the last input of the snapshot (#2067)');
        ok(o.redoBrings === true && o.redoReachesLater === true, 'redo returns to the snapshot, then to the board left behind');
        ok(o.redoKey === true, 'Ctrl+Z and Ctrl+Y do the same');
        ok(o.newMoveDropsRedo === true, 'a new move drops what could be redone');
        ok(o.twoRestores === true, 'two restores in a row keep the board left before the first (#2067)');
        ok(o.emptyEraseKeepsRedo === true, 'erasing an empty cell is not a move, so redo is kept');
        ok(o.afterDelete === 3, 'deleting a snapshot removes it from the save (' + o.afterDelete + ')');
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
