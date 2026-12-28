'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES, loadEngine } = T;
  // Four in a Row, Gomoku and Hex on two phones (choganhq/chogan-plus#4). Two copies of each
  // page's own game code (new game, moves, result, saves) play over a fake Nearby relay that
  // can drop the connection or lose an app, through the core's link and its Chogan.duo.
  const CORE = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const read = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
  const json = (x) => JSON.stringify(x);

  function relay() {
    const net = { up: false, ends: [null, null] };
    net.transport = (me) => ({
      start(o, cb) { net.ends[me] = { cb, role: o.role }; },
      send(id, data) { const to = net.ends[1 - me]; if (net.up && to) to.cb({ type: 'message', id: 'p' + me, data }); },
      stop() { const was = net.ends[me]; net.ends[me] = null; if (was && net.up) { net.up = false; const to = net.ends[1 - me]; if (to) to.cb({ type: 'disconnected', id: 'p' + me }); } }
    });
    net.connect = () => { net.up = true; [0, 1].forEach((k) => net.ends[k] && net.ends[k].cb({ type: 'connected', id: 'p' + (1 - k) })); };
    net.drop = () => { net.up = false; [0, 1].forEach((k) => net.ends[k] && net.ends[k].cb({ type: 'disconnected', id: 'p' + (1 - k) })); };
    return net;
  }

  const FACTORY = { fourrow: 'FourRowEngineFactory', gomoku: 'GomokuEngineFactory', hex: 'HexEngineFactory' };
  // One phone: the page's script from its two-phone block to its drawing, over the real core
  // link. link null is a build without the plugin.
  function phone(id, transport, name, saved, version) {
    const html = read(id);
    const a = html.indexOf('  /* ------------------------------------------------- two phones (Chogan Plus) */');
    const b = html.indexOf('  /* --------------------------------------------------------------- draw */', a);
    const la = CORE.indexOf('  function makeLink(getTransport) {'), lb = CORE.indexOf('  Chogan.link = makeLink(nativeTransport);', la);
    const da = CORE.indexOf('  function makeDuo(cfg, link) {', lb), db = CORE.indexOf('  Chogan.duo = ', da);
    if (!(a > 0 && b > a && la > 0 && lb > la && da > 0 && db > da)) return null;
    const ph = { saved: saved || null, results: [], bad: 0, resume: [], hide: [] };
    const sb = { console, JSON, Math, Object, Array, String, ph, E: loadEngine(id, FACTORY[id]),
      setTimeout: (fn) => fn(), clearTimeout() {}, performance: { now: () => 0 },
      transport: () => transport, version: version || '1', pname0: name };
    sb.global = { addEventListener: (ev, fn) => { if (ev === 'pagehide') ph.hide.push(fn); } };
    vm.createContext(sb);
    vm.runInContext('var ui = { segmented: function (o, v, fn) { return { o: o, v: v, fn: fn }; }, reduceMotion: function () { return true; }, toast: function () {}, modal: function () {}, confirm: function () {} };' +
      'function el(t, o) { return o; }' +
      'var Chogan = { version: version, state: { profile: { name: pname0 } }, t: function (k) { return k; }, num: String, onResume: function (fn) { ph.resume.push(fn); }, ui: ui, now: function () { return 0; },' +
      ' feedback: function (k) { if (k === "bad") ph.bad++; }, achievements: { unlock: function (x) { ph.award = x; } }, stats: { best: function () {}, daily: function () { return true; } }, shareHead: function () { return ""; }, players: { name: function () { return ""; } } };' +
      CORE.slice(la, lb) + CORE.slice(da, db) +
      'var C = Chogan, link = makeLink(transport); C.duo = function (cfg) { return makeDuo(cfg, link); };' +
      'var saveFn, ctx = { autosave: function (fn) { saveFn = fn; }, save: function () { var v = saveFn(); ph.saved = v.inProgress === false ? null : JSON.parse(JSON.stringify(v)); }, clearSave: function () { ph.saved = null; }, finish: function (r) { ph.results.push(r); }, store: { get: function () {}, set: function () {} } };' +
      'var prefs = { mode: "bot", level: "easy", first: "p1", altNext: 0, swap: false, renju: false, size: 9, color: 1 }, dailyDate = null, G = null, S = null, timer = null, aiTimer = null, fx = {}, winT = 0, kbOn = false, cur = 0, FIRSTS = ["p1", "p2", "alt"], MODES = ["bot", "two"], DAILY_SIZE = 15, DAILY_LEVEL = "medium";' +
      'function render() {} function renderSide() {} function drawPlayers() {} function draw() {} function kick() {} function cardPaint() { return null; }' +
      (id === 'gomoku' ? 'function pname(p) { return duo.name(p); }' : '') +
      html.slice(a, b) +
      ';this.api = { duo: duo, link: link, newGame: newGame, restore: restore, validSave: validSave, undo: undo, current: current, busy: function () { return !!busy(); }, prefs: prefs, over: function () { return (G || S).done; }, game: function () { return G || S; }, move: ' + (id === 'gomoku' ? 'place' : 'function (m) { if (m === "s") doSwap(); else act(m); }') + ' };', sb);
    Object.assign(ph, sb.api);
    ph.tap = (m) => { if (!ph.busy()) ph.move(m); };
    ph.moves = () => (id === 'gomoku' ? ph.game().history.map((h) => h.i) : ph.game().moves);
    ph.board = () => json(id === 'gomoku' ? [ph.game().board, ph.game().turn, ph.game().n, ph.game().renju] : ph.game().S);
    // a copy, as storage would give: the page plays on the object it is handed
    if (saved) { const c = JSON.parse(json(saved)); ph.restore(c.g || c.s); }
    return ph;
  }
  const NET = { mode: 'net', level: 'easy', first: 'p1', swap: true, size: 9, color: 1 };
  function table(id, o) {
    const net = relay(), A = phone(id, net.transport(0), 'Ana'), B = phone(id, net.transport(1), 'Bo');
    if (!A || !B) return null;
    A.newGame(Object.assign({}, NET, o)); B.newGame(Object.assign({}, NET, o));
    A.duo.pick('host'); B.duo.pick('guest');
    return { net, A, B };
  }
  // host wins; taps in turn order from the host
  const PLAY = {
    fourrow: [0, 1, 0, 1, 0, 1, 0],
    gomoku: [0, 9, 1, 10, 2, 11, 3, 12, 4],
    // red goes straight down one column of the 11×11 board, blue down another
    hex: Array.from({ length: 21 }, (_, k) => (k >> 1) * 11 + (k % 2 ? 7 : 3))
  };

  function testDuoGames() {
    head('Two phones: Four in a Row, Gomoku and Hex (chogan-plus#4)');
        const ids = Object.keys(PLAY);
    ok(ids.length === 3, 'three games to check');
    for (const id of ids) {
      const t = table(id);
      if (!t) { ok(false, id + ': the page has a two-phone block over Chogan.duo'); continue; }
      const { net, A, B } = t, win = PLAY[id];
      ok(A.busy() && B.busy(), id + ': nobody can move before the phones connect');
      net.connect();
      ok(A.duo.side === 1 && B.duo.side === 2 && !A.busy() && B.busy(), id + ': once connected the host starts and the guest waits');
      ok(A.duo.name(2) === 'Bo' && B.duo.name(1) === 'Ana' && B.duo.name(2) === 'Bo', id + ': each phone shows the other player’s name');
      B.tap(win[1]);
      ok(B.moves().length === 0, id + ': a tap out of turn does nothing');
      A.tap(win[0]); B.tap(win[1]);
      ok(json(A.moves()) === json(win.slice(0, 2)) && A.board() === B.board(), id + ': moves reach the other phone (' + json(A.moves()) + ')');
      A.undo();
      ok(A.moves().length === 2 && A.bad > 0, id + ': undo is refused, the other phone holds the same moves');

      // messages that do not fit the shared board
      const was = A.board(), n = A.moves().length;
      const g = A.duo.g;
      B.link.send({ t: 'move', g, n, m: win[3] });
      B.link.send({ t: 'move', g: g + 5, n, m: win[2] });
      ok(A.board() === was, id + ': a move out of turn or of another game is ignored');
      A.link.send({ t: 'move', g, n: n + 1, m: win[2] });
      A.link.send({ t: 'move', g, n, m: 'x' }); A.link.send({ t: 'move', g, n, m: -1 }); A.link.send({ t: 'move', g, n, m: 1.5 });
      A.link.send({ t: 'sync', g: g + 1, o: A.duo && { first: 'p1', start: 0, swap: true, n: 9, renju: false }, moves: ['x'] });
      ok(B.board() === was && B.duo.g === g, id + ': a skipped, broken or illegal move changes nothing');

      // the guest's app is killed: it reopens from its save, with its side, and catches up
      ok(B.saved && B.validSave(JSON.parse(json(B.saved))), id + ': the game under way is saved with a valid save');
      const kept = JSON.parse(json(B.saved));
      net.transport(1).stop();
      A.tap(win[2]);
      ok(A.moves().length === 2 && A.duo.status === 'lost', id + ': nobody moves while the link is down');
      const B2 = phone(id, net.transport(1), 'Bo', kept);
      ok(B2.duo.side === 2 && B2.duo.g === g && net.ends[1].role === 'guest' && B2.busy(), id + ': the reopened phone looks for the other one again, on its own side');
      net.connect();
      ok(A.board() === B2.board() && !A.busy(), id + ': after the reconnect both hold the same board');
      // a save older than the last moves
      A.tap(win[2]);
      net.transport(1).stop();
      const B3 = phone(id, net.transport(1), 'Bo', kept);
      net.connect();
      ok(json(B3.moves()) === json(win.slice(0, 3)) && !B3.busy(), id + ': a phone that missed a move gets it on reconnect');

      // the same role again after a failure retries and keeps the board
      net.ends[1].cb({ type: 'error', message: 'bluetooth' });
      ok(B3.duo.status === 'error' && B3.duo.text() === 'duoBluetooth', id + ': Bluetooth switched off is said as such');
      net.ends[0].cb({ type: 'disconnected', id: 'p1' });
      B3.duo.pick('guest');
      net.connect();
      ok(B3.moves().length === 3 && A.board() === B3.board(), id + ': joining again keeps the game under way');

      for (let k = 3; k < win.length; k++) (k % 2 ? B3 : A).tap(win[k]);
      ok(A.over() && B3.over() && A.results.length === 1 && B3.results.length === 1, id + ': the last move ends the game on both phones');
      ok(A.results[0] && A.results[0].won === true && A.results[0].title === 'won' && B3.results[0] && B3.results[0].won === false && B3.results[0].title === 'lost', id + ': the winner sees a win and the other a loss');
      ok(!A.award && !B3.award && !A.saved && !B3.saved, id + ': no bot award, and no save left behind');

      // the next game from the guest; "Again" on the host's result then keeps that game
      B3.results[0].onAgain();
      ok(!A.over() && A.duo.g === g + 1 && A.moves().length === 0, id + ': a new game started on one phone starts on both');
      A.tap(win[0]);
      A.results[0].onAgain();
      ok(A.moves().length === 1 && A.duo.g === g + 1 && A.board() === B3.board(), id + ': “Again” on a result left open does not throw the next game away');

      // both press New at the same moment, while the link is down
      net.drop();
      A.newGame(A.current()); B3.newGame(B3.current());
      net.connect();
      ok(A.duo.g === g + 2 && A.board() === B3.board() && !A.busy() && B3.busy(), id + ': two new games at once agree on one');

      ok(A.prefs.mode !== 'net', id + ': the two-phone mode is not remembered as the way to start');
      A.newGame({ mode: id === 'gomoku' ? '2p' : 'two', level: 'easy', first: 'p1', swap: false, size: 9, color: 1 });
      ok(!A.duo.on && A.link.status === 'idle' && !A.busy(), id + ': leaving the mode closes the link');

      // no plugin: web, PWA, F-Droid and the plain Android app
      const W = phone(id, null, 'Web', kept);
      ok(!W.duo.modes('net').length && !W.duo.on && W.game().mode === (id === 'gomoku' ? '2p' : 'two') && W.moves().length === 2, id + ': without the plugin there is no such mode, and a saved game goes on as two players');
      ok(A.duo.modes('net').length === 1, id + ': with the plugin the mode is offered');
    }
  }

  function testDuoRules() {
    head('Two phones: options, the swap and disagreeing boards (chogan-plus#4)');
    // options differ before the first move: the host's stand
    let t = table('gomoku');
    if (!t) { ok(false, 'the two-phone rules could not run'); return; }
    t.B.newGame(Object.assign({}, NET, { mode: '2p' })); t.B.newGame(Object.assign({}, NET, { size: 15, renju: true })); t.B.duo.pick('guest');
    t.net.connect();
    ok(t.B.game().n === 9 && t.B.game().renju === false && t.A.game().n === 9, 'Gomoku: the guest takes the host’s board size and rule (' + t.B.game().n + ')');
    t.A.newGame(Object.assign(t.A.current(), { size: 13, renju: true }));
    ok(t.B.game().n === 13 && t.B.game().renju === true, 'Gomoku: a new size and the renju rule reach the other phone');
    t.B.newGame(t.B.current());
    ok(t.A.game().renju === true && t.A.game().n === 13, 'Gomoku: the next game keeps them');

    t = table('fourrow', { first: 'alt' });
    t.net.connect();
    const s0 = t.A.game().S.first;
    t.B.newGame(t.B.current());
    const s1 = t.A.game().S.first;
    t.A.newGame(t.A.current());
    ok(s0 === 0 && s1 === 1 && t.A.game().S.first === 0 && t.B.game().S.first === 0, 'Four in a Row: “by turns” alternates over both phones (' + [s0, s1, t.A.game().S.first] + ')');
    ok(t.A.prefs.altNext === 0, 'Four in a Row: the turn kept for one phone is untouched');

    t = table('hex');
    t.net.connect();
    t.A.tap(14); t.B.tap('s');
    ok(json(t.A.moves()) === '[14,"s"]' && t.A.board() === t.B.board() && t.A.game().S.swapped && !t.A.busy(), 'Hex: the swap reaches the other phone');
    ok(t.A.validSave(JSON.parse(json(t.A.saved))), 'Hex: a swapped game is a valid save');

    // both lost different moves, which only a damaged save can bring about: the host's stands
    t = table('fourrow');
    t.net.connect(); t.A.tap(3); t.B.tap(4);
    const bad = JSON.parse(json(t.B.saved));
    const E = loadEngine('fourrow', 'FourRowEngineFactory');
    bad.g.moves = [3, 5, 5]; bad.g.S = E.newGame(0); bad.g.moves.forEach((c) => E.play(bad.g.S, c));
    t.net.transport(1).stop();
    const B = phone('fourrow', t.net.transport(1), 'Bo', bad);
    t.net.connect();
    ok(json(B.moves()) === '[3,4]' && json(t.A.moves()) === '[3,4]', 'boards that disagree settle on the host’s (' + json(B.moves()) + ')');

    // a changed role starts clean
    B.duo.pick('host');
    ok(B.duo.side === 1 && B.moves().length === 0 && B.duo.g === 0, 'changing sides starts an empty board');

    // different versions: the message stays up instead of the first hint
    const net = relay(), V1 = phone('hex', net.transport(0), 'Ana', null, '1'), V2 = phone('hex', net.transport(1), 'Bo', null, '2');
    V1.newGame(NET); V2.newGame(NET); V1.duo.pick('host'); V2.duo.pick('guest');
    net.connect();
    const said = [V1.duo.text(), V2.duo.text()];
    ok(said.indexOf('duoMismatch') >= 0 && V1.busy() && V2.busy(), 'another version is refused and says so (' + said + ')');

    // leaving the page closes the link; coming back opens it again
    t = table('hex'); t.net.connect(); t.A.tap(5);
    t.B.hide.forEach((f) => f());
    ok(t.net.ends[1] === null && t.A.duo.status === 'lost', 'leaving the page lets the other phone know');
    t.B.resume.forEach((f) => f());
    ok(t.net.ends[1] && t.net.ends[1].role === 'guest', 'coming back looks for the other phone again');
    t.net.connect();
    ok(t.B.moves().length === 1 && !t.B.busy(), 'and the game goes on');
  }

  function testDuoTexts() {
    head('Two phones: the core’s texts (chogan-plus#4)');
    const keys = ['duoPhones', 'duoHost', 'duoJoin', 'duoPick', 'duoSearching', 'duoConnected', 'duoLost', 'duoMismatch', 'duoError', 'duoPermission', 'duoBluetooth'];
    ok(LOCALE_CODES.length > 1, 'there are languages to check');
    const miss = keys.filter((k) => (CORE.match(new RegExp('[ ,{]' + k + ": '[^']+", 'g')) || []).length !== LOCALE_CODES.length);
    ok(!miss.length, 'every two-phone text is in every language' + (miss.length ? ' (' + miss.join(', ') + ')' : ''));
    // #693: a sentence in a badge that never wraps ran off both edges of a phone
    const rule = (fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').match(/\.ch-badge\.ch-duo\s*\{([^}]*)\}/) || [])[1] || '';
    ok(/white-space:\s*normal/.test(rule) && /max-width:\s*100%/.test(rule), 'the link’s state wraps inside the screen');
  }
  return { testDuoGames, testDuoRules, testDuoTexts };
};
