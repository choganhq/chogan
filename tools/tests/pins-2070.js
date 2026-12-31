'use strict';
// #2070: with twenty games pinned the catalogue was far down the page. The pinned section now
// shows two rows (at least four) and a button for the rest. Driven in real headless Chrome.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const vm = require('vm');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') {
        res.setHeader('content-type', 'text/html');
        res.end(`<!doctype html><meta charset="utf-8"><body><script>
var q = new URLSearchParams(location.search);
var pins = ['chess', 'sudoku', 'minesweeper', 'tower-defence', 'dots', 'nonogram', 'mancala', 'freecell', 'peg', 'reversi'].slice(0, +q.get('n'));
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: q.get('lang'), theme: 'light', sfx: false, music: false, haptics: false, pinHint: true, pinned: pins, gameView: q.get('view') || 'grid' }));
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
  async function run(chrome, port) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-2070-'));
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
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 500, deviceScaleFactor: 1, mobile: false });
      const STATE = `(function () { var b = document.querySelector('.ch-pins__more'), c = [].slice.call(document.querySelectorAll('.ch-section--pinned [data-pin]'));
        return c.filter(function (x) { return x.getClientRects().length; }).length + '/' + c.length + ' ' + (b && b.getClientRects().length ? b.textContent : '-'); })()`;
      const open = async (q, n) => { await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_seed.html?lang=en&' + q });
        await waitFor(`location.pathname === '/index.html' && document.querySelectorAll('[data-pin]').length === ${n}`); return ev(STATE); };
      const press = async () => { await ev(`document.querySelector('.ch-pins__more') && document.querySelector('.ch-pins__more').click()`); await sleep(150); return ev(STATE); };
      const out = {};
      out.few = await open('n=6', 6);
      out.folded = await open('n=10', 10);
      out.opened = await press();
      await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/index.html' }); await sleep(300);
      await waitFor(`document.querySelectorAll('[data-pin]').length === 10`);
      out.reloaded = await ev(STATE);
      await ev(`document.querySelector('.ch-pins__more').scrollIntoView({ block: 'start' })`);
      out.closed = await press();
      out.seen = await ev(`document.querySelector('.ch-pins__more').getBoundingClientRect().top >= 0`);
      // Alt+Down takes the last card that shows past the fold: the section opens and keeps the focus
      await ev(`document.querySelector('[data-pin="nonogram"]').focus()`);
      for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40, modifiers: 1 });
      await sleep(300);
      out.moved = await ev(STATE);
      out.focus = await ev(`document.activeElement && document.activeElement.getAttribute('data-pin')`);
      out.list = await open('n=10&view=list', 10);
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      await sleep(400);
      out.wide = await open('n=10', 10);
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
    async testPinsCollapse2070() {
      head('Menu: many pinned games fold to two rows (#2070)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available');
      if (!chrome) return;
      const core = fs.readFileSync(path.join(ROOT, 'www', 'lib', 'chogan.js'), 'utf8');
      const sb = { Chogan: { hidden: { list: () => [] } }, state: { settings: { pinned: ['chess', 'sudoku'], hidden: [] } }, appStore: { set() {} } };
      vm.runInNewContext(core.slice(core.indexOf('  Chogan.pins = {'), core.indexOf('  Chogan.hidden = {')), sb);
      sb.Chogan.pins.toggle('dots');
      ok(sb.state.settings.pinned.join() === 'dots,chess,sudoku', 'a new pin goes first (' + sb.state.settings.pinned.join() + ')');
      const html = fs.readFileSync(path.join(ROOT, 'www', 'index.html'), 'utf8');
      ok((html.match(/pinsAll: '/g) || []).length === 14 && (html.match(/pinsLess: '/g) || []).length === 14, 'both button labels exist in all 14 languages');
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-2070-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        const r = await run(chrome, srv.address().port);
        ok(!r.error, 'the menu opened in Chrome' + (r.error ? ': ' + r.error : ''));
        if (r.error) return;
        const o = r.out;
        ok(o.few === '6/6 -', 'two rows of pins need no button (' + o.few + ')');
        ok(o.folded === '6/10 All (10)', 'ten pins show two rows and the count (' + o.folded + ')');
        ok(o.opened === '10/10 Show less', 'the button shows them all (' + o.opened + ')');
        ok(o.reloaded === '10/10 Show less', 'and that choice is kept (' + o.reloaded + ')');
        ok(o.closed === '6/10 All (10)', 'the same button folds them again (' + o.closed + ')');
        ok(o.seen === true, 'and the button is still on screen after folding');
        ok(o.moved === '10/10 Show less' && o.focus === 'nonogram', 'a move past the fold opens the section and keeps the focus (' + o.moved + ', ' + o.focus + ')');
        ok(o.list === '4/10 All (10)', 'the list view shows four (' + o.list + ')');
        ok(/^10\/10 -$/.test(o.wide), 'a wide window has room for all ten in two rows (' + o.wide + ')');
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  };
};
