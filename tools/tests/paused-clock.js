'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1378: 74 games timed a game with Date.now() and nothing stopped it, so their clock ran on while
  // the rules were open or the app was in the background (37 had no pause hook, 37 had one that
  // never touched the clock). The core's Chogan.now() stands still
  // between a pause and its resume, and those games measure with it.
  function testPausedClock() {
    head('Core: a game clock that stops while the game is paused (#1378)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const block = (/\n  var pausedSince = 0[^]*?\n  function clockGo\(\) [^\n]*\n/.exec(src) || [''])[0];
    ok(block.length > 0, 'the core has a pausable clock');
    let t = 1000;
    const sb = { Chogan: {}, Date: { now: () => t } };
    vm.createContext(sb);
    try { vm.runInContext(block + '\nthis.stop = clockStop; this.go = clockGo;', sb); } catch (e) { /* the checks below fail */ }
    const run = typeof sb.Chogan.now === 'function' && typeof sb.stop === 'function';
    ok(run, 'the clock runs on its own');
    if (run) {
      const t0 = sb.Chogan.now();
      t += 2000; ok(sb.Chogan.now() - t0 === 2000, 'it counts while the game runs');
      sb.stop(); t += 5000; ok(sb.Chogan.now() - t0 === 2000, 'it stands still while the game is paused (' + (sb.Chogan.now() - t0) + ')');
      sb.stop(); t += 1000; ok(sb.Chogan.now() - t0 === 2000, 'a second pause (rules open, then the app hidden) keeps the first mark');
      sb.go(); t += 3000; ok(sb.Chogan.now() - t0 === 5000, 'after the resume it counts on from where it stopped (' + (sb.Chogan.now() - t0) + ')');
      sb.go(); ok(sb.Chogan.now() - t0 === 5000, 'an extra resume changes nothing');
    }
    ok(/function firePause\(\) \{ clockStop\(\);/.test(src) && /function fireResume\(\) \{ clockGo\(\);/.test(src),
      'the clock stops and starts with the same pause and resume the games hear');
    const restore = (/addEventListener\('pageshow', function \(e\) \{\n    if \(!e\.persisted\) return;[^]*?\n  \}\);/.exec(src) || [''])[0];
    ok(/if \(!document\.hidden && !reading\) clockGo\(\);/.test(restore),
      'a page restored from the back/forward cache starts the clock that pagehide stopped');
    // Every game measures play time either with the paused clock or with its own pause hook.
    // These shift their start (or stop their ticker) inside their own onPause/onResume, so they keep
    // the wall clock; the paused clock under them would take the pause off twice.
    const OWN = ['blockdrop', 'bridges', 'crazyeights', 'durak', 'freecell', 'ginrummy', 'gridlock', 'hues',
      'jigsaw', 'klondike', 'koikoi', 'mahjong', 'maze', 'minesweeper', 'nainjaune', 'pairs', 'peak', 'petals',
      'quilt', 'shogi', 'sliding', 'speed', 'spider', 'sudoku', 'wayout', 'wordfall', 'xiangqi'];
    const games = T.games();
    ok(games.length > 0, 'the catalogue lists games');
    const timing = /startedAt|elapsed|runningSince|wonAt|\bstarted\b/;
    let onClock = 0;
    const wall = [], both = [], noHook = [];
    for (const g of games) {
      const h = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8');
      const clock = /C\.now\(\)/.test(h);
      if (clock) onClock++;
      const own = OWN.includes(g.id);
      if (own && !/C\.onPause\(/.test(h)) noHook.push(g.id);
      if (own && clock) both.push(g.id);
      if (!own && h.split('\n').some((l) => timing.test(l) && /Date\.now\(\)/.test(l))) wall.push(g.id);
    }
    ok(onClock >= 74, 'games time their play with the paused clock (' + onClock + ')');
    ok(wall.length === 0, 'no game times its play with the wall clock unless its own pause hook manages it (' + wall.join(', ') + ')');
    ok(noHook.length === 0, 'every game that manages its own clock has a pause hook (' + noHook.join(', ') + ')');
    ok(both.length === 0, 'no game uses both its own clock handling and the paused clock (' + both.join(', ') + ')');
  }
  return { testPausedClock };
};
