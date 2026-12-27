'use strict';
// #1885: pinned games could not be reordered. Loaded in real headless Chrome with three
// pinned games: Alt+arrow on a focused pin and the long-press menu move it, the order is
// saved in the same `pinned` list, and it is still there after a reload. English and Persian
// (right to left, where left and right swap).
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') {
        res.setHeader('content-type', 'text/html');
        res.end(`<!doctype html><meta charset="utf-8"><body><script>
var q = new URLSearchParams(location.search);
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: q.get('lang'), theme: 'light', sfx: false, music: false, haptics: false, pinHint: true, pinned: ['chess', 'sudoku', 'minesweeper'] }));
location.replace('/index.html');
</script>`);
        return;
      }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const ORDER = `Array.prototype.map.call(document.querySelectorAll('[data-pin]'), function (n) { return n.getAttribute('data-pin'); }).join(',')`;
  const SAVED = `JSON.parse(localStorage.getItem('chogan.app.settings')).pinned.join(',')`;

  async function run(chrome, port) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-1885-'));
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
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      const waitFor = async (expr) => { for (let i = 0; i < 100; i++) { if (await ev(expr)) return true; await sleep(100); } return false; };
      const altKey = async (key) => {
        const code = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key];
        for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, modifiers: 1 });
        await sleep(250);
      };
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: false });
      const out = {};
      for (const lang of ['en', 'fa']) {
        const r = out[lang] = {};
        await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html?lang=' + lang });
        r.loaded = await waitFor(`document.querySelectorAll('[data-pin]').length === 3`);
        if (!r.loaded) continue;
        r.start = await ev(ORDER);
        // the core: a move among shown games, saved as the same plain list
        r.coreMove = await ev(`Chogan.pins.move('chess', 1, function () { return true; }) + ':' + Chogan.pins.list().join(',')`);
        await ev(`Chogan.pins.move('chess', -1, function () { return true; })`);
        r.coreEnd = await ev(`Chogan.pins.move('chess', -1) + ':' + Chogan.pins.list().join(',')`);
        // keyboard: the first pin moves one place later. In English that is Alt+Right; in
        // right-to-left it is Alt+Left (later sits on the left); Alt+Down is the same in both
        await ev(`document.querySelector('[data-pin="chess"]').focus()`);
        await altKey(lang === 'fa' ? 'ArrowLeft' : 'ArrowRight');
        r.afterRight = await ev(ORDER); r.savedRight = await ev(SAVED);
        r.focusKept = await ev(`document.activeElement && document.activeElement.getAttribute('data-pin')`);
        await altKey('ArrowDown');
        r.afterDown = await ev(ORDER);
        await altKey('ArrowUp'); await altKey('ArrowUp');
        r.afterUp = await ev(ORDER);
        await ev(`document.querySelector('[data-pin="minesweeper"]').focus()`);
        await altKey('ArrowUp');
        r.afterEdge = await ev(ORDER);
        // the long-press menu (the context menu is its desktop twin): move the last one (sudoku) earlier
        await ev(`document.querySelector('[data-pin="${r.afterEdge.split(',')[2]}"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
        r.menuLabels = await ev(`Array.prototype.map.call(document.querySelectorAll('.ch-modal__actions button'), function (b) { return b.textContent; }).join('|')`);
        r.menuMove = await ev(`(function () { var b = document.querySelectorAll('.ch-modal__actions button'); b[b.length - 1] && 0; var t = Chogan.t('pinEarlier'); var hit = Array.prototype.filter.call(b, function (x) { return x.textContent === t; })[0]; if (!hit) return false; hit.click(); return true; })()`);
        await sleep(400);
        r.afterMenu = await ev(ORDER); r.savedMenu = await ev(SAVED);
        r.menuReopened = await ev(`!!document.querySelector('.ch-modal')`);
        // reload: the order is the saved one
        await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/index.html' });
        await sleep(300);
        r.reloaded = await waitFor(`document.querySelectorAll('[data-pin]').length === 3`) ? await ev(ORDER) : null;
        r.langKept = await ev(`document.documentElement.lang`);
      }
      return { out };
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
    async testPinsReorder1885() {
      head('Menu: pinned games can be reordered (#1885)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available');
      if (!chrome) return;
      // every language has the two labels (the guard of testFiles checks the keys line up too)
      const html = fs.readFileSync(path.join(ROOT, 'www', 'index.html'), 'utf8');
      ok((html.match(/pinEarlier: '/g) || []).length === 14 && (html.match(/pinLater: '/g) || []).length === 14, 'pinEarlier and pinLater exist in all 14 languages');
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-1885-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        const r = await run(chrome, srv.address().port);
        ok(!r.error, 'the menu opened in Chrome' + (r.error ? ': ' + r.error : ''));
        if (r.error) return;
        for (const lang of ['en', 'fa']) {
          const o = r.out[lang];
          ok(o.loaded && o.start === 'chess,sudoku,minesweeper', lang + ': the three pins show in their saved order (' + o.start + ')');
          if (!o.loaded) continue;
          ok(o.coreMove === '1:sudoku,chess,minesweeper', lang + ': Chogan.pins.move steps one place and saves a plain list (' + o.coreMove + ')');
          ok(o.coreEnd === '-1:chess,sudoku,minesweeper', lang + ': a move past the start does nothing (' + o.coreEnd + ')');
          ok(o.afterRight === 'sudoku,chess,minesweeper' && o.savedRight === 'sudoku,chess,minesweeper', lang + ': Alt+arrow toward the end moves the pin later and saves it (' + o.afterRight + ' / ' + o.savedRight + ')');
          ok(o.focusKept === 'chess', lang + ': the moved card keeps the keyboard focus (' + o.focusKept + ')');
          ok(o.afterDown === 'sudoku,minesweeper,chess', lang + ': Alt+Down moves it one later (' + o.afterDown + ')');
          ok(o.afterUp === 'chess,sudoku,minesweeper', lang + ': Alt+Up twice moves it back to the top (' + o.afterUp + ')');
          ok(o.afterEdge === 'chess,minesweeper,sudoku', lang + ': Alt+Up on the last pin moves it earlier (' + o.afterEdge + ')');
          ok(/\|/.test(o.menuLabels) && o.menuMove === true, lang + ': the hold menu offers the move (' + o.menuLabels + ')');
          ok(o.afterMenu === 'chess,sudoku,minesweeper' && o.savedMenu === 'chess,sudoku,minesweeper', lang + ': the menu move changes and saves the order (' + o.afterMenu + ')');
          ok(o.menuReopened === true, lang + ': the menu reopens so the pin can move again');
          ok(o.reloaded === 'chess,sudoku,minesweeper', lang + ': after a reload the order is the saved one (' + o.reloaded + ')');
        }
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
