// Last Tile (#2004): equal neighbouring tiles merge at the drop square until one is left.
// Every board is grown backwards, so a bot must be able to win each one by the real rules.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  const E = () => loadEngine('lasttile', 'LastTileEngineFactory');
  const sum = (b) => b.reduce((a, v) => a + v, 0);
  const power = (v) => v > 0 && (v & (v - 1)) === 0;

  // plays a line move by move through merge(); null as soon as a move is illegal
  function play(e, b, line) {
    for (const [a, to] of line) { b = e.merge(b, a, to); if (!b) return null; }
    return b;
  }

  function testRules() {
    head('Last Tile: merging, dead ends and the search (#2004)');
    const e = E();
    const b = [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4];
    ok(e.merge(b, 0, 1)[1] === 4 && e.merge(b, 0, 1)[0] === 0 && b[0] === 2, 'the sum lands on the drop square, the old square empties and the board given is not changed');
    ok(e.merge(b, 1, 0)[0] === 4, 'the other direction leaves the sum on the other square');
    ok(!e.merge(b, 0, 4) && !e.merge(b, 0, 2) && !e.merge(b, 1, 15), 'an empty square and a far tile refuse');
    const d = [2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    ok(!e.merge(d, 0, 1) && e.dead(d) && !e.won(d), 'different neighbours do not merge, and that is a dead end');
    ok(!e.canMerge([0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 3, 4), 'the end of one row and the start of the next are not neighbours');
    ok(e.won([0, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'one tile left is a win');
    const apart = [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2];
    ok(!e.joined(apart) && e.solve(apart).none === true, 'two islands can never be finished, and the search says so');
    ok(e.solve(b).none === true, 'two tiles that do not touch have no line');
    const small = e.solve([4, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    ok(small.moves && small.moves.length === 2 && e.won(play(e, [4, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], small.moves)), 'the search finds a winning line');
    ok(e.solve(e.level(5, 'hard', 0).board, 1).gaveUp === true, 'a search out of budget says it gave up, not that there is no line');
    ok(e.replay([2, 2, 0, 0], [[0, 1]]).board[1] === 4 && e.replay([2, 2, 0, 0], [[0, 2]]) === null && e.replay([2, 2, 0, 0], 'x') === null, 'a saved line replays by the rules or is refused');
    ok(e.stars(0, false) === 3 && e.stars(2, false) === 2 && e.stars(0, true) === 1, 'stars: clean, with undo, with a hint');
  }

  function testBoards() {
    head('Last Tile: a bot wins every level and daily boards (#2004)');
    const e = E();
    let levels = 0, won = 0, shape = 0, searched = 0, found = 0;
    const seen = new Set();
    for (const n of e.SIZES) {
      e.DIFFS.forEach((diff, d) => {
        for (let i = 0; i < e.PER; i++) {
          const g = e.level(n, diff, i), end = play(e, g.board, g.line);
          levels++;
          if (end && e.won(end) && sum(end) === sum(g.board)) won++;
          if (g.board.length === n * n && e.count(g.board) === e.COUNT[n][d] && g.board.every((v) => v === 0 || power(v)) && e.joined(g.board)) shape++;
          seen.add(g.board.join());
          // the bot that does not know the grown line: it has only the rules and the search
          if (n < 6 || i < 4) {
            searched++;
            const r = e.solve(g.board);
            if (r.moves && e.won(play(e, g.board, r.moves) || [])) found++;
          }
        }
      });
    }
    ok(levels === 216 && won === levels, 'all ' + levels + ' levels are won by their own line (' + won + ')');
    ok(shape === levels, 'every board has its tile count, powers of two and one group (' + shape + ')');
    ok(seen.size === levels, 'no two levels are the same board (' + seen.size + ')');
    ok(searched === 156 && found === searched, 'the search alone wins ' + found + ' of ' + searched + ' boards');
    ok(e.level(6, 'hard', 3).board.join() === E().level(6, 'hard', 3).board.join(), 'a level is the same board on every device');
    const days = ['2026-12-28', '2026-12-29', '2027-01-01'].map((s) => e.generate(5, 'medium', e.hash('x' + s)));
    ok(days.every((g) => e.won(play(e, g.board, g.line))) && new Set(days.map((g) => g.board.join())).size === 3, 'daily boards differ by seed and are solvable');
  }

  function testPage() {
    head('Last Tile: the page and its catalogue entry (#2004)');
    const page = fs.readFileSync(path.join(ROOT, 'www/games/lasttile/index.html'), 'utf8');
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((x) => x.id === 'lasttile');
    ok(!!g && g.cat === 'puzzle' && g.people === 1 && g.color === '#4B457E', 'listed as a one-player puzzle');
    ok(page.includes("var C = window.Chogan, E = LastTileEngineFactory(), ACCENT = '#4B457E'") && page.includes("accent: '#4B457E'"), 'the page draws with the listed colour');
    for (const id of ['lx-win', 'lx-clean', 'lx-set']) ok(page.includes("unlock('" + id + "')"), 'the page can unlock ' + id);
    ok(/C\.daily\('lasttile', what\.daily\)\.seed/.test(page) && /C\.stats\.daily\('lasttile'/.test(page), 'the daily puzzle takes the core seed and records the day');
    ok(/ctx\.autosave\(/.test(page) && /ctx\.tutorialIfNew\(TUT\)/.test(page) && /C\.undoKey\(e\)/.test(page) && /C\.keyIs\(e, 'h'\)/.test(page), 'save, tutorial, undo and hint keys are wired');
  }

  return { testRules, testBoards, testPage };
};
