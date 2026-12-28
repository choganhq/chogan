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
    const stranded = [1, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    ok(e.dead(apart) && e.moves(apart).length > 0, 'islands are a dead end at once, though moves remain');
    ok(e.joined(stranded) && e.moves(stranded).length > 0 && e.dead(stranded), 'a smallest tile with no equal neighbour is a dead end too');
    ok(!e.dead([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'two equal neighbours are not');
    ok(e.solve(e.level(5, 'hard', 0).board, 1).gaveUp === true, 'a search out of budget says it gave up, not that there is no line');
    ok(e.replay([2, 2, 0, 0], [[0, 1]]).board[1] === 4 && e.replay([2, 2, 0, 0], [[0, 2]]) === null && e.replay([2, 2, 0, 0], 'x') === null, 'a saved line replays by the rules or is refused');
    ok(e.stars(0, false) === 3 && e.stars(2, false) === 2 && e.stars(0, true) === 1, 'stars: clean, with undo, with a hint');
  }

  function testBoards() {
    head('Last Tile: a bot wins every level and daily boards (#2004)');
    const e = E();
    let levels = 0, won = 0, full = 0, total = 0, found = 0;
    const seen = new Set(), effort = {}, spread = {};
    for (const n of e.SIZES) {
      e.DIFFS.forEach((diff, d) => {
        const key = n + '-' + d;
        effort[key] = 0; spread[key] = 0;
        for (let i = 0; i < e.PER; i++) {
          const g = e.level(n, diff, i), end = play(e, g.board, g.line);
          levels++;
          if (end && e.won(end) && sum(end) === sum(g.board) && g.line.length === n * n - 1) won++;
          if (g.board.length === n * n && g.board.every(power)) full++;
          if (power(sum(g.board))) total++;
          seen.add(g.board.join());
          // the bot that does not know the grown line: it has only the rules and the search
          const r = e.solve(g.board);
          if (r.moves && e.won(play(e, g.board, r.moves) || [])) found++;
          effort[key] += e.effort(g.board, e.rng(i + 1), 8);
          spread[key] += Math.log2(sum(g.board));
        }
      });
    }
    ok(levels === 216 && won === levels, 'all ' + levels + ' levels are won by their own line (' + won + ')');
    ok(full === levels, 'every square of every level starts with a tile (' + full + ' of ' + levels + ')');
    ok(total === levels, 'each board sums to one power of two, the last tile (' + total + ')');
    ok(seen.size === levels, 'no two levels are the same board (' + seen.size + ')');
    ok(found === levels, 'the search alone wins ' + found + ' of ' + levels + ' boards');
    for (const n of e.SIZES) {
      const at = [0, 1, 2].map((d) => Math.round(effort[n + '-' + d] / e.PER));
      ok(at[0] < at[1] && at[1] < at[2] && spread[n + '-0'] < spread[n + '-1'] && spread[n + '-1'] < spread[n + '-2'], n + 'x' + n + ' gets harder: search effort ' + at.join(' < ') + ', and the values spread wider');
    }
    ok(e.level(6, 'hard', 3).board.join() === E().level(6, 'hard', 3).board.join(), 'a level is the same board on every device');
    const days = ['2026-12-28', '2026-12-29', '2027-01-01'].map((s) => e.daily(e.hash('x' + s)));
    ok(days.every((g) => g.board.length === 16 && g.board.every(power) && sum(g.board) === 256 && e.won(play(e, g.board, g.line))) && new Set(days.map((g) => g.board.join())).size === 3, 'daily boards are full 4x4 boards that add up to 256, differ by seed and are solvable');
  }

  function testPage() {
    head('Last Tile: the page and its catalogue entry (#2004)');
    const page = fs.readFileSync(path.join(ROOT, 'www/games/lasttile/index.html'), 'utf8');
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((x) => x.id === 'lasttile');
    ok(!!g && g.cat === 'puzzle' && g.people === 1 && g.color === '#39484B', 'listed as a one-player puzzle');
    ok(page.includes("var C = window.Chogan, E = LastTileEngineFactory(), ACCENT = '#39484B'") && page.includes("accent: '#39484B'"), 'the page draws with the listed colour');
    for (const id of ['lx-win', 'lx-clean', 'lx-set']) ok(page.includes("unlock('" + id + "')"), 'the page can unlock ' + id);
    ok(!/\.ch-fit > \.lt-box \{[^}]*height: 100%/.test(page) && /\.ch-fit > \.lt-box \{ aspect-ratio: 1;/.test(page), 'the board stays square when the other rows take more room');
    ok(/c\.b\.setAttribute\('data-go'/.test(page) && /\.lt-cell--hint\[data-go="up"\]::after/.test(page), 'the hint shows which tile goes onto which');
    ok(/prog\.asked\[askKey\(cur\)\] = 1/.test(page) && /hinted = !!prog\.asked\[askKey\(cur\)\]/.test(page), 'a hint is remembered for its puzzle after switching away');
    ok(/E\.daily\(C\.daily\('lasttile', what\.daily\)\.seed\)/.test(page) && /C\.stats\.daily\('lasttile'/.test(page), 'the daily puzzle takes the core seed and records the day');
    ok(/ctx\.autosave\(/.test(page) && /ctx\.tutorialIfNew\(TUT\)/.test(page) && /C\.undoKey\(e\)/.test(page) && /C\.keyIs\(e, 'h'\)/.test(page), 'save, tutorial, undo and hint keys are wired');
  }

  // The numbers stayed at 26px on a desktop board 850px wide, lost in 200px tiles
  function testDigits() {
    head('Last Tile: the numbers grow with the board');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/lasttile/index.html'), 'utf8');
    for (const [sel, px] of [['.lt-tile', 26], ['.lt-board[data-n="5"] .lt-tile', 22], ['.lt-board[data-n="5"] .lt-d4', 17], ['.lt-board[data-n="6"] .lt-tile', 19], ['.lt-board[data-n="6"] .lt-d4', 14]]) {
      const esc = sel.replace(/[.[\]]/g, '\\$&');
      const rule = html.match(new RegExp('^\\s*' + esc + ' \\{[^}]*\\}', 'm'));
      ok(rule && new RegExp('font-size: ' + px + 'px; font-size: max\\(' + px + 'px, [\\d.]+cqmin\\);').test(rule[0]), sel + ' scales with the board and keeps ' + px + 'px for old WebViews');
    }
    const sums = fs.readFileSync(path.join(ROOT, 'www/games/sums/index.html'), 'utf8');
    const cap = sums.match(/w \/ \(S\.n \+ 1\) \* 0\.42, (\d+)\)/);
    ok(cap && +cap[1] >= 64, 'Sums: the cap on the digits does not stop them at 34px on a desktop board (#2008)');
  }

  return { testRules, testBoards, testPage, testDigits };
};
