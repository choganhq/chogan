'use strict';
// #1594 (Android TV): a remote has arrows and Enter only. Tower Defence took every placement from
// a tap on the canvas, and Spinner lost the focus once the wheel stopped. Each game is loaded in
// real headless Chrome and played with trusted key events alone (the browser's own key input,
// as a remote's), through the games' own code and the core's own D-pad. The result is read back
// from the page and the saved game.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');

  // Seeds the app (welcome and tutorials seen, English), then opens the game as the top page so
  // the key input goes to it, not to a frame
  const HARNESS = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>
var GAME = new URLSearchParams(location.search).get('g');
fetch('/games.json').then(function (r) { return r.json(); }).then(function (d) {
  d.games.forEach(function (g) { localStorage.setItem('chogan.' + g.id + '.tutSeen', 'true'); });
  localStorage.setItem('chogan.app.welcomeSeen', 'true');
  localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
  location.replace('/games/' + GAME + '/index.html');
});
</script>`;

  // What the page says it is focused on: the board, or a control by its class and words
  const WHO = `(function(){var w=window,a=w.document.activeElement;
    if(!a||a===w.document.body)return '-';return a.tagName==='CANVAS'?'canvas':(a.className||'')+'|'+(a.textContent||'').trim().slice(0,14);})()`;
  // Towers on the saved board: the game keeps its state under chogan.tower-defence.*
  const TOWERS = `(function(){var w=window,n=0;
    for(var i=0;i<w.localStorage.length;i++){var v=w.localStorage.getItem(w.localStorage.key(i))||'';
      var m=/"towers":\\[([^\\]]*)\\]/.exec(v);if(m)n=Math.max(n,m[1].split('"r":').length-1);}return n;})()`;
  const SPIN = `[].slice.call(document.querySelectorAll('button')).filter(function(x){return /Spin/.test(x.textContent)})[0]`;

  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_keys.html') { res.setHeader('content-type', 'text/html'); res.end(HARNESS); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Opens a game in headless Chrome and hands play() the key press and page read helpers
  async function withGame(chrome, port, game, play) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'tvboard-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--window-size=1280,720', '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errText = '';
    child.stderr.on('data', (d) => { errText = (errText + d).slice(-400); });
    let ws = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      // a cold Chrome on a fresh CI runner needed more than the old 10 s on two pushes to main (#1594)
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) return { error: 'Chrome did not open its debugging port (stderr: ' + errText.replace(/\s+/g, ' ') + ')' };
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {};
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d); };
      let id = 0;
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true });
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      const code = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13 };
      const key = async (k) => {
        const o = { key: k, code: k, windowsVirtualKeyCode: code[k], text: k === 'Enter' ? '\r' : undefined };
        await send('Input.dispatchKeyEvent', Object.assign({ type: k === 'Enter' ? 'keyDown' : 'rawKeyDown' }, o));
        await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, o));
        await sleep(90);
      };
      // press k until cond() holds, at most max times
      const until = async (k, cond, max) => {
        for (let i = 0; i < max; i++) { if (await cond()) return true; await key(k); }
        return !!(await cond());
      };
      await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/_keys.html?g=' + game });
      for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/') === 0 && document.readyState === 'complete'")); i++) await sleep(100);
      await sleep(900);
      return await play({ key, ev, until, sleep });
    } catch (e) {
      return { error: String((e && e.message) || e) };
    } finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
    }
  }

  async function playTowerDefence(g) {
    const out = {};
    const who = () => g.ev(WHO);
    await g.key('ArrowDown');
    out.cursorOnBoard = (await who()) === 'canvas';
    out.before = await g.ev(TOWERS);
    // right along the board: its edge hands the arrows to the buttons beside it
    out.leftBoard = await g.until('ArrowRight', async () => (await who()) !== 'canvas', 30);
    out.onTower = await g.until('ArrowDown', async () => /td-buy/.test(await who()), 12);
    await g.key('Enter');
    out.armed = !!(await g.ev(`!!document.querySelector('.td-buy[aria-pressed="true"]')`));
    // and back to the board by arrows, no pointer
    out.backOnBoard = await g.until('ArrowLeft', async () => (await who()) === 'canvas', 12);
    // walk over cells and press Enter on each: path cells refuse, grass takes the tower
    const dirs = ['ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'];
    for (let i = 0; i < dirs.length && (await g.ev(TOWERS)) === out.before; i++) {
      await g.key(dirs[i]);
      await g.key('Enter');
    }
    out.after = await g.ev(TOWERS);
    // Start wave, by arrows and Enter
    out.onStart = await g.until('ArrowDown', async () => /Start wave/.test(await who()), 40) ||
      await g.until('ArrowRight', async () => /Start wave/.test(await who()), 40);
    if (out.onStart) await g.key('Enter');
    await g.sleep(400);
    out.focusAfterStart = await g.ev(`!!document.activeElement&&document.activeElement.tagName==='BUTTON'&&!document.activeElement.disabled`);
    out.waveRunning = !!(await g.ev(`[].some.call(document.querySelectorAll('button'),function(b){return /^Wave \\d/.test(b.textContent)&&b.disabled})`));
    return out;
  }

  async function playSpinner(g) {
    const out = {};
    const spinOn = () => g.ev(`(function(){var b=${SPIN};return !!b&&document.activeElement===b})()`);
    out.onSpin = await g.until('ArrowDown', spinOn, 8);
    await g.key('Enter');
    out.spinning = !!(await g.ev(`${SPIN}.disabled`));
    for (let i = 0; i < 80 && (await g.ev(`${SPIN}.disabled`)); i++) await g.sleep(200);
    out.stopped = !(await g.ev(`${SPIN}.disabled`));
    out.focusAfter = await spinOn();
    out.ringAfter = await g.ev(`${SPIN}.classList.contains('ch-kbfocus')`);
    // a second spin by Enter alone, no arrow in between
    await g.key('Enter');
    out.spinAgain = !!(await g.ev(`${SPIN}.disabled`));
    return out;
  }

  return {
    async testTvBoardKeys() {
      head('Tower Defence and Spinner play with arrows and Enter alone (#1594)');
      const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
      ok(!!chrome, 'Chrome is available to drive the games by keys');
      if (!chrome) return;
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tvboard-root-'));
      for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
      const srv = await serve(root);
      try {
        const port = srv.address().port;
        const td = await withGame(chrome, port, 'tower-defence', playTowerDefence);
        if (process.env.TVDBG) console.log(JSON.stringify(td));
        ok(!td.error, 'Tower Defence ran under keys without an error' + (td.error ? ': ' + td.error : ''));
        ok(td.cursorOnBoard === true, 'the first arrow puts the cursor on the board');
        ok(td.leftBoard === true && td.onTower === true, 'arrows lead from the board to the tower buttons');
        ok(td.armed === true, 'Enter on a tower button arms it');
        ok(td.backOnBoard === true, 'arrows lead back to the board');
        ok(td.before === 0 && td.after === 1, 'Enter on a board cell builds the armed tower (towers ' + td.before + ' -> ' + td.after + ')');
        ok(td.onStart === true && td.waveRunning === true, 'arrows and Enter start the wave');
        ok(td.focusAfterStart === true, 'the focus stays on a live button after Start wave');

        const sp = await withGame(chrome, port, 'spinner', playSpinner);
        if (process.env.TVDBG) console.log(JSON.stringify(sp));
        ok(!sp.error, 'Spinner ran under keys without an error' + (sp.error ? ': ' + sp.error : ''));
        ok(sp.onSpin === true && sp.spinning === true, 'Enter on Spin starts the wheel');
        ok(sp.stopped === true, 'the wheel stops');
        ok(sp.focusAfter === true, 'Spin keeps the focus after the wheel stops');
        ok(sp.ringAfter === true, 'Spin keeps its focus ring after the wheel stops');
        ok(sp.spinAgain === true, 'a second Enter spins again without another arrow');
      } finally {
        srv.close();
        fs.rmSync(root, { recursive: true, force: true });
      }
    },
  };
};
