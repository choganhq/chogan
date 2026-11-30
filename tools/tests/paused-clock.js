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
      'jigsaw', 'klondike', 'koikoi', 'maze', 'minesweeper', 'nainjaune', 'pairs', 'peak', 'petals',
      'quilt', 'shogi', 'sliding', 'speed', 'spider', 'sudoku', 'wayout', 'wordfall', 'xiangqi'];
    // Every place a game reads the wall clock, counted. A search for clock-like names let a new
    // `var t0 = Date.now()` clock through, and so did a pause hook that never stopped the shown
    // countdown (#1382). Play time uses C.now(). A new read that is not play time (a bot's
    // deadline, an animation, a seed), or one inside a game's own pause handling, raises its number
    // here only after checking that no shown clock runs while the game is paused.
    const WALL = {
      apiary: 2, blockdrop: 4, bridges: 4, chess: 3, corners: 3, crazyeights: 7, durak: 6, fourfold: 2,
      fourrow: 2, freecell: 6, ginrummy: 7, gridlock: 10, hillside: 2, hop: 2, hues: 7, jigsaw: 6,
      klondike: 6, koikoi: 6, maze: 2, minesweeper: 7, motorush: 5, muncher: 1, nainjaune: 7,
      nonogram: 2, numberdrop: 2, pairs: 7, peak: 6, petals: 5, piano: 6, pipes: 2, quilt: 3, senet: 2,
      shogi: 8, sliding: 7, speed: 6, spider: 6, sudoku: 4, tanks: 1, wayout: 12, wordfall: 3,
      xiangqi: 6
    };
    const games = T.games();
    ok(games.length > 0, 'the catalogue lists games');
    const reads = (h) => (h.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').match(/\bDate\.now\b|\bnew Date\b/g) || []).length;
    let onClock = 0;
    const wall = [], both = [], noHook = [];
    for (const g of games) {
      const h = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8');
      const clock = /C\.now\(\)/.test(h);
      if (clock) onClock++;
      const own = OWN.includes(g.id);
      if (own && !/C\.onPause\(/.test(h)) noHook.push(g.id);
      if (own && clock) both.push(g.id);
      if (reads(h) !== (WALL[g.id] || 0)) wall.push(g.id + ' ' + reads(h) + ' not ' + (WALL[g.id] || 0));
    }
    ok(onClock >= 74, 'games time their play with the paused clock (' + onClock + ')');
    ok(wall.length === 0, 'no game reads the wall clock in a place nobody checked against the pause (' + wall.join(', ') + ')');
    ok(noHook.length === 0, 'every game that manages its own clock has a pause hook (' + noHook.join(', ') + ')');
    ok(both.length === 0, 'no game uses both its own clock handling and the paused clock (' + both.join(', ') + ')');
    countdown();
  }
  // #1382: Mahjong's timed countdown, run as shipped against a paused core clock.
  function countdown() {
    const h = fs.readFileSync(path.join(ROOT, 'www/games/mahjong/index.html'), 'utf8');
    const fns = (/\n  function timeLeft\(\)[^]*?(?=\n  function layoutSize)/.exec(h) || [''])[0];
    const auto = (/\n  ctx\.autosave\(function \(\) \{[^]*?\n  \}\);/.exec(h) || [''])[0];
    ok(fns.length > 0 && auto.length > 0, 'Mahjong has a countdown and an autosave to run');
    let wall = 0, clock = 0, reading = false, toasts = 0, saver = null;
    const badge = { textContent: '', classList: { toggle() {} } };
    const sb = {
      S: { timed: true, layout: 'turtle', done: false, history: [1], startedAt: 0 },
      TIME_LIMIT: { turtle: 900000 }, timeUpShown: false, prefs: {},
      top: { querySelector: () => badge }, document: { hidden: false },
      Date: { now: () => wall },
      C: { now: () => clock, reading: () => reading, time: (ms) => String(ms), t: (k) => k, ui: { toast: () => { toasts++; } } },
      ctx: { autosave: (fn) => { saver = fn; } }
    };
    vm.createContext(sb);
    vm.runInContext(fns + auto + '\nthis.tick = tickClock;', sb);
    wall = clock = 2000; sb.tick();
    ok(badge.textContent === '898000', 'the countdown runs while playing (' + badge.textContent + ')');
    reading = true; wall += 5000; sb.tick();
    ok(badge.textContent === '898000', 'the countdown stands still while the rules are open (' + badge.textContent + ')');
    const first = saver().s.elapsed;
    wall += 5000;
    const second = saver().s.elapsed;
    ok(first === 2000 && second === 2000, 'every autosave during one pause keeps the same time spent (' + first + ', ' + second + ')');
    // time ran out between the last tick and the pause
    clock = 900500; wall += 900000; sb.tick();
    ok(toasts === 0, 'no "Time is up" over the rules');
    reading = false; sb.document.hidden = true; sb.tick();
    ok(toasts === 0, 'no "Time is up" while the app is in the background');
    sb.document.hidden = false; sb.tick(); sb.tick();
    ok(toasts === 1, '"Time is up" shows once, when the player is back (' + toasts + ')');
    ok(/\n  C\.onResume\(tickClock\);/.test(h), 'the countdown is redrawn on resume');
  }
  return { testPausedClock };
};
