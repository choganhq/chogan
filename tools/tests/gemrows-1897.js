'use strict';
// #1897: Gem Rows endless mode. The run has no goals and no move limit and must end on the first
// board with no legal move, with no reshuffle; the best score is kept apart from the levels.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/gemrows/index.html'), 'utf8');
  // compiled in this realm (as tools/tests/gemrows.js does) so the long runs stay fast
  const E = new Function(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1] + '\nreturn GemRowsEngineFactory;')()();

  // plays the first legal move it finds until the board is stuck
  function play(seed, cap) {
    const S = E.newEndless(seed);
    let n = 0;
    while (!S.done && n < cap) {
      const m = E.moves(S);
      if (!m.length) return { S, n, stuck: 'alive-without-moves' };
      const pick = m[(n * 7 + seed) % m.length];
      if (!E.swap(S, pick[0], pick[1])) return { S, n, stuck: 'refused' };
      n++;
    }
    return { S, n };
  }

  function testGemRowsEndless1897() {
    head('Gem Rows: endless mode ends when no move is left (#1897)');
    ok(typeof E.newEndless === 'function', 'the engine has an endless mode');
    const S0 = E.newEndless(12345);
    ok(S0.endless && E.runs(S0.gem).length === 0 && E.moves(S0).length > 0 && E.goals(S0).length === 0 && !E.won(S0), 'endless opens with no match, a move to make, no goals and nothing won');
    let ended = 0, bad = 0, total = 0, longest = 0;
    const seeds = [];
    for (let s = 1; s <= 25; s++) seeds.push(s * 7919);
    for (const seed of seeds) {
      const r = play(seed, 20000);
      total++;
      longest = Math.max(longest, r.n);
      if (r.S.done === 'over' && r.n < 20000 && !E.moves(r.S).length && !r.stuck) ended++; else bad++;
    }
    ok(total === 25 && ended === 25 && !bad, 'a bot that plays on until stuck always reaches the end (longest ' + longest + ' moves)');
    const r = play(4242, 20000);
    ok(r.S.done === 'over' && r.S.made === r.n && r.S.moves === 0 && r.S.score > 0, 'the end is "over", moves made are counted and score kept');
    ok(E.swap(r.S, 0, 1) === null, 'no move is accepted after the run is over');
    // no reshuffle in endless: a board with no move ends it
    // one sound move that leaves a dead board must end, not reshuffle: scan real runs for it
    let sawDeadEnd = false;
    for (const seed of seeds) { const t = play(seed, 20000); if (t.S.done === 'over' && E.moves(t.S).length === 0) sawDeadEnd = true; }
    ok(sawDeadEnd, 'a run ends on a board that still has no move (not reshuffled)');
    // save and restore
    const mid = E.newEndless(99);
    for (let i = 0; i < 5; i++) { const m = E.moves(mid)[0]; E.swap(mid, m[0], m[1]); }
    const snap = JSON.parse(JSON.stringify(E.snapshot(mid)));
    const back = E.restore(snap);
    ok(back && back.endless && back.gem.join() === mid.gem.join() && back.made === mid.made && back.score === mid.score && back.rng === mid.rng, 'a half-played endless run comes back as it was');
    const forged = [Object.assign({}, snap, { mv: 0 }), Object.assign({}, snap, { g: '9' + snap.g.slice(1) }), Object.assign({}, snap, { sc: -1 }), Object.assign({}, snap, { g: '0'.repeat(E.N) })];
    ok(forged.every((f) => E.restore(f) === null), 'a forged endless save is refused');
    const lvl = E.newLevel(3);
    ok(!lvl.endless && lvl.limit > 0 && E.goals(lvl).length > 0 && E.snapshot(lvl).e === undefined, 'level mode is unchanged');

    head('Gem Rows: endless page wiring (#1897)');
    const keys = ['endless', 'endlessNote', 'noMovesLeft', 'newBest', 'movesMade', 'endlessHelp'];
    const counts = keys.map((k) => [...html.matchAll(new RegExp('^ {6}' + k + ": '", 'gm'))].length);
    ok(counts.every((c) => c === 14), 'the six new strings exist in all 14 languages (' + counts.join(',') + ')');
    ok(/C\.t\('endlessHelp'\)/.test(html), 'the Help dialog shows the endless line');
    ok(/prog\.endless/.test(html) && /C\.stats\.best\('gemrows', 'endless'/.test(html), 'the best endless score is saved in the game progress and the shared stats');
  }
  return { testGemRowsEndless1897 };
};
