'use strict';
// Ludo seats (#2110): teams of two, any colour for a person, several people against bots,
// and each colour a person, a bot or nobody, instead of "against bots or pass and play".
module.exports = function (T) {
  const { ok, head, rng, fs, path, vm, ROOT } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/ludo/index.html'), 'utf8');
  const cut = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); return a >= 0 && b > a ? html.slice(a, b) : ''; };
  const sb = { self: {}, module: { exports: {} } };
  vm.runInNewContext(cut('/* ==== ENGINE START ==== */', '/* ==== ENGINE END ==== */') + ';this.F = LudoEngineFactory;', sb);
  const E = sb.F();

  function testLudoTeams() {
    head('Ludo in two teams (#2110)');
    const team = (fn) => { const s = E.newGame(4, 2); s.teams = true; if (fn) fn(s); return s; };
    ok(typeof E.mover === 'function', 'the engine says whose tokens the player moves');
    if (typeof E.mover !== 'function') return;
    // seat 2 starts 26 squares on: its 40th step is square 66 - 52 = 14
    let r = E.play(team((s) => { s.pos[0][0] = 10; s.pos[2][0] = 40; }), 0, 4);
    ok(r.captured.length === 0 && r.state.pos[2][0] === 40, 'a partner is not captured');
    r = E.play(team((s) => { s.teams = false; s.pos[0][0] = 10; s.pos[2][0] = 40; }), 0, 4);
    ok(r.captured.length === 1 && r.captured[0].seat === 2, 'and without teams the same token is');
    const home = team((s) => { s.pos[0] = [E.HOME, E.HOME]; s.pos[2] = [5, -1]; });
    ok(E.mover(home) === 2 && E.moves(home, 6).length === 2, 'a player who is all home moves the partner\'s tokens');
    r = E.play(home, 0, 3);
    ok(r.state.pos[2][0] === 8 && r.state.pos[0].join() === [E.HOME, E.HOME].join() && r.state.turn === 1, 'the partner\'s token moves and the turn passes on');
    r = E.play(team((s) => { s.pos[0] = [E.HOME, E.HOME - 2]; }), 1, 2);
    ok(r.state.winner === -1, 'one colour at home does not win for the team');
    r = E.play(team((s) => { s.pos[0] = [E.HOME, E.HOME]; s.pos[2] = [E.HOME, E.HOME - 2]; }), 1, 2);
    ok(r.state.winner === 0, 'both colours at home do, for the seat that played');
    ok(r.state.teams === true && E.newGame(4, 2).teams === undefined, 'teams stays in the state, and is not there when off');
    let done = 0; const wins = [0, 0];
    for (let i = 0; i < 40; i++) {
      const rand = rng(900 + i); let s = team(), n = 0;
      while (s.winner < 0 && n++ < 6000) {
        const v = E.roll(rand);
        if (E.dead(s, v)) { s = E.pass(s); continue; }
        const p = E.play(s, E.think(s, v, ['easy', 'medium', 'hard'][i % 3], rand), v);
        if (!p) break;
        s = p.state;
      }
      const w = s.winner;
      if (w >= 0 && [w, (w + 2) % 4].every((c) => s.pos[c].every((x) => x === E.HOME))) { done++; wins[w % 2]++; }
    }
    ok(done === 40 && wins[0] > 0 && wins[1] > 0, '40 bot games end with a whole team at home (' + done + '; ' + wins.join(' : ') + ')');
  }

  function testLudoSeats() {
    head('Ludo seats: person, bot or empty (#2110)');
    const src = cut('  // #2110: `kinds` by colour', '  function newGame(o) {');
    ok(!!src, 'the seat helpers are there');
    if (!src) return;
    const page = { engineFor: (n) => sb.F(n === 6 ? 6 : 4), Array };
    vm.runInNewContext(src + ';this.H = { defaultKinds, kindsFor, resized, modeOf };', page);
    const H = page.H, j = (a) => a.map((x) => x || '-').join('');
    ok(j(H.defaultKinds(2, 'bots')) === 'h-b-' && j(H.defaultKinds(3, 'people')) === 'hhh-' && j(H.defaultKinds(6, 'bots')) === 'hbbbbb', 'old settings keep their seats');
    ok(j(H.kindsFor({ players: 4, mode: 'bots' })) === 'hbbb', 'settings saved before have no seats and get the old ones');
    ok(j(H.kindsFor({ players: 2, mode: 'bots', kinds: ['', 'h', '', 'b'] })) === '-h-b', 'a chosen colour is kept');
    ok(j(H.kindsFor({ players: 2, mode: 'bots', kinds: ['b', '', 'b', ''] })) === 'h-b-' && j(H.kindsFor({ players: 6, mode: 'bots', kinds: ['h', '', 'b', 'b', 'b', 'b'] })) === 'hbbbbb',
      'seats with no person, or an empty seat on the six board, are refused');
    ok(j(H.resized(['', 'h', '', 'b'], 4)) === 'bhbb' && j(H.resized(['', '', 'h', ''], 2)) === 'b-h-', 'another number of players keeps the person\'s colour, with a bot opposite');
    ok(j(H.resized(['h', 'h', '', ''], 4)) === 'hhhh' && j(H.resized(['h', 'h', 'b', 'b'], 6)) === 'hhbbbb', 'people who pass the phone get people, otherwise bots');
    ok(j(H.resized(['h', 'h', 'h', 'h'], 2)) === 'h-h-' && j(H.resized(['h', 'h', 'b', 'b'], 2)) === 'h-h-', 'two people left of several sit opposite each other');
    ok(H.modeOf(['h', '', 'b', '']) === 'bots' && H.modeOf(['h', 'h', 'b', 'b']) === 'people', 'two people or more are played as people');
  }

  function testLudoSeatView() {
    head('Ludo seats: the board turns to the person\'s colour (#2110)');
    const view = { Math };
    vm.runInNewContext(cut('  function turnsFor(', '  /* ----') + ';this.H = { turnsFor, placeOf };', view);
    const H = view.H, wrong = [];
    for (const arms of [4, 6]) for (const wide of [false, true]) for (let c = 0; c < arms; c++) {
      const want = arms === 4 ? 3 : (wide ? 4 : 5);
      if (H.placeOf(c, H.turnsFor('bots', arms, wide, c), arms) !== want) wrong.push(arms + '/' + c);
    }
    ok(!wrong.length, 'every colour comes to the bottom left' + (wrong.length ? ' (not: ' + wrong.join() + ')' : ''));
    ok(!/value: 'people', label: C\.t\('people'\)/.test(html), 'the two-way switch is gone');
    // `var first` in finish() hid the helper of that name, and no game against bots could end
    const page = html.slice(html.indexOf('ENGINE END'));
    const helpers = [...page.matchAll(/^  function (\w+)\(/gm)].map((m) => m[1]);
    const hidden = helpers.filter((n) => new RegExp('\\bvar ' + n + '\\b').test(page));
    ok(helpers.length > 20 && helpers.includes('humanSeat') && !hidden.length, 'no local variable hides a helper of the page' + (hidden.length ? ': ' + hidden.join() : ''));
  }

  return { testLudoTeams, testLudoSeats, testLudoSeatView };
};
