'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, os, spawnSync, ROOT, LOCALE_CODES } = T;
  const http = require('http');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ?lang= &players= and, for a solo game one row from the end, &last=1
  const seed = (q) => {
    const lang = q.get('lang') || 'en', players = Number(q.get('players') || 1);
    const sheet = 'ones twos threes fours fives sixes three four full small large yacht chance'.split(' ').reduce((o, c) => { o[c] = c === 'chance' ? null : 0; return o; }, {});
    const last = { inProgress: true, at: 1, dice: [1, 2, 3, 4, 5], held: [false, false, false, false, false], rolls: 1, round: 12, sheet, seed: 5, daily: null, elapsed: 0 };
    return `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.fivedice.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: '${lang}', theme: 'light', sfx: false, music: false, haptics: false }));
localStorage.setItem('chogan.fivedice.prefs', JSON.stringify({ players: ${players} }));
${q.get('last') ? `localStorage.setItem('chogan.fivedice.session', '${JSON.stringify(last)}');` : ''}
location.replace('/games/fivedice/index.html');
</script>`;
  };

  // one Chrome for all the sizes and languages; fn gets open(query, width, height) and ev(script)
  async function withChrome(fn) {
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available to play the page');
    if (!chrome) return;
    const root = path.join(ROOT, 'www');
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://x'), u = decodeURIComponent(url.pathname);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seed(url.searchParams)); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'fivedice-multi-'));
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
        if (!r.result || r.result.exceptionDetails) throw new Error('page: ' + JSON.stringify(r.result && r.result.exceptionDetails && r.result.exceptionDetails.exception.description));
        return r.result.result.value;
      };
      const open = async (query, width, height) => {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: 'about:blank' });
        await send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html?' + query });
        for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/fivedice/') === 0 && document.readyState === 'complete' && !!document.querySelector('.fd-row')").catch(() => false)); i++) await sleep(50);
        await ev('document.fonts.ready.then(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(r, 60); }); }); }); })');
      };
      await fn(open, ev);
    } catch (e) {
      ok(false, 'the driver finished: ' + ((e && e.message) || e));
    } finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      fs.rmSync(prof, { recursive: true, force: true });
      srv.close();
    }
  }
  const click = (q) => `document.querySelector('${q}').click()`;

  // #1965: a player asked to play Five Dice with two or more people. 2-4 share one device,
  // each with their own sheet; the solo game, its save and its records stay as they were.
  function testFiveDiceMulti() {
    head('Five Dice: two to four players on one device (#1965)');
    const E = loadEngine('fivedice', 'FiveDiceEngineFactory');
    for (const k of ['newMulti', 'seat', 'advance', 'multiOver', 'snapshot', 'restore', 'standings']) ok(typeof E[k] === 'function', 'the engine has ' + k);
    const all = typeof E.newMulti === 'function' && typeof E.restore === 'function' && typeof E.standings === 'function';

    // whole games by the real rules: random keeps and a random open row, saved and
    // restored after every step
    for (const n of [2, 3, 4]) {
      if (!all) { ok(false, n + ' players: a game cannot be played without the engine'); continue; }
      const rnd = rng(1965 + n);
      let M = E.newMulti(77 * n, n);
      const order = [], firstRolls = [];
      let restored = true, guard = 0;
      while (!E.multiOver(M) && guard++ < 200) {
        order.push(E.seat(M));
        E.roll(M);
        if (order.length <= n) firstRolls.push(M.dice.join(''));
        for (let i = 0; i < 5; i++) if (rnd() < 0.4) E.toggle(M, i);
        E.roll(M);
        const back = E.restore(JSON.parse(JSON.stringify(E.snapshot(M))));
        if (!back || JSON.stringify(E.snapshot(back)) !== JSON.stringify(E.snapshot(M)) || back.sheet !== back.sheets[E.seat(back)]) restored = false;
        else M = back;
        const open = E.CATS.filter((c) => M.sheet[c] === null);
        E.place(M, open[Math.floor(rnd() * open.length)]);
        E.advance(M);
      }
      ok(order.length === 13 * n && order.every((p, i) => p === i % n), n + ' players: 13 turns each, always in order (' + order.length + ' turns)');
      ok(M.sheets.length === n && M.sheets.every((sh) => E.CATS.every((c) => sh[c] !== null)), n + ' players: every sheet is full at the end');
      ok(restored, n + ' players: a game saved in any turn opens as it was left');
      ok(new Set(firstRolls).size === n, n + ' players: the players of one round do not get the same dice (' + firstRolls.join(' ') + ')');
      ok(E.restore(E.snapshot(M)) === null, n + ' players: a finished game is not reopened');
    }

    if (all) {
      const M = E.newMulti(5, 3);
      E.roll(M); E.place(M, 'chance'); E.advance(M);
      const good = () => JSON.parse(JSON.stringify(E.snapshot(M)));
      ok(!!E.restore(good()), 'a save one turn in is accepted');
      const bad = [
        ['a row written out of turn', (s) => { s.sheets[2].chance = 20; }],
        ['a missing sheet', (s) => { s.sheets.pop(); }],
        ['one player', (s) => { s.players = 1; s.sheets = [s.sheets[0]]; s.turn = 0; }],
        ['five players', (s) => { s.players = 5; }],
        ['a die of seven', (s) => { s.dice[0] = 7; }],
        ['a value no row can hold', (s) => { s.sheets[0].chance = 31; }]
      ];
      bad.forEach(([what, f]) => { const s = good(); f(s); ok(E.restore(s) === null, 'refused: ' + what); });
      const sh = (v) => { const o = E.newGame(1).sheet; o.chance = v; return o; };
      const st = E.standings([sh(10), sh(25), sh(10), sh(25)]);
      ok(st.map((x) => x.seat).join('') === '1302' && st.map((x) => x.place).join('') === '1133', 'standings: highest first, equal totals share a place (' + st.map((x) => x.seat + ':' + x.place).join(' ') + ')');
      // the solo game is what it was: same dice for the same seed, same save shape accepted
      const solo = E.newGame(123);
      E.roll(solo);
      ok(solo.dice.every((v, i) => v === E.die(123, 0, 0, i)) && solo.turn === undefined && solo.players === undefined && E.valid(solo) === true, 'the solo game rolls and saves as before');
    } else ok(false, 'saves and standings cannot be checked without the engine');

    const html = fs.readFileSync(path.join(ROOT, 'www/games/fivedice/index.html'), 'utf8');
    const fn = (name) => (new RegExp('\\n  function ' + name + '\\([^\\n]*\\{[^]*?\\n  \\}\\n').exec(html) || [''])[0];
    const shared = ['newShared', 'restoreShared', 'choosePlayers', 'openSettings', 'resultTitle', 'showStandings', 'passOn'];
    ok(shared.every((n) => fn(n)), 'the shared game\'s functions are in the page (' + shared.filter((n) => !fn(n)).join(', ') + ')');
    const farm = shared.filter((n) => /achievements|C\.stats|ctx\.finish|C\.coins|C\.daily/.test(fn(n)));
    ok(fn('passOn') !== '' && !farm.length, 'a shared game earns no record, award, coin or weekly point (' + (farm.join(', ') || 'none') + ')');
    ok(/function pick\(cat\)[^]*?if \(S\.players\) \{ passOn\(cat, t\); return; \}[^]*?unlock\('fd-yacht'\)/.test(html), 'a shared turn leaves pick before any award');
    ok(/return \{ keep: true, inProgress: !ended \};/.test(html) && /ctx\.store\.set\('multi', m\)/.test(html), 'the shared game has its own key and leaves the solo save alone');
    ok(/var want = dailyDate \? 1 : ctx\.store\.get\('prefs', \{\}\)\.players;/.test(html) && /if \(!dailyDate\) \{\n\s*var gear = el\('button'/.test(html), 'one player is the default, and the daily game has no player choice');
    ok(/c\.b\.classList\.toggle\('fd-turn', !ended && p === who\)/.test(html) && /C\.t\('fdTurn', \{ n: playerName\(who\) \}\)/.test(html), 'whose turn it is shows on the player boxes and in words');
    const help = fn('showHelp');
    ok(/C\.t\('fdMultiRules'\)/.test(help) && !/segmented/.test(help), 'the help explains it, without holding the choice');
    ok(LOCALE_CODES.every((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return !!m && /fdMultiRules: '/.test(m[1]) && /fdTurn: '[^']*\{n\}/.test(m[1]) && /fdWon: '[^']*\{n\}/.test(m[1]) && /fdTie: '[^']*\{n\}/.test(m[1]); }),
      'the new strings are in all ' + LOCALE_CODES.length + ' languages');
  }
  const NAMES = `(function () {
    var l = [].slice.call(document.querySelectorAll('.fd-player .fd-score__l'));
    var m = document.querySelector('.ch-gamemain');
    return { names: l.map(function (e) { return e.textContent; }), cut: l.filter(function (e) { return e.scrollWidth > e.clientWidth; }).length, over: m.scrollHeight - m.clientHeight };
  })()`;

  async function testFiveDiceMultiPlay() {
    head('Five Dice: shared game played in Chrome (#1965)');
    await withChrome(async (open, ev) => {
      // a window opened while the row is still shown keeps the keyboard
      for (const win of ['.fd-gear', null]) {
        await open('players=2', 390, 780);
        await ev(click('.fd-roll'));
        await ev(click('.fd-row:not([disabled])'));
        if (win) await ev(click(win));
        await sleep(1500);
        const onRoll = await ev("document.activeElement === document.querySelector('.fd-roll')");
        if (win) ok(!onRoll && await ev("!!document.querySelector('.ch-scrim')"), 'with the settings open, the next turn does not take the focus to Roll');
        else ok(onRoll, 'with no window open, the next turn puts the focus on Roll');
      }
      // the last solo row is written, then two players are asked for before the result card
      await open('last=1', 390, 780);
      await ev(click('.fd-row:not([disabled])'));
      await ev(click('.fd-gear'));
      await ev("(function () { var b = document.querySelectorAll('.ch-scrim .ch-seg button')[1]; if (!b) return; b.click(); [].slice.call(document.querySelectorAll('.ch-scrim button')).pop().click(); })()");
      await sleep(1500);
      const r = await ev("({ multi: !!document.querySelector('.fd-multi'), win: !!document.querySelector('.ch-scrim'), plays: Object.keys(localStorage).some(function (k) { return localStorage.getItem(k).indexOf('\\x22fivedice\\x22:{\\x22plays\\x22:1') >= 0; }) })");
      ok(!(r.multi && r.win), 'the solo result never opens over a shared game');
      ok(r.win && r.plays, 'the solo game is still recorded and shown');

      for (const [w, h] of [[320, 560], [360, 700], [390, 780], [667, 375]]) {
        const bad = [];
        for (const lang of LOCALE_CODES) {
          await open('players=4&lang=' + lang, w, h);
          const o = await ev(NAMES);
          if (o.names.length !== 4 || o.cut || new Set(o.names).size !== 4 || o.over > 0) bad.push(lang + ' ' + JSON.stringify(o));
        }
        ok(!bad.length, w + 'x' + h + ': the four default names are whole and differ, in all ' + LOCALE_CODES.length + ' languages (' + bad.join('; ') + ')');
      }
    });
  }
  return { testFiveDiceMulti, testFiveDiceMultiPlay };
};
