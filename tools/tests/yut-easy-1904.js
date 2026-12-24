'use strict';
// #1904: Easy Yut Nori always took a capture or a way home, and beat a player who moves at
// random in about three full games out of four. It now does so about half the time.
module.exports = function (T) {
  const { ok, head, loadEngine, rng } = T;
  function testYutEasy1904() {
    head('Yut Nori: Easy can be beaten (#1904)');
    const E = loadEngine('yut', 'YutEngineFactory');
    const GAMES = 300;
    // Easy against a player that picks any legal move; seats alternate who throws first.
    const rate = (tokens) => {
      let won = 0, done = 0;
      for (let g = 0; g < GAMES; g++) {
        const r = rng(7000 + g), easy = g % 2;
        let S = E.newGame(tokens), n = 0;
        while (S.winner < 0 && n++ < 3000) {
          if (S.cast > 0) { S = E.applyThrow(S, E.value(E.throwSticks(r))); continue; }
          const l = E.options(S);
          const m = S.turn === easy ? E.think(S, 'easy', r) : l[Math.floor(r() * l.length)];
          S = E.play(S, m.from, m.v).state;
        }
        if (S.winner >= 0) done++;
        if (S.winner === easy) won++;
      }
      return { done, pct: won / GAMES * 100 };
    };
    const full = rate(4), quick = rate(2);
    ok(full.done === GAMES && quick.done === GAMES, 'every game finishes');
    ok(full.pct >= 50 && full.pct <= 65, 'full game: Easy wins 50-65% against random moves (' + full.pct.toFixed(1) + '%)');
    ok(quick.pct >= 50 && quick.pct <= 65, 'quick game: Easy wins 50-65% against random moves (' + quick.pct.toFixed(1) + '%)');
  }
  return { testYutEasy1904 };
};
