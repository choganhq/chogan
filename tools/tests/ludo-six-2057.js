'use strict';
// Six players in Ludo (#2057): a board of six arms, asked for by people used to the one of
// Ludo King. It is a second engine made by the same factory, so the board of four must not
// notice it (ludo-flight-1956.js pins that one by digest).
module.exports = function (T) {
  const { ok, head, rng, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/ludo/index.html'), 'utf8');
  const cut = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); return a >= 0 && b > a ? html.slice(a, b) : ''; };

  function engine(arms) {
    const sb = { self: {}, module: { exports: {} } };
    vm.runInNewContext(cut('/* ==== ENGINE START ==== */', '/* ==== ENGINE END ==== */') + ';this.F = LudoEngineFactory;', sb);
    return sb.F(arms);
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mid = (q) => [q[0] + 0.5, q[1] + 0.5];

  function testLudoSixBoard() {
    head('Ludo for six: the squares of the six-arm board (#2057)');
    const E = engine(6), four = engine();
    ok(four.TRACK.length === 52 && four.HOME === 56 && four.SEATS[4].length === 4 && !four.SEATS[6], 'the usual board still has 52 squares, home at 56 and seats for 2 to 4');
    ok(E.TRACK.length === 78 && E.HOME === 82 && E.LAST === 76, 'the six-arm loop has 78 squares and home is 82 steps from a start (' + E.TRACK.length + ', ' + E.HOME + ')');
    ok(!!(E.SEATS && E.SEATS[6]) && [...E.SEATS[6]].join() === '0,1,2,3,4,5', 'it seats six');
    if (E.arms !== 6) return;
    const all = E.TRACK.map(mid);
    for (let c = 0; c < 6; c++) for (let p = 77; p < 82; p++) all.push(mid(E.cell(c, p)));
    ok(all.length === 108 && all.every((q) => q.every(Number.isFinite)), 'it has 108 squares, 78 on the loop and 5 in each home column (' + all.length + ')');
    let near = 9, far = 0;
    all.forEach((q, i) => { far = Math.max(far, dist(q, [9, 9])); for (let j = 0; j < i; j++) near = Math.min(near, dist(q, all[j])); });
    ok(near > 0.999 && far < 8.7, 'no two squares overlap and all lie on the round board (closest ' + near.toFixed(3) + ', farthest ' + far.toFixed(2) + ')');
    // where two arms meet the step is a diagonal one, as on the board of four (1.414 there)
    const gaps = E.TRACK.map((q, i) => dist(q, E.TRACK[(i + 1) % E.TRACK.length]));
    ok(gaps.filter((d) => Math.abs(d - 1) < 1e-9).length === 72 && Math.max(...gaps) < Math.SQRT2, 'each square of the loop touches the next one (longest step ' + Math.max(...gaps).toFixed(3) + ')');
    const turn = (q) => { const m = mid(q), x = m[0] - 9, y = m[1] - 9, s = Math.sin(Math.PI / 3); return [9 + x / 2 - y * s, 9 + x * s + y / 2]; };
    const off = E.TRACK.filter((q, i) => dist(turn(q), mid(E.TRACK[(i + 13) % 78])) > 1e-9).length;
    ok(off === 0, 'every arm is the one before it turned by a sixth, so no seat has a longer way');
    let bad = 0;
    for (let c = 0; c < 6; c++) {
      if (dist(E.cell(c, 0), E.TRACK[c * 13]) > 1e-9) bad++;
      for (let p = 76; p < 81; p++) if (Math.abs(dist(E.cell(c, p), E.cell(c, p + 1)) - 1) > 1e-9) bad++;
      if (dist(mid(E.cell(c, 81)), [9, 9]) > 3.2) bad++;
    }
    ok(bad === 0, 'a token starts on its colour\'s square and its home column runs straight from the tip to the middle');
    const safe = []; for (let i = 0; i < 78; i++) if (E.isSafe(i)) safe.push(i);
    ok(safe.join() === '0,8,13,21,26,34,39,47,52,60,65,73', 'two safe squares to each arm: ' + safe.join());
  }

  function testLudoSixPlay() {
    head('Ludo for six: rules, bots and whole games (#2057)');
    const E = engine(6), S = () => E.newGame(6, 2, true);
    ok(E.arms === 6, 'the factory makes a six-arm engine');
    if (E.arms !== 6) return;
    ok(S().pos.length === 6 && S().fly === undefined, 'six seats, and flying chess stays a rule of the four-arm board');
    const at = (fn) => { const s = S(); fn(s); return s; };
    ok(E.moves(S(), 5).length === 0 && E.moves(S(), 6).length > 0, 'a six brings a token out, nothing else does');
    let r = E.play(at((s) => { s.pos[0][0] = 75; }), 0, 2);
    ok(r.state.pos[0][0] === 77 && r.state.turn === 1, 'past the last square of the loop a token turns into its column');
    r = E.play(at((s) => { s.pos[0][0] = 78; }), 0, 4);
    ok(r.home === true && r.state.pos[0][0] === 82, 'and reaches home on step 82');
    ok(E.moves(at((s) => { s.pos[0] = [78, 82]; }), 5).length === 0, 'home needs the exact roll');
    // seat 5 starts on square 65: its 20th step is square 85 - 78 = 7
    r = E.play(at((s) => { s.pos[0][0] = 4; s.pos[5][0] = 20; }), 0, 3);
    ok(r.captured.length === 1 && r.captured[0].seat === 5 && r.state.pos[5][0] === -1, 'the sixth player is captured where its way meets the first one\'s');
    r = E.play(at((s) => { s.pos[0][0] = 4; s.pos[5][0] = 21; }), 0, 4);
    ok(r.captured.length === 0, 'but not on a star');
    ok(E.pass(at((s) => { s.turn = 5; })).turn === 0, 'after the sixth player the first one plays');

    const run = (tokens, level, seed) => {
      const rand = rng(seed); let s = E.newGame(6, tokens), n = 0;
      while (s.winner < 0 && n < 6000) {
        const v = E.roll(rand); n++;
        if (E.dead(s, v)) { s = E.pass(s); continue; }
        const p = E.play(s, E.think(s, v, level, rand), v);
        if (!p) return { n: -1, s };
        s = p.state;
      }
      return { n, s };
    };
    const t0 = Date.now(), wins = [0, 0, 0, 0, 0, 0], games = [];
    for (let i = 0; i < 60; i++) games.push(run(2, i % 2 ? 'easy' : 'medium', 100 + i));
    for (let i = 0; i < 6; i++) games.push(run(4, 'medium', 500 + i));
    games.push(run(2, 'hard', 7));
    const done = games.filter((g) => g.s.winner >= 0 && g.s.pos[g.s.winner].every((p) => p === 82));
    ok(games.length === 67 && done.length === 67, 'every bot game ends with all the winner\'s tokens home (' + done.length + ' of ' + games.length + ', ' + (Date.now() - t0) + ' ms)');
    done.forEach((g) => { wins[g.s.winner]++; });
    ok(wins.every((w) => w > 0), 'and every seat wins some of them: ' + wins.join(', '));
    const back = JSON.parse(JSON.stringify(run(2, 'medium', 3).s));
    ok(Object.keys(back).sort().join() === Object.keys(engine().newGame(4, 2)).sort().join(), 'a six-player game has the fields of any other, so a save keeps its shape');
  }

  function testLudoSixPage() {
    head('Ludo for six: the option, the seats and the saved game (#2057)');
    ok(/if \(\[2, 3, 4, 6\]\.indexOf\(prefs\.players\) < 0\)/.test(html) && /g && \[2, 3, 4, 6\]\.indexOf\(g\.players\) >= 0/.test(html) && /segmented\(\[2, 3, 4, 6\]\.map/.test(html),
      'six is offered in the settings, remembered, and a saved game of six is accepted');
    ok(/if \(o\.players !== 6\) prefs\.fly = !!o\.fly;/.test(html), 'a game of six does not switch flying chess off for the next one of four');
    const words = [...html.matchAll(/^ {8}players: '([^']+)', players6: '([^']+)',/gm)];
    ok(words.length === LOCALE_CODES.length && words.some((w) => w[2] === 'graczy') && words.some((w) => w[2] === 'игроков'), 'every language has its word after a six (' + words.length + ')');
    const sb = { Math };
    let H = null;
    try {
      vm.runInNewContext(cut('  function turnsFor(', '  /* ----') + ';this.H = { turnsFor, placeOf, toScreen, toBoard };', sb);
      H = sb.H;
    } catch (e) { /* reported below */ }
    ok(!!H, 'the view helpers run on their own');
    if (!H) return;
    ok(H.turnsFor('people') === 0 && H.turnsFor('bots') === 3 && H.placeOf(2, 3) === 1, 'the board of four is turned as before');
    // the middle of a home, written out here: 30 degrees clockwise of its arm, arm 0 at the left
    const home = (c) => { const a = Math.PI * (7 + 2 * c) / 6; return [9 + Math.cos(a) * 6.95, 9 + Math.sin(a) * 6.95]; };
    const wrong = [];
    for (const mode of ['people', 'bots']) for (const wide of [false, true]) {
      const turns = H.turnsFor(mode, 6, wide), P = [];
      for (let c = 0; c < 6; c++) P[H.placeOf(c, turns, 6)] = H.toScreen(home(c), 18, turns, 6);
      const x = (i) => P[i][0], y = (i) => P[i][1], name = mode + (wide ? ' wide' : ' tall');
      if (P.filter(Boolean).length !== 6) { wrong.push(name + ': seats share a place'); continue; }
      const fits = wide
        ? [0, 5, 4].every((i) => x(i) < 6) && [1, 2, 3].every((i) => x(i) > 12) && y(0) < y(5) && y(5) < y(4) && y(1) < y(2) && y(2) < y(3)
        : [0, 1, 2].every((i) => y(i) < 6) && [3, 4, 5].every((i) => y(i) > 12) && x(0) < x(1) && x(1) < x(2) && x(5) < x(4) && x(4) < x(3);
      if (!fits) wrong.push(name);
      if (mode === 'bots' && H.placeOf(0, turns, 6) !== (wide ? 4 : 5)) wrong.push(name + ': red is not at the bottom left');
      const q = [3.2, 11.7], b = H.toBoard(H.toScreen(q, 18, turns, 6), 18, turns, 6);
      if (dist(q, b) > 1e-9) wrong.push(name + ': a point does not come back');
    }
    ok(!wrong.length, 'every card stands beside its own home, on tall and wide screens' + (wrong.length ? '; wrong: ' + wrong.join('; ') : ''));
    const css = html.slice(0, html.indexOf('</style>'));
    const rows = 'grid-template-areas: "top fit st" "p0 fit p1" "p5 fit p2" "p4 fit p3"';
    ok(css.split(rows).length === 3 && css.includes('.ch-nocq .ch-gamemain.ch-wide .lu-table--six {'), 'the wide table of six also works without container queries');
    ok(/--lu-c4: #[0-9A-F]{6}; --lu-c5: #[0-9A-F]{6};/i.test(css) && ['lu-c4', 'lu-c5'].every((k) => css.includes('html[data-colors="eink"] .lu-player[style*="' + k + '"] .lu-player__dot')), 'the two new colours have a fill of their own on e-ink');
  }

  return { testLudoSixBoard, testLudoSixPlay, testLudoSixPage };
};
