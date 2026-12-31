// Tilted Rows (#2066): falling four-square pieces with rigid-body physics. The promises are that
// a pile comes to rest and stays there, a well-covered row is cut out, and every round ends,
// so each is checked on the engine as shipped.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine } = T;
  const E = () => loadEngine('kajchin', 'KajchinEngineFactory');

  // play through the player's own controls; `aim` picks the column, then the piece is dropped
  function play(G, S, aim, seconds) {
    let last = null, n = 0;
    const seen = { land: 0, clear: 0, won: 0, over: 0 };
    for (let t = 0; t < seconds * 60 && !S.over && !S.won; t++) {
      if (S.phase === 'fall' && S.fall.body !== last) {
        last = S.fall.body;
        if (aim) G.move(S, aim[n++ % aim.length]);
        G.drop(S);
      }
      for (const e of G.tick(S, 1 / 60)) if (e.type in seen) seen[e.type]++;
    }
    return seen;
  }
  const picture = (S) => JSON.stringify(S.bodies.map((b) => [b.x.toFixed(6), b.y.toFixed(6), b.a.toFixed(6)]));
  // a resting board made by hand: squares given from the centre of each piece
  function board(G, pieces) {
    const S = G.create('endless', 1, 1);
    S.bodies = []; S.fall = null; S.phase = 'settle'; S.wait = 0; S.calm = 0;
    S.bodies = pieces.map((p) => G.makeBody(S, p[0], 0, p[1], p[2], p[3] || 0));
    return S;
  }
  const FLAT = [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0]];

  function testKajchinRest() {
    head('Tilted Rows: a pile comes to rest and does not creep');
    const G = E();
    const run = () => { const S = G.create('endless', 1, 5); play(G, S, [-4, 4, -2, 2, 0], 9); return S; };
    const S = run();
    ok(S.bodies.length >= 4, 'there is a pile to judge (' + S.bodies.length + ' bodies)');
    ok(picture(run()) === picture(S), 'the same seed and the same moves give the same pile');
    for (let i = 0; i < 600; i++) G.step(S);
    const pile = S.fall ? S.bodies.filter((b) => b !== S.fall.body) : S.bodies;
    ok(pile.length > 0 && pile.every((b) => b.sleep), 'every resting piece falls asleep');
    const before = pile.map((b) => [b.x, b.y]);
    for (let i = 0; i < 600; i++) G.step(S);
    ok(pile.every((b, i) => b.x === before[i][0] && b.y === before[i][1]), 'and then does not move at all');
    ok(pile.every((b) => b.rects.every((r) => r.wx - r.ex > -0.1 && r.wx + r.ex < G.W + 0.1 && r.wy + r.ey < G.H + 0.1)),
      'nothing has sunk through a wall or the floor');
    const R = G.restore(JSON.parse(JSON.stringify(G.serialize(S))));
    ok(!!R && R.bodies.length === S.bodies.length && R.cleared === S.cleared && R.phase === S.phase, 'a saved round comes back whole');
  }

  function testKajchinClear() {
    head('Tilted Rows: a covered row is cut out and pieces split');
    const G = E();
    const half = board(G, [[FLAT, 2, G.H - 0.49]]);
    ok(Math.abs(G.coverage(half)[0] - 0.5) < 0.01, 'one flat bar covers half of the bottom row');
    ok(G.fullBands(half).length === 0, 'half a row is not cleared');
    const full = board(G, [[FLAT, 2, G.H - 0.49], [FLAT, 6, G.H - 0.49]]);
    ok(G.fullBands(full).join() === '0', 'two flat bars fill the bottom row');
    let cleared = 0;
    for (let t = 0; t < 120 && !cleared; t++) for (const e of G.tick(full, 1 / 60)) if (e.type === 'clear') cleared = e.total;
    ok(cleared === 1 && full.cleared === 1 && full.score === 100, 'the round clears it and scores it');
    const upright = board(G, [[[[0, -1.5], [0, -0.5], [0, 0.5], [0, 1.5]], 4.5, G.H - 2]]);
    const gone = G.clear(upright, [1]);
    ok(gone.length === 1, 'only the square whose centre is in the row goes');
    ok(upright.bodies.map((b) => b.cells.length).sort().join() === '1,2', 'what is left splits into two bodies');
  }

  function testKajchinRounds() {
    head('Tilted Rows: rounds are won and lost by the real rules');
    const G = E();
    const lost = G.create('level', 1, 3);
    const seen = play(G, lost, null, 120);
    ok(lost.over && !lost.won && seen.over === 1, 'piling everything in the middle ends the round (' + lost.pieces + ' pieces)');
    for (const seed of [1, 2]) {
      const S = G.create('level', 1, seed);
      const got = play(G, S, [-4, 4, -2, 2, 0], 120);
      ok(S.won && got.won === 1 && S.cleared >= G.LEVELS[0].goal,
        'a bot that only spreads pieces out wins level 1, seed ' + seed + ' (' + S.cleared + ' rows, ' + S.pieces + ' pieces)');
    }
    ok(G.LEVELS.length === 6 && G.LEVELS.every((l, i) => !i || (l.goal > G.LEVELS[i - 1].goal && l.need >= G.LEVELS[i - 1].need)),
      'six levels, each asking for more');
  }

  return { testKajchinRest, testKajchinClear, testKajchinRounds };
};
