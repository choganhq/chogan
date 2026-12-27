'use strict';
// #1564, #1623: 8-Ball and Snooker overrode .ch-gamemain with `padding-block`, which also reset
// the core's bottom padding that held --safe-b. In the Android app, drawn edge to edge, the
// power bar and the buttons then sat under the 3-button navigation bar (Android 16, Redmi Note
// 10 Pro). #1564 patched the two games; any other game restyling that padding would lose the
// inset again. The navigation bar's room now lives on .ch-gameroot, which no game styles, so a
// game's own padding cannot drop it. The browser half loads games in headless Chrome with the
// app's ChoganBars bridge faked to report a bottom bar and reads the controls' boxes back.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  const http = require('http');
  const BAR = 48; // CSS px of a 3-button navigation bar, about what Android reports

  function testGamemainSafeBottom() {
    head('The navigation bar\'s room is kept by the game root, not by each game (#1564, #1623)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const root = (css.match(/\n\.ch-gameroot \{[^}]*\}/) || [''])[0];
    const main = (css.match(/\n\.ch-gamemain \{[^}]*padding[^}]*\}/) || [''])[0];
    ok(/padding-bottom: var\(--safe-b\);/.test(root), 'the game root pads its bottom by --safe-b');
    ok(main.length > 0 && !/--safe-b/.test(main), 'the core\'s .ch-gamemain padding leaves --safe-b to the root');
    const dir = path.join(ROOT, 'www/games');
    let read = 0;
    const bad = [];
    for (const id of fs.readdirSync(dir)) {
      const f = path.join(dir, id, 'index.html');
      if (!fs.existsSync(f)) continue;
      read++;
      const html = fs.readFileSync(f, 'utf8');
      // a game that styles the root itself could take the room away again
      if (/\.ch-gameroot\s*\{/.test(html)) bad.push(id + ' styles .ch-gameroot');
      // and one that adds --safe-b to the game area leaves the room twice
      for (const r of html.match(/(^|[\s}])\.ch-gamemain\s*\{[^}]*\}/g) || []) {
        if (/--safe-b/.test(r)) bad.push(id + ' adds --safe-b to .ch-gamemain');
      }
    }
    ok(read >= 30, 'every game page was read (' + read + ')');
    ok(bad.length === 0, 'no game styles the root or doubles the inset (' + (bad.join(' | ') || 'none') + ')');
  }

  const serve = (root) => new Promise((resolve) => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Every visible control on the page, with how far its box reaches into the bar
  const MEASURE = `(function(){var H=innerHeight,n=0,worst=-1e9,who='',sel='button,a[href],input,select,[role=button]';
    [].forEach.call(document.querySelectorAll(sel),function(e){var s=getComputedStyle(e);
      if(s.display==='none'||s.visibility==='hidden')return;var r=e.getBoundingClientRect();
      if(r.width<2||r.height<2||r.bottom<=0||r.top>=H)return;n++;
      var over=r.bottom-(H-${BAR});if(over>worst){worst=over;who=(e.getAttribute('aria-label')||e.textContent||e.className).trim().slice(0,24);}});
    return {n:n,worst:Math.round(worst),who:who,edge:document.documentElement.classList.contains('ch-edge'),
      rootPad:parseFloat(getComputedStyle(document.querySelector('.ch-gameroot')||document.body).paddingBottom)};})()`;

  async function measure(chrome, port, pages) {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'navbar-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--window-size=412,915', '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errText = '';
    child.stderr.on('data', (d) => { errText = (errText + d).slice(-400); });
    let ws = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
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
      // without Page.enable the script below is never added to new documents
      await send('Page.enable', {});
      await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
      // The app's bridge as BarsBridge.java hands it to early.js: top right bottom left, then the
      // buttons' height. Tutorials are marked seen so the game's own controls are measured.
      const ids = JSON.stringify(pages.map((p) => p.game));
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.ChoganBars = { insets: function () { return '24 0 ${BAR} 0 ${BAR}'; }, isImmersive: function () { return false; },
          setDark: function () {}, setKeepAwake: function () {}, setImmersive: function () {} };
        try { ${ids}.forEach(function (g) { localStorage.setItem('chogan.' + g + '.tutSeen', 'true'); });
          localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false })); } catch (e) {}
        // a game that restyles the game area's padding, as 8-Ball did: its CSS comes after the core's
        if (/[?&]restyle=1/.test(location.search)) document.addEventListener('DOMContentLoaded', function () {
          var s = document.createElement('style'); s.textContent = '.ch-gamemain { padding: 6px; }'; document.head.appendChild(s); });` });
      const out = [];
      for (const p of pages) {
        await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/games/' + p.game + '/index.html' + (p.restyle ? '?restyle=1' : '') });
        for (let i = 0; i < 100 && !(await ev("document.readyState === 'complete' && !!document.querySelector('.ch-gamemain')")); i++) await sleep(100);
        await sleep(700);
        out.push(Object.assign({}, p, await ev(MEASURE)));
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

  async function testNavBarRoomInChrome() {
    head('With a 3-button navigation bar, no game control sits under it (#1623)');
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available to lay the games out');
    if (!chrome) return;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'navbar-root-'));
    for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
    const srv = await serve(root);
    try {
      // the reported games as shipped, then three games whose own CSS resets the padding
      const pages = [{ game: 'eightball' }, { game: 'snooker' },
        { game: 'eightball', restyle: true }, { game: 'snooker', restyle: true }, { game: 'tower-defence', restyle: true }];
      const r = await measure(chrome, srv.address().port, pages);
      ok(!r.error, 'the games were laid out in Chrome' + (r.error ? ': ' + r.error : ''));
      const got = r.out || [];
      ok(got.length === pages.length, 'every page was measured (' + got.length + ' of ' + pages.length + ')');
      for (const g of got) {
        const name = g.game + (g.restyle ? ' with its padding restyled' : '');
        ok(g.edge === true && g.n > 0, name + ': the fake bridge took and controls were found (' + g.n + ')');
        ok(g.worst <= 0, name + ': every control stays above the bar (lowest "' + g.who + '" ' + (g.worst > 0 ? g.worst + ' px into it' : 'clear by ' + -g.worst + ' px') + ')');
      }
    } finally {
      srv.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  return { testGamemainSafeBottom, testNavBarRoomInChrome };
};
