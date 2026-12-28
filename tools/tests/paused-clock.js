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
    restored(src);
    // Every game measures play time either with the paused clock or with its own pause hook.
    // These shift their start (or stop their ticker) inside their own onPause/onResume, so they keep
    // the wall clock; the paused clock under them would take the pause off twice.
    const OWN = ['blockdrop', 'bridges', 'crazyeights', 'durak', 'freecell', 'ginrummy', 'gridlock', 'hues',
      'jigsaw', 'janggi', 'klondike', 'koikoi', 'maze', 'minesweeper', 'nainjaune', 'pairs', 'peak', 'petals',
      'quilt', 'shogi', 'sittuyin', 'sliding', 'speed', 'spider', 'sudoku', 'mathdoku', 'wayout', 'wordfall', 'xiangqi'];
    // Every place a game reads the wall clock, counted. A search for clock-like names let a new
    // `var t0 = Date.now()` clock through, and so did a pause hook that never stopped the shown
    // countdown (#1382). Play time uses C.now(). A new read that is not play time (a bot's
    // deadline, an animation, a seed), or one inside a game's own pause handling, raises its number
    // here only after checking that no shown clock runs while the game is paused.
    const WALL = {
      apiary: 2, blockdrop: 4, bridges: 4, chess: 3, corners: 3, crazyeights: 7, durak: 6, fourfold: 2,
      fourrow: 2, freecell: 6, ginrummy: 7, gridlock: 10, hillside: 2, hop: 2, hues: 7, jigsaw: 6, janggi: 6,
      klondike: 6, koikoi: 6, maze: 2, minesweeper: 7, motorush: 5, muncher: 1, nainjaune: 7,
      nonogram: 2, numberdrop: 2, pairs: 7, peak: 6, petals: 5, piano: 6, pipes: 2, quilt: 3, senet: 2,
      shogi: 8, sittuyin: 7, sliding: 7, speed: 6, spider: 6, sudoku: 4, mathdoku: 3, tanks: 1, ur: 2, wayout: 14, wordfall: 3,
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
    // The two other things a clock is driven by. A new one fails here until someone has looked: a
    // clock a player can see also needs a run in shownClocks() below.
    const TICKERS = {
      // shown clocks: maze, minesweeper, nonogram, sudoku, trio, mahjong. The rest repeat a held
      // button (eightball, gorillas, snooker, tanks) or restart a dropped frame loop.
      eightball: 1, gorillas: 1, mahjong: 1, maze: 1, minesweeper: 1, nonogram: 1, pachisi: 1, snooker: 1,
      starraid: 1, sudoku: 1, mathdoku: 1, tanks: 1, trio: 1, wayout: 1, wordfall: 1, wrigglers: 1, yut: 1
    };
    const PERF = {
      // shown: tower-defence's countdown to the next wave. The rest are animation, bot and input times.
      airhockey: 2, apiary: 2, bubbles: 3, eggs: 9, cricket: 8, tictactoe: 1, archery: 3, backgammon: 2, battleship: 2, blockdrop: 11, bowling: 2, breakout: 5,
      carrom: 2, chain: 4, checkers: 2, claw: 3, darts: 5, dicelands: 4, eightball: 3, football: 5,
      fourrow: 2, freecell: 4, go: 1, gomoku: 1, gorillas: 6, hillside: 2, honeycomb: 6, klondike: 1,
      lander: 2, ludo: 5, morris: 3, nonogram: 3, pachinko: 4, pachisi: 4, pegfall: 1, petals: 3, pushout: 3,
      reversi: 2, snooker: 3, spider: 1, spinner: 1, starraid: 3, storekeeper: 3, tanks: 6,
      tiletunes: 3, 'tower-defence': 7, towerup: 4, wordfall: 1, wrigglers: 2, yut: 4
    };
    // A frame or timeout loop can show a clock too, so the places a time is formatted are counted
    // as well: a new one is either a result (add it here) or a clock (also run it below).
    const TIMES = {
      blockdrop: 5, bridges: 3, dominoes: 1, freecell: 2, gridlock: 2, hillrider: 2, janggi: 1, jigsaw: 4,
      klondike: 2, lights: 1, mahjong: 4, maze: 3, minesweeper: 7, nonogram: 5, pairs: 1,
      pipes: 1, shogi: 1, sittuyin: 1, sliding: 2, spider: 2, storekeeper: 1, sudoku: 4, mathdoku: 4, sums: 1,
      territories: 1, trio: 5, watersort: 1, wayout: 5, xiangqi: 1, pyramid: 1, wordsearch: 2, gemrows: 1,
      // crossword: the finish card and its share text, no running clock
      crossword: 2
    };
    // games that write a running time into the game bar, whatever drives it
    const BAR = ['blockdrop', 'hillrider', 'minesweeper', 'nonogram', 'sudoku', 'mathdoku'];
    const moved = [], unrun = [];
    for (const g of games) {
      const code = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8')
        .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
      [['setInterval', /\bsetInterval\b/g, TICKERS], ['performance.now', /performance\.now/g, PERF], ['C.time', /\bC\.time\(/g, TIMES]].forEach(([name, re, table]) => {
        const n = (code.match(re) || []).length;
        if (n !== (table[g.id] || 0)) moved.push(g.id + ' ' + name + ' ' + n + ' not ' + (table[g.id] || 0));
      });
      if (/setStat\([^\n]*C\.time\(/.test(code) && !BAR.includes(g.id)) unrun.push(g.id);
    }
    ok(moved.length === 0, 'no unlisted ticker, performance.now or shown time (' + moved.join(', ') + ')');
    ok(unrun.length === 0, 'every game with a time in its bar has its pause run below (' + unrun.join(', ') + ')');
    shownClocks(src, block);
    countdown();
  }

  // #1382: a restore from the back/forward cache may bring no visible visibilitychange. The core
  // then restarted only its clock, so every game its pause hook had stopped stayed stopped (Tower
  // Defence's loop and countdown, every `paused = true` game).
  function restored(src) {
    const core = (/\n  var pauseHooks = \[\];[^]*?if \(Chogan\.onRestore\) Chogan\.onRestore\(\);\n  \}\);\n/.exec(src) || [''])[0];
    ok(core.length > 0, 'the core has its pause and resume code');
    const h = fs.readFileSync(path.join(ROOT, 'www/games/tower-defence/index.html'), 'utf8');
    const count = (/\n    if \(S && autoAt && !S\.waveActive && !S\.over\) \{[^]*?\n    \}\n/.exec(h) || [''])[0];
    const hooks = (/\n  var heldAt = 0;[^]*?\n  C\.onResume\(function \(\) \{[^]*?\n  \}\);\n/.exec(h) || [''])[0];
    ok(count.length > 0 && hooks.length > 0, 'Tower Defence has its countdown and hooks');
    let wall = 100000, frames = [], launched = 0, resumed = 0;
    const on = {};
    const listen = (name, fn) => { (on[name] = on[name] || []).push(fn); };
    const fire = (name, e) => (on[name] || []).forEach((f) => f(e || {}));
    const sb = {
      Chogan: { reloadState() {}, keepAwake: { refresh() {} } }, Date: { now: () => wall }, performance: { now: () => wall },
      document: { hidden: false, addEventListener: listen }, global: { addEventListener: listen, location: { reload() {} } },
      restoredElsewhere: () => false, audioApi: { stopMusic() {} }, state: { settings: {} }, music: {}, audioReady: false,
      requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; }, cancelAnimationFrame: () => { frames = []; },
      S: { waveActive: false, over: false }, prefs: { auto: true }, autoAt: 103000, raf: 1, lastT: 0, AUTO_MS: 3000,
      startBtn: { textContent: '' }, launchWave: () => { launched++; sb.autoAt = 0; }
    };
    vm.createContext(sb);
    const play = (ms) => { for (let i = 0; i < ms; i += 100) { wall += 100; frames.splice(0).forEach((f) => f(wall)); } };
    try {
      vm.runInContext(core + 'var C = Chogan; C.t = function (k, v) { return v.n; }; C.num = String;\n' +
        'function loop(now) { raf = requestAnimationFrame(loop); ' + count + ' }\n' + hooks +
        'this.open = readingOpen; this.close = readingClosed; requestAnimationFrame(loop);', sb);
      sb.Chogan.onResume(() => { resumed++; });
      const t0 = sb.Chogan.now();
      play(500);
      fire('pagehide'); wall += 60000; fire('pageshow', { persisted: true });
      ok(resumed === 1, 'a restore with no visibility change runs the resume hooks (' + resumed + ')');
      ok(sb.Chogan.now() - t0 === 500, 'and starts the play clock without the time away');
      play(500);
      ok(sb.startBtn.textContent === '2' && launched === 0, 'Tower Defence counts on after the restore (' + sb.startBtn.textContent + ')');
      play(2500);
      ok(launched === 1, 'and launches its wave (' + launched + ')');
      fire('visibilitychange');
      ok(resumed === 1, 'a visible change after the restore does not resume a second time (' + resumed + ')');
      sb.document.hidden = true; fire('visibilitychange'); fire('pagehide');
      sb.document.hidden = false; fire('visibilitychange'); fire('pageshow', { persisted: true });
      ok(resumed === 2, 'nor does a restore after the visible change (' + resumed + ')');
      sb.open(); fire('pagehide'); fire('pageshow', { persisted: true });
      ok(resumed === 2, 'a restore with the rules still open does not resume (' + resumed + ')');
      sb.close();
      ok(resumed === 3, 'closing them does (' + resumed + ')');
    } catch (e) { ok(false, 'the restore runs (' + e.message + ')'); }
  }

  // A page for one game's own clock code: the core's real clock and pause order, with the wall
  // clock, intervals and frames driven by hand.
  function bench(block, extra) {
    let wall = 100000, seq = 0, frames = [];
    const timers = new Map(), pauses = [], resumes = [];
    const sb = Object.assign({
      Chogan: {}, Date: { now: () => wall }, performance: { now: () => wall },
      setInterval: (fn) => { timers.set(++seq, fn); return seq; },
      clearInterval: (id) => { timers.delete(id); },
      requestAnimationFrame: (fn) => { frames.push({ id: ++seq, fn }); return seq; },
      cancelAnimationFrame: (id) => { frames = frames.filter((f) => f.id !== id); },
      document: { hidden: false, querySelector: () => null }
    }, extra);
    vm.createContext(sb);
    vm.runInContext(block + '\nthis.stop = clockStop; this.go = clockGo;', sb);
    sb.C = {
      state: { settings: {} }, now: () => sb.Chogan.now(), time: (ms) => String(ms), num: String, t: (k, v) => (v && v.n !== undefined ? v.n : k),
      onPause: (f) => pauses.push(f), onResume: (f) => resumes.push(f)
    };
    return {
      sb,
      load: (code) => vm.runInContext(code, sb),
      pause: () => { sb.stop(); pauses.forEach((f) => f()); },
      resume: () => { sb.go(); resumes.forEach((f) => f()); },
      play: (ms) => {
        for (let i = 0; i < ms; i += 100) {
          wall += 100;
          timers.forEach((fn) => fn());
          frames.splice(0).forEach((f) => f.fn(wall));
        }
      }
    };
  }

  // #1382: each running clock a player can see, run as shipped through a pause. Emptying a game's
  // pause hook passed a check that only looked for the hook.
  function shownClocks(src, block) {
    const page = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
    const cut = (h, re) => (re.exec(h) || [''])[0];
    // time on the bar or the status line, in ms; `again` is what the player does to go on
    function through(id, b, parts, read, start, again) {
      if (!parts.every((p) => p.length > 0)) { ok(false, id + ': the clock code was found'); return; }
      try {
        b.load(parts.join('\n'));
        start();
        b.play(3000);
        const before = read();
        ok(before >= 2500 && before <= 3000, id + ': the clock runs while playing (' + before + ')');
        b.pause(); b.play(5000); b.pause(); b.play(5000);
        ok(read() === before, id + ': it stands still while paused (' + before + ' then ' + read() + ')');
        b.resume(); again(); b.play(2000);
        const after = read();
        ok(after - before >= 1500 && after - before <= 2200, id + ': it goes on afterwards without the pause (' + before + ' then ' + after + ')');
      } catch (e) { ok(false, id + ': the clock code runs (' + e.message + ')'); }
    }

    // Hill Rider's stopwatch (#1985) shows whole seconds of the driven time, moved by its frame
    // loop, so it is run by itself: shown 2 after 3 s (the first frame only sets the mark)
    {
      const h = page('hillrider');
      const parts = [cut(h, /\n  function tick\(now\)[^]*?\n  function kick\(\) [^\n]*\n/), cut(h, /\n  function renderDist\(\)[^]*?\n  }\n/), cut(h, /\n  C\.onPause\(function \(\) \{ paused = true;[^\n]*\n  C\.onResume\([^\n]*\n/)];
      ok(parts.every((p) => p.length > 0), 'hillrider: the clock code was found');
      let shown = 0;
      const b = bench(block, {
        S: { t: 0, vx: 0 }, B: null, E: { DT: 1 / 60, step: (S) => { S.t += 1 / 60; return []; }, metres: () => 0 },
        raf: 0, clock: 0, paused: false, waiting: false, last: 0, acc: 0, frameDt: 0, prev: null, spd: 0, ended: false,
        keys: {}, touches: {}, ctx: { setStat: (k, v) => { shown = +v; }, save: () => {} }, syncHeld: () => {}, distEl: {}, botEl: null, shownM: -1, shownB: -1, shownT: -1,
        pose: () => null, control: () => 0, canBuy: () => false, events: () => {}, draw: () => {}, finish: () => {}
      });
      try {
        b.load(parts.join('\n'));
        b.sb.kick(); b.play(3000);
        ok(shown === 2000, 'hillrider: the stopwatch runs while driving (' + shown + ')');
        b.pause(); b.play(10000);
        ok(shown === 2000 && b.sb.S.t < 3, 'hillrider: it stands still while paused (' + shown + ')');
        b.resume(); b.play(2000);
        ok(shown === 4000, 'hillrider: it goes on afterwards without the pause (' + shown + ')');
      } catch (e) { ok(false, 'hillrider: the clock code runs (' + e.message + ')'); }
    }

    for (const id of ['minesweeper', 'sudoku', 'nonogram', 'mathdoku']) {
      let shown = 0;
      const b = bench(block, { S: { done: false, started: true, elapsed: 0 }, timerId: null, drag: null, ctx: { setStat: (k, v) => { shown = +v; } } });
      through(id, b, [cut(page(id), /\n  function startTimer\(\)[^]*?\n  C\.onResume\([^\n]*\n/)], () => shown, () => b.sb.startTimer(), () => {});
    }

    {
      let shown = 0;
      const h = page('maze');
      const b = bench(block, {
        S: { steps: 1, elapsed: 0 }, M: { par: 1 }, startedAt: 0, ended: false, ticker: null, ctx: { save() {} },
        el: (tag, a) => a, status: { innerHTML: '', appendChild: (a) => { shown = +a.text; } }
      });
      const move = cut(h, /if \(!startedAt\) startedAt = Date\.now\(\) - \(S\.elapsed \|\| 0\);/);
      through('maze', b, [cut(h, /\n  function elapsed\(\)[^\n]*\n/), cut(h, /\n  function renderStatus\(\) \{[^]*?\n  ticker = setInterval[^\n]*\n/),
        cut(h, /\n  C\.onPause\([^\n]*\n/), move && 'function move() { ' + move + ' }'], () => shown, () => b.sb.move(), () => b.sb.move());
    }

    {
      let shown = 0;
      const h = page('trio');
      const b = bench(block, {
        S: { mode: 'short', found: 0, mistakes: 0 }, E: { GOAL_SHORT: 10 }, elapsed: 0, runningSince: 0, tick: null, ended: false,
        el: (tag, a) => a, status: { innerHTML: '', appendChild: (a) => { const m = /<b>(\d+)<\/b>/.exec(a.html || ''); if (m) shown = +m[1]; } }
      });
      through('trio', b, [cut(h, /\n  function now\(\)[^\n]*\n  function run\(\)[^\n]*\n  function halt\(\)[^\n]*\n/),
        cut(h, /\n  function renderStatus\(\) \{[^]*?\n  \}\n/)], () => shown, () => b.sb.run(), () => {});
    }

    {
      let shown = 0;
      const h = page('blockdrop');
      const b = bench(block, {
        S: { started: true, time: 0, mode: 'sprint' }, raf: null, lastT: 100000, over: false, paused: false, startedAt: 0,
        held: { dir: 0, soft: false }, E: { tick: (S, dt) => { S.time += dt * 1000; return []; } },
        ctx: { setStat: (k, v) => { shown = Math.round(+v); } }, draw() {}, save() {}, onEvents() {}
      });
      // a tap wakes a paused round
      through('blockdrop', b, [cut(h, /\n  function playing\(\)[^\n]*\n/), cut(h, /\n  function wake\(\) \{[^]*?\n  \}\n/),
        cut(h, /\n  function loop\(now\) \{[^]*?\n  \}\n/), cut(h, /\n  C\.onPause\(function \(\) \{[^]*?\n  C\.onResume\(function \(\) \{[^]*?\n  \}\);\n/)],
      () => shown, () => b.sb.requestAnimationFrame(b.sb.loop), () => b.sb.wake());
    }

    {
      // seconds left before the next wave; it counts down, so it has its own checks
      const h = page('tower-defence');
      let launched = 0;
      const startBtn = { textContent: '' };
      const b = bench(block, {
        S: { waveActive: false, over: false }, prefs: { auto: true }, autoAt: 0, raf: null, lastT: 0, startBtn,
        AUTO_MS: 3000, launchWave: () => { launched++; b.sb.autoAt = 0; }
      });
      const count = cut(h, /\n    if \(S && autoAt && !S\.waveActive && !S\.over\) \{[^]*?\n    \}\n/);
      const hooks = cut(h, /\n(?:  var heldAt = 0;\n)?  C\.onPause\(function \(\) \{[^]*?\n  C\.onResume\(function \(\) \{(?:[^\n]*\}\);\n|[^]*?\n  \}\);\n)/);
      const arm = cut(h, /if \(prefs\.auto && !S\.over\) autoAt = [^;\n]*;/);
      if (!count || !hooks || !arm) { ok(false, 'tower-defence: the countdown code was found'); return; }
      try {
        b.load('function loop(now) { raf = requestAnimationFrame(loop); ' + count + ' }\nfunction arm(now) { ' + arm + ' }' + hooks);
        b.sb.arm(100000); b.sb.requestAnimationFrame(b.sb.loop);
        b.play(500);
        const left = startBtn.textContent;
        b.pause(); b.play(5000); b.pause(); b.play(5000);
        b.resume(); b.play(100);
        ok(left === '3' && startBtn.textContent === '3' && launched === 0,
          'tower-defence: the countdown stands still while paused (' + left + ' then ' + startBtn.textContent + ', ' + launched + ' launched)');
        b.play(3000);
        ok(launched === 1, 'tower-defence: the wave still comes after the pause (' + launched + ')');
      } catch (e) { ok(false, 'tower-defence: the countdown runs (' + e.message + ')'); }
    }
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
