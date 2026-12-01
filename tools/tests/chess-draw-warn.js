'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;

  // #1367: chess already drew on a third repetition and on fifty moves; what it lacked
  // was a word before it happened. These checks keep the rules and prove the warning.
  function testChessDrawWarn() {
    head('Chess: warning before a draw (#1367)');
    const t0 = Date.now();
    const E = loadEngine('chess', 'ChessEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/chess/index.html'), 'utf8');
    const warn = typeof E.drawWarn === 'function' ? E.drawWarn : () => ({ repeats: 0, left: 0 });

    // knights out and back: the start position comes back after every four plies
    const play = (fens, from, to) => {
      const S = E.parse(fens[fens.length - 1]);
      const m = E.legal(S).find((x) => E.sqName(x.from) === from && E.sqName(x.to) === to);
      if (!m) return false;
      fens.push(E.fen(E.make(S, m)));
      return true;
    };
    const fens = [E.START];
    const loop = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
    let legal = true;
    ok(warn(fens).repeats === 1 && warn(fens).left === 100, 'the start position counts once, with fifty full moves to go');
    for (const [a, b] of loop) legal = play(fens, a, b) && legal;
    ok(legal && warn(fens).repeats === 2 && !E.status(fens).over, 'the start position a second time is warned about, not drawn (' + warn(fens).repeats + ')');
    for (const [a, b] of loop) legal = play(fens, a, b) && legal;
    ok(legal && E.status(fens).over && E.status(fens).reason === 'repetition', 'the third time is still a draw by repetition');
    const mid = fens.slice(0, 3);
    ok(warn(mid).repeats === 1, 'a position seen once is not warned about');

    // fifty moves: the countdown follows the half-move clock of the position on the board
    const quiet = ['8/8/4k3/8/8/4K3/8/7R w - - 79 60', '8/8/4k3/8/8/4K3/8/7R w - - 80 60', '8/8/4k3/8/8/4K3/8/7R w - - 99 60'];
    ok(warn([quiet[0]]).left === 21 && warn([quiet[1]]).left === 20 && warn([quiet[2]]).left === 1, 'the plies left before the fifty-move rule are counted from the clock');
    ok(E.status(['8/8/4k3/8/8/4K3/8/7R w - - 100 60']).reason === 'fifty', 'a clock of a hundred plies is still a fifty-move draw');

    // speed: a long game is counted quickly, since the status line asks on each new position
    const long = [E.START];
    for (let i = 0; i < 40; i++) play(long, loop[i % 4][0], loop[i % 4][1]);
    const t1 = Date.now();
    for (let i = 0; i < 200; i++) warn(long);
    ok(Date.now() - t1 < 1500, 'counting repetitions is cheap (' + (Date.now() - t1) + ' ms for 200 counts of a 41-position game)');

    // the page: only outside puzzles, in every language, worked out once per position
    ok(/if \(isPz\(\)\) status\.textContent = pzStatus\(\);/.test(html) && (html.match(/drawWarnText\(\);/g) || []).length === 2,
      'the warning is added to the player and two-player status lines, never to a puzzle');
    ok(/C\.t\('repWarn'\)/.test(html) && /C\.t\('fiftyWarn', \{ n:/.test(html) && /warnMemo\.at !== at/.test(html), 'the warning names repetition or the moves left, once per position');
    const langs = LOCALE_CODES.filter((l) => new RegExp('\\n {6}' + l + ': \\{[\\s\\S]*?repWarn: \'[^\']+\', fiftyWarn: \'[^\']*\\{n\\}[^\']*\'').test(html));
    ok(langs.length === LOCALE_CODES.length, 'both warnings exist in every language (' + langs.length + ' of ' + LOCALE_CODES.length + ')');
    ok(Date.now() - t0 < 3000, 'the chess draw warning tests finish in under 3 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testChessDrawWarn };
};
