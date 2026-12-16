'use strict';
// #1691: the Go bot filled the top of the board with stones. Equal playout scores went to the lowest
// point index (the top-left), so with few playouts the scan order chose the moves.
module.exports = function (T) {
  const { ok, head, vm, fs, path, rng, ROOT } = T;

  function factory(html) {
    const m = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//);
    if (!m) throw new Error('go: engine markers not found');
    const sb = { self: {}, module: { exports: {} }, console };
    vm.createContext(sb);
    vm.runInContext(m[1], sb, { filename: 'go-engine.js' });
    return sb.GoEngineFactory;
  }

  function testGoTieBreak() {
    head('Go bot: equal scores are not decided by scan order (#1691)');
    const F = factory(fs.readFileSync(path.join(ROOT, 'www/games/go/index.html'), 'utf8'));
    for (const size of [13, 19]) {
      const E = F(size), N = E.N;
      let top = 0, moves = 0;
      for (const bot of [1, 2]) for (const seed of [1, 2, 3]) {
        const s = E.newState(), r = rng(seed), o = rng(seed + 99);
        for (let guard = 0, n = 0; n < 12 && guard++ < 200;) {
          if (s.turn === bot) {
            const mv = E.think(s, 'easy', r);
            if (mv >= 0) { moves++; n++; if (((mv / N) | 0) < N / 2) top++; }
            E.play(s, mv);
          } else {
            let mv, k = 0;
            do { mv = Math.floor(o() * N * N); } while (k++ < 500 && (!E.legal(s, mv) || E.isEye(s.board, mv, s.turn)));
            E.play(s, k >= 500 ? -1 : mv);
          }
        }
      }
      ok(moves >= 60, size + '×' + size + ': the bot made ' + moves + ' moves to measure');
      const share = top / moves;
      ok(share > 0.3 && share < 0.7, size + '×' + size + ': ' + Math.round(share * 100) + '% of the bot\'s moves are in the top half (an even spread is about 50%)');
    }
  }
  return { testGoTieBreak };
};
