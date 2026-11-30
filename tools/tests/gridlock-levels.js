'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  // #1361: Gridlock had no way back to an earlier level, so a level could not be played again
  // for a better score. The level badge now opens a list of every level reached.
  function testGridlockLevels() {
    head('Gridlock: choose an earlier level (#1361)');
    const E = loadEngine('gridlock', 'GridlockEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/gridlock/index.html'), 'utf8');
    ok(typeof E.openLevels === 'function' && typeof E.nextLevel === 'function' && typeof E.recordStars === 'function' && typeof E.starsOf === 'function',
      'the engine lists the open levels, the next level and the stars');

    // every level up to the one reached can be opened, and nothing past it
    const P = E.progress();
    ok(E.openLevels(P).join() === '1', 'a new player has level 1 only');
    [1, 2, 3, 4, 5, 6].forEach((L) => E.levelDone(P, L));
    const open = E.openLevels(P);
    ok(open.length === 7 && open[0] === 1 && open[6] === 7, 'after six levels, levels 1 to 7 are open (' + open.join() + ')');

    // replaying an earlier level gives no second hint gift and does not move the progress back
    const before = JSON.stringify(P);
    E.levelDone(P, 3);
    ok(JSON.stringify(P) === before, 'clearing level 3 again changes nothing in the progress record');
    ok(E.nextLevel(P, 3) === 4, 'after a replayed level 3, Next opens level 4');
    ok(E.nextLevel(P, 6) === 7 && E.nextLevel(P, 7) === 7, 'Next never goes past the level reached');

    // stars: the best result per level is kept, a worse replay does not lower it
    ok(E.starsOf(5, 5) === 3 && E.starsOf(7, 5) === 2 && E.starsOf(9, 5) === 1, 'stars: 3 at the fewest moves, 2 within half again, 1 above');
    const B = {};
    E.recordStars(B, 3, 1); E.recordStars(B, 3, 3); E.recordStars(B, 3, 2);
    ok(B['3'] === 3 && Object.keys(B).length === 1, 'a level keeps its most stars (' + JSON.stringify(B) + ')');

    // the page: the badge opens the list, the list is saved apart from the progress record,
    // Next follows the replayed level, and a replay in progress survives a reload
    ok(/class: 'ch-badge ch-badge--accent gl-lvbtn', type: 'button'/.test(html) && /lb\.addEventListener\('click', showLevels\)/.test(html),
      'the level badge is a button that opens the level list');
    ok(/E\.openLevels\(prog\)/.test(html), 'the list shows every open level');
    ok(/ctx\.store\.set\('stars', stars\)/.test(html) && !/prog\.stars/.test(html), 'stars are saved under their own key, the progress record keeps its shape');
    ok(/onAgain: S\.daily \? null : function \(\) \{ newGame\(next\); \}/.test(html), 'Next level opens the level after the one just played');
    ok(/resume\.level >= 1 && resume\.level <= prog\.level/.test(html) && !/resume\.level !== prog\.level/.test(html), 'a replayed level in progress is resumed, not dropped');
    ok(/if \(!S \|\| S\.daily \|\| busy\) return;/.test(html), 'the daily board has no level list');
    ok(/C\.keyIs\(e, 'l'\)/.test(html), 'L opens the level list from the keyboard');

    const block = (c) => (new RegExp('\\n      ' + c + ': \\{\\n([^]*?)\\n      \\}').exec(html) || ['', ''])[1];
    const found = LOCALE_CODES.filter((c) => /chooseLevel: '[^']+'/.test(block(c)));
    ok(LOCALE_CODES.length > 0 && found.length === LOCALE_CODES.length, '«Choose a level» in every language (' + found.length + '/' + LOCALE_CODES.length + ')');
  }
  // #1361 also asked to look at other level games: Breakout, Claw, Pachinko, Pegfall and Star Raid
  // already had a level list; Way Out did not, so it gets the same badge and list (without stars).
  function testWayOutLevels() {
    head('Way Out: choose an earlier level (#1361)');
    const E = loadEngine('wayout', 'WayOutEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/wayout/index.html'), 'utf8');
    ok(typeof E.openLevels === 'function' && typeof E.nextLevel === 'function', 'the engine lists the open levels and the next level');
    const P = E.progress();
    ok(typeof E.openLevels === 'function' && E.openLevels(P).join() === '1', 'a new player has level 1 only');
    for (let L = 1; L <= 4; L++) E.levelDone(P, L);
    const open = typeof E.openLevels === 'function' ? E.openLevels(P) : [];
    ok(open.length === P.level && open[0] === 1 && open[open.length - 1] === P.level, 'every level up to the one reached is open (' + open.join() + ', reached ' + P.level + ')');
    const before = JSON.stringify(P);
    E.levelDone(P, 2);
    ok(JSON.stringify(P) === before, 'clearing level 2 again changes nothing in the progress record');
    ok(typeof E.nextLevel === 'function' && E.nextLevel(P, 2) === 3 && E.nextLevel(P, P.level) === P.level, 'Next follows the replayed level and never passes the level reached');
    ok(/class: 'ch-badge ch-badge--accent wo-lvbtn', type: 'button'/.test(html) && /lb\.addEventListener\('click', showLevels\)/.test(html),
      'the level badge is a button that opens the level list');
    ok(/onAgain: S\.daily \? null : function \(\) \{ newGame\(next\); \}/.test(html), 'Next level opens the level after the one just played');
    ok(/resume\.level >= 1 && resume\.level <= prog\.level/.test(html), 'a replayed level in progress is resumed, not dropped');
    ok(/if \(!S \|\| S\.daily \|\| S\.done\) return;/.test(html), 'the daily board has no level list');
    ok(/C\.keyIs\(e, 'l'\)/.test(html), 'L opens the level list from the keyboard');
    const block = (c) => (new RegExp('\\n      ' + c + ': \\{\\n([^]*?)\\n      \\}').exec(html) || ['', ''])[1];
    const found = LOCALE_CODES.filter((c) => /chooseLevel: '[^']+'/.test(block(c)));
    ok(LOCALE_CODES.length > 0 && found.length === LOCALE_CODES.length, '«Choose a level» in every language (' + found.length + '/' + LOCALE_CODES.length + ')');
  }
  return { testGridlockLevels, testWayOutLevels };
};
