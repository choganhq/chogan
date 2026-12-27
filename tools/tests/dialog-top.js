'use strict';
// #1649: tall dialogs (the help of Shogi, Morse, Hamlet and Corner to Corner, Star Raid's
// stages) opened scrolled to their end, because ui.modal focused the action button and the
// browser pulled it into view; Corner to Corner left a 138 px board on a 360×640 phone; and
// Latrunculi had no icon link, so every load logged a 404 for /favicon.ico.
module.exports = function (T) {
  const { ok, head, fs, path, vm, os, spawnSync, ROOT } = T;
  const http = require('http');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function testDialogOpensAtTop() {
    head('Dialogs open at their top, with the focus still on their button (#1649)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const part = (from) => {
      const at = core.indexOf(from);
      const end = at < 0 ? -1 : core.indexOf('\n  };\n', at);
      return at < 0 || end < 0 ? '' : core.slice(at, end + 6);
    };
    const modal = part('  ui.modal = function');
    const keep = part('  ui.focusKeep = function');
    ok(modal.length > 0, 'chogan.js has ui.modal');

    // A dialog laid out as Shogi's help on a phone: the box scrolls, the button is at its end.
    // 'modern' honours preventScroll; 'old' ignores the option as WebView 79 and some TV
    // engines do; 'throws' refuses an argument at all.
    for (const mode of ['modern', 'old', 'throws']) {
      // the box is made inside ui.modal, so the fake button is handed out by the fake el
      const made = [];
      let active = null;
      const timers = [];
      const node = (tag, attrs) => {
        const n = { tag, attrs: attrs || {}, style: {}, children: [], classList: { add() {} }, scrollTop: 0, scrollLeft: 0,
          appendChild(c) { this.children.push(c); }, addEventListener() {}, focus() {},
          querySelector() { return null; }, querySelectorAll() { return []; } };
        made.push(n);
        if (attrs && attrs.class === 'ch-modal') {
          n.querySelector = (s) => (/ch-modal__actions/.test(s) ? btn : null);
        }
        return n;
      };
      const btn = { focus(o) {
        if (mode === 'throws' && o !== undefined) throw new TypeError('no options');
        active = btn;
        if (mode !== 'modern' || !(o && o.preventScroll)) {
          // what the browser does: the box scrolls its button into view, and so may the scrim
          for (const n of made) if (n.attrs.class === 'ch-modal') n.scrollTop = 1450;
          for (const n of made) if (n.attrs.class === 'ch-scrim') n.scrollTop = 30;
        }
      } };
      const ui = {};
      const ctx = {
        Chogan: { t: (k) => k, feedback() {}, icon: node }, ui, el: node, setTimeout: (f, ms) => { timers.push([f, ms]); return 0; }, global: {},
        backStack: [], readingNext: false, readingOpen() {}, readingClosed() {},
        document: { body: node('body'), addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], get activeElement() { return active; } }
      };
      let m = null;
      try {
        vm.createContext(ctx);
        vm.runInContext(modal + keep, ctx);
        m = ui.modal({ title: 'Help', body: ['a long text'], actions: [{ label: 'Got it', kind: 'primary' }] });
      } catch (e) { ok(false, mode + ': ui.modal runs: ' + e.message); continue; }
      const due = timers.filter((t) => t[1] === 40);
      ok(due.length === 1, mode + ': the dialog schedules its focus once (' + due.length + ')');
      try { due.forEach((t) => t[0]()); } catch (e) { ok(false, mode + ': the focus step runs: ' + e.message); continue; }
      const scrim = made.find((n) => n.attrs.class === 'ch-scrim');
      ok(active === btn, mode + ': the action button has the focus, so Enter and the arrows work at once');
      ok(m.box.scrollTop === 0 && scrim && scrim.scrollTop === 0,
        mode + ': the dialog is still at its top (box ' + m.box.scrollTop + ', scrim ' + (scrim && scrim.scrollTop) + ')');
    }
  }

  // Every game page names its icon (no /favicon.ico 404 in the console) and its theme colour
  function testGamePagesHaveIcon() {
    head('Every game page has its icon link and theme-color (#1649)');
    const dir = path.join(ROOT, 'www/games');
    const ids = fs.readdirSync(dir).filter((id) => fs.existsSync(path.join(dir, id, 'index.html')));
    ok(ids.length >= 30, 'the game pages were found (' + ids.length + ')');
    const bad = [];
    for (const id of ids) {
      const html = fs.readFileSync(path.join(dir, id, 'index.html'), 'utf8');
      const headPart = html.slice(0, Math.max(0, html.indexOf('</head>')));
      const icon = headPart.match(/<link rel="icon" href="([^"]+)"/);
      if (!icon) bad.push(id + ': no icon link');
      else if (!fs.existsSync(path.join(dir, id, icon[1]))) bad.push(id + ': ' + icon[1] + ' missing');
      if (!/<meta name="theme-color" content="#[0-9A-Fa-f]{6}">/.test(headPart)) bad.push(id + ': no theme-color');
    }
    ok(bad.length === 0, 'each has a link to an icon that exists and a theme-color (' + (bad.join(' | ') || 'all ' + ids.length) + ')');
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

  // Corner to Corner on a 360×640 phone: the board's width, and its help opened from «?»
  const PROBE = `(async function(){var bx=document.querySelector('.cn-box');var board=bx?Math.round(bx.getBoundingClientRect().width):0;
    var st=document.querySelector('.cn-status'),hs=[];if(st){['firstHint','pickPiece','tapAgain','noFit','thinking'].forEach(function(k){st.textContent=Chogan.t(k);hs.push(Math.round(st.getBoundingClientRect().height));});}
    var want=Chogan.t('help'),b=[].find.call(document.querySelectorAll('button'),function(x){return x.getAttribute('aria-label')===want;});
    if(!b)return {board:board,hs:hs,help:false};b.click();await new Promise(function(r){setTimeout(r,400);});
    var m=document.querySelector('.ch-modal'),a=document.activeElement;
    return {board:board,hs:hs,help:true,top:m?m.scrollTop:-1,max:m?m.scrollHeight-m.clientHeight:-1,focus:!!(a&&a.closest&&a.closest('.ch-modal__actions'))};})()`;

  // the same phone on its side: the tray in the column beside the board, and its first piece
  const TRAY = `(function(){var t=document.querySelector('.cn-tray'),p=document.querySelector('.cn-piece');if(!t||!p)return {tray:0,piece:0};
    var r=t.getBoundingClientRect(),q=p.getBoundingClientRect();
    return {tray:Math.round(r.height),piece:Math.round(Math.min(q.bottom,r.bottom,innerHeight)-Math.max(q.top,r.top,0)),full:Math.round(q.height)};})()`;

  async function testCornersShortPhoneInChrome() {
    head('Corner to Corner on a 360×640 phone and on its side: a board to tap, pieces to pick, help from its top (#1649)');
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available to lay the game out');
    if (!chrome) return;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dlgtop-root-'));
    for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
    const srv = await serve(root);
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'dlgtop-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--window-size=360,640', '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let ws = null;
    const got = [], side = [];
    let error = '';
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) throw new Error('Chrome did not open its debugging port');
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {};
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d); };
      let id = 0;
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression, awaitPromise) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: !!awaitPromise });
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Page.enable', {});
      await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
      for (const lang of ['fa', 'en']) {
        await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('chogan.corners.tutSeen', 'true');
          localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: '${lang}', theme: 'light', sfx: false, music: false, haptics: false })); } catch (e) {}` });
        await send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/games/corners/index.html' });
        for (let i = 0; i < 100 && !(await ev("document.readyState === 'complete' && !!document.querySelector('.cn-box') && document.documentElement.lang === '" + lang + "'")); i++) await sleep(100);
        await sleep(500);
        got.push(Object.assign({ lang }, await ev(PROBE, true)));
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 360, deviceScaleFactor: 1, mobile: true });
      for (const lang of ['fa', 'en']) {
        await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: '${lang}', theme: 'light', sfx: false, music: false, haptics: false })); } catch (e) {}` });
        await send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/games/corners/index.html' });
        for (let i = 0; i < 100 && !(await ev("document.readyState === 'complete' && !!document.querySelector('.cn-piece') && document.documentElement.lang === '" + lang + "'")); i++) await sleep(100);
        await sleep(500);
        side.push(Object.assign({ lang }, await ev(TRAY)));
      }
    } catch (e) {
      error = String((e && e.message) || e);
    } finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
      srv.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
    ok(!error, 'the game was laid out in Chrome' + (error ? ': ' + error : ''));
    ok(got.length === 2, 'both languages were measured (' + got.length + ' of 2)');
    for (const g of got) {
      ok(g.board >= 270, g.lang + ': the board is at least 270 px across (' + g.board + ')');
      ok(g.hs.length === 5 && g.hs.every((h) => h === g.hs[0]), g.lang + ': the status keeps one height whatever the hint, so the board never moves (' + g.hs.join(' ') + ')');
      ok(g.help === true && g.max > 0, g.lang + ': the help opened and is taller than the screen (' + g.max + ' px to scroll)');
      ok(g.top === 0 && g.focus === true, g.lang + ': it opens at its top with the focus on its button (scrolled ' + g.top + ')');
    }
    ok(side.length === 2, 'both languages were measured at 640×360 (' + side.length + ' of 2)');
    for (const g of side) {
      ok(g.full > 0 && g.piece >= g.full && g.tray >= 52, g.lang + ' at 640×360: the tray shows a whole row of pieces (tray ' + g.tray + ' px, first piece ' + g.piece + ' of ' + g.full + ' px on screen)');
    }
  }
  return { testDialogOpensAtTop, testGamePagesHaveIcon, testCornersShortPhoneInChrome };
};
