'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1378: 37 games timed a game with Date.now() and had no pause hook, so their clock ran on while
  // the rules were open or the app was in the background. The core's Chogan.now() stands still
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
    // every game measures play time either with the paused clock or through its own pause hook
    const games = T.games();
    ok(games.length > 0, 'the catalogue lists games');
    const timing = /startedAt|elapsed|runningSince|wonAt/;
    let onClock = 0;
    const wall = games.filter((g) => {
      const h = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8');
      if (/C\.now\(\)/.test(h)) onClock++;
      if (/C\.onPause\(/.test(h)) return false;
      return h.split('\n').some((l) => timing.test(l) && /Date\.now\(\)/.test(l));
    }).map((g) => g.id);
    ok(onClock >= 37, 'games time their play with the paused clock (' + onClock + ')');
    ok(wall.length === 0, 'no game without a pause hook times its play with the wall clock (' + wall.join(', ') + ')');
    // a game with its own pause hook shifts its start itself; the paused clock would shift it twice
    const both = games.filter((g) => {
      const h = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8');
      return /C\.onPause\(/.test(h) && /C\.now\(\)/.test(h);
    }).map((g) => g.id);
    ok(both.length === 0, 'no game uses both its own pause hook and the paused clock (' + both.join(', ') + ')');
  }
  return { testPausedClock };
};
