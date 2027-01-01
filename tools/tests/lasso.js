// Land Lasso (#2092): the area-capture game. The engine is extracted from the shipped page, so
// what is proven here is what players run: the capture rule, knockouts, and that every level
// can be won by the real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const page = () => fs.readFileSync(path.join(ROOT, 'www/games/lasso/index.html'), 'utf8');
  const engine = () => loadEngine('lasso', 'LassoEngineFactory');
  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;

  // one player alone on an empty map, so a rule can be checked without bots wandering in
  function alone(E) {
    const S = E.create('medium', 1);
    for (let p = 1; p < S.pl.length; p++) { S.pl[p].alive = false; S.pl[p].wait = 1e9; }
    for (let i = 0; i < E.CELLS; i++) if (S.own[i] !== 1) S.own[i] = 0;
    return S;
  }
  function go(E, S, dirs) {
    const ev = [];
    for (const d of dirs) { E.turn(S, d); ev.push(...E.step(S)); }
    return ev;
  }

  function testLassoCapture() {
    head('Land Lasso: a closed rope claims everything inside it (#2092)');
    const E = engine(), S = alone(E), at = S.pl[0].at, N = E.N;
    ok(E.count(S, 0) === 9, 'the player starts with a 3×3 patch (' + E.count(S, 0) + ')');
    E.step(S);
    ok(S.pl[0].at === at, 'nothing moves before the first swipe');
    const ev = go(E, S, [RIGHT, RIGHT, RIGHT, RIGHT, UP, UP, UP, LEFT, LEFT, LEFT, DOWN, DOWN]);
    const claim = ev.filter((e) => e.t === 'claim');
    ok(claim.length === 1, 'coming home claims once (' + claim.length + ')');
    let inside = 0;
    for (let y = -3; y <= 0; y++) for (let x = 1; x <= 4; x++) if (S.own[at + y * N + x] === 1) inside++;
    ok(inside === 16, 'the whole rectangle the rope went round is the player’s land (' + inside + ' of 16)');
    ok(claim.length === 1 && claim[0].n === E.count(S, 0) - 9, 'the claim counts the new cells');
    ok(S.tr.every((v) => v === 0) && S.pl[0].trail.length === 0, 'no rope is left behind');
    ok(S.best === claim[0].n, 'the biggest catch is remembered');
  }

  function testLassoRope() {
    head('Land Lasso: touching a rope knocks its owner out');
    const E = engine();
    const S = alone(E);
    const ev = go(E, S, [RIGHT, RIGHT, RIGHT, UP, LEFT, DOWN]);
    ok(ev.some((e) => e.t === 'out' && e.p === 0 && e.by === 0), 'running into your own rope knocks you out');
    ok(S.lives === E.CFG.medium.lives - 1 && !S.over, 'it costs one life');
    ok(S.tr.every((v) => v === 0) && E.count(S, 0) === 9, 'the rope goes, the land stays');
    ok(S.pl[0].alive && S.own[S.pl[0].at] === 1 && S.pl[0].dir === -1, 'the player is back home, standing still');
    ok(E.turn(S, RIGHT) === true, 'the next swipe is taken');

    const R = alone(E);
    go(E, R, [RIGHT, RIGHT]);
    ok(E.turn(R, LEFT) === false, 'no turning straight back onto the rope');

    // a bot's rope next to the player: stepping on it removes the bot and all its land
    const B = E.create('medium', 2), me = B.pl[0].at, N = E.N;
    const bot = B.pl[1];
    const cell = me + 3;
    bot.trail = [cell]; B.tr[cell] = 2; bot.at = cell - N * 4;
    for (let p = 2; p < B.pl.length; p++) { B.pl[p].alive = false; B.pl[p].wait = 1e9; }
    const got = go(E, B, [RIGHT, RIGHT, RIGHT]);
    ok(got.some((e) => e.t === 'out' && e.p === 1 && e.by === 0), 'crossing a rival’s rope knocks the rival out');
    ok(B.kos === 1 && !bot.alive && E.count(B, 1) === 0, 'and frees its land');
    for (let i = 0; i < E.CFG.medium.back + 2; i++) E.step(B);
    ok(bot.alive && E.count(B, 1) > 0, 'the rival comes back later');

    const L = alone(E);
    L.lives = 1;
    const end = go(E, L, [RIGHT, RIGHT, RIGHT, UP, LEFT, DOWN]);
    ok(L.over === 2 && end.some((e) => e.t === 'over' && !e.won), 'losing the last life ends the round');
    ok(E.step(L).length === 0, 'a finished round does not move');
  }

  function testLassoWins() {
    head('Land Lasso: every level is won by a bot playing the real rules, and a round ends');
    const E = engine();
    ok(E.LEVELS.length === 3, 'three levels');
    // seeds picked once; the autopilot only sees the state and only calls turn()
    const seeds = { easy: [1, 2], medium: [1, 2], hard: [] };
    function play(level, seed) {
      const S = E.create(level, seed);
      while (!S.over && S.tick < 3000) {
        const d = E.think(S, 0);
        if (d >= 0) E.turn(S, d);
        E.step(S);
      }
      return S;
    }
    for (const level of E.LEVELS) {
      let won = null;
      const list = seeds[level].length ? seeds[level] : Array.from({ length: 40 }, (x, i) => i + 1);
      for (const s of list) { const S = play(level, s * 7919); if (S.over === 1) { won = S; break; } }
      ok(!!won, level + ': the round can be won');
      if (!won) continue;
      ok(E.percent(won, 0) >= E.goal(level), level + ': the win is at the goal share (' + E.percent(won, 0) + '% of ' + E.goal(level) + '%)');
      ok(won.tick * E.CFG[level].tick < 8 * 60 * 1000, level + ': a won round is short (' + Math.round(won.tick * E.CFG[level].tick / 1000) + ' s)');
    }
    const a = play('medium', 99), b = play('medium', 99);
    ok(JSON.stringify(a) === JSON.stringify(b), 'the same seed plays the same round (daily challenge)');
    // a saved round carries on exactly where it stood
    const c = E.create('hard', 5);
    for (let i = 0; i < 60; i++) { const d = E.think(c, 0); if (d >= 0) E.turn(c, d); E.step(c); }
    const d2 = JSON.parse(JSON.stringify(c));
    for (let i = 0; i < 60; i++) { E.step(c); E.step(d2); }
    ok(JSON.stringify(c) === JSON.stringify(d2), 'a saved and restored round continues the same way');
  }

  // the shipped page script over a fake screen: frames are run by hand and `env.scrim` stands
  // for any open dialog
  function bootPage() {
    const vm = require('vm');
    const src = page().match(/<script>([\s\S]*?)<\/script>/g).map((x) => x.slice(8, -9)).join('\n');
    const env = { now: 0, frames: [], keys: [], saves: [], saveFn: null, scrim: false };
    const node = () => ({ appendChild() {}, addEventListener() {}, clientWidth: 0, width: 0, getContext: () => new Proxy({}, { get: () => () => {} }) });
    const nothing = () => {};
    const ctx = {
      store: { get: () => null, set: nothing }, firstLevel: () => 'easy', stat: nothing, setStat: nothing, mount: nothing,
      button: node, main: node(), autosave: (fn) => { env.saveFn = fn; }, save: () => { env.saves.push(JSON.parse(JSON.stringify(env.saveFn()))); },
      loadSave: () => null, clearSave: nothing, tutorialIfNew: nothing, finish: nothing
    };
    const C = {
      el: node, boot: nothing, game: () => ctx, t: (k) => k, num: String, icon: node, keyIs: () => false, onPause: nothing, onResume: nothing,
      haptic: nothing, feedback: nothing, audio: { sfx: nothing }, achievements: { unlock: nothing }, ui: { reduceMotion: () => true }
    };
    const sandbox = {
      window: { Chogan: C, addEventListener: (type, fn) => { if (type === 'keydown') env.keys.push(fn); } },
      document: { querySelector: (q) => (q === '.ch-scrim' && env.scrim ? {} : null), documentElement: { getAttribute: () => null } },
      location: { search: '' }, URLSearchParams, getComputedStyle: () => ({ getPropertyValue: () => '' }),
      performance: { now: () => env.now }, setTimeout: nothing,
      requestAnimationFrame: (fn) => env.frames.push(fn), cancelAnimationFrame: nothing
    };
    vm.createContext(sandbox);
    vm.runInContext('Math.random = function () { return 0.5; };\n' + src, sandbox);
    env.press = (key) => env.keys.forEach((fn) => fn({ key, preventDefault: nothing }));
    env.frame = (ms) => { env.now += ms; const due = env.frames.splice(0); due.forEach((fn) => fn(env.now)); };
    env.state = () => env.saveFn().s;
    return env;
  }
  const KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
  // the live state, with the bots taken off the map so only the page is on trial
  function solo(env, dirs) {
    env.press(KEYS[dirs[0]]);
    env.frame(0);
    for (let i = 0; i < 4; i++) env.frame(175);
    const S = env.state();
    for (let p = 1; p < S.pl.length; p++) { S.pl[p].alive = false; S.pl[p].wait = 1e9; }
    return S;
  }

  function testLassoDialog() {
    head('Land Lasso: the round stands still behind any dialog (#2092)');
    const env = bootPage();
    env.press('ArrowRight');
    env.frame(0);
    for (let i = 0; i < 6; i++) env.frame(175);
    const before = env.state().tick;
    ok(before >= 5, 'the round is running (' + before + ' ticks)');
    env.scrim = true;
    const where = env.state().pl.map((p) => p.at).join();
    for (let i = 0; i < 30; i++) env.frame(175);
    ok(env.state().tick === before && env.state().pl.map((p) => p.at).join() === where, 'nobody moves while the Awards dialog is open (' + env.state().tick + ' ticks, was ' + before + ')');
    env.scrim = false;
    env.frame(175);
    const after = env.state().tick;
    ok(after === before + 1, 'closing it goes on at the same pace, with no burst of missed ticks (' + (after - before) + ')');
  }

  function testLassoSaveOnClaim() {
    head('Land Lasso: a claim is saved at once (#2092)');
    const env = bootPage();
    const S = solo(env, [RIGHT]);
    const had = env.saves.length, land = S.own.filter((v) => v === 1).length;
    for (const d of [RIGHT, UP, UP, UP, LEFT, LEFT, LEFT, LEFT, LEFT, LEFT, DOWN, DOWN, DOWN]) {
      env.press(KEYS[d]);
      env.frame(175);
    }
    const now = env.state().own.filter((v) => v === 1).length;
    ok(now > land, 'the loop claimed land (' + land + ' → ' + now + ')');
    const last = env.saves[env.saves.length - 1];
    ok(env.saves.length > had && last.s.own.filter((v) => v === 1).length === now, 'the claimed land is in the save without pausing or leaving the page');
  }

  function testLassoPage() {
    head('Land Lasso: listed, translated, with its awards and its own colour');
    const html = page();
    const blocks = {};
    for (const m of html.matchAll(/\n      (\w\w): \{\n([\s\S]*?)\n      \}/g)) {
      blocks[m[1]] = (m[2].match(/(\w+): '/g) || []).map((k) => k.slice(0, -3)).sort().join(',');
    }
    for (const code of LOCALE_CODES) ok(!!blocks[code] && blocks[code] === blocks.fa && blocks[code].length > 100, code + ': every string of the game');
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((x) => x.id === 'lasso');
    ok(!!g && g.cat === 'skill' && g.people === 1 && g.path === 'games/lasso/index.html' && g.daily !== false, 'listed as a one-player skill game with a daily round');
    if (!g) return;
    // C.el takes the event name as written, so 'onClick' listens for "Click" and the gear does nothing
    ok(/onclick: function \(\) \{ settings\(\)/.test(html) && !/[^\w.]el\('button'[^\n]*onClick:/.test(html), 'the gear button is wired to a real click');
    for (const code of LOCALE_CODES) ok(!!g.name[code] && !!g.summary[code] && html.includes(code + ": '" + g.name[code] + "'"), code + ': name and summary in the catalogue, same name on the page');
    ok(html.includes("accent: '" + g.color + "'"), 'the page uses the catalogue colour');
    ok(fs.readFileSync(path.join(ROOT, 'www/games/lasso/icon.svg'), 'utf8').includes('<rect width="96" height="96" rx="22" fill="' + g.soft + '"/>'), 'the icon sits on the soft tint');
    // a header stat cut the name at 375px in French and Russian, and the core hides it at 360px
    ok(!/ctx\.stat\(/.test(html) && /@media \(max-width: 360px\) \{ \.ch-gamebar__title \{ display: block; \} \}/.test(html), 'the header keeps the whole name on narrow phones');
    // a near-black accent made the selected difficulty dimmer than the others in the dark theme
    const ch = [1, 3, 5].map((i) => parseInt(g.color.slice(i, i + 2), 16));
    ok(Math.max(...ch) - Math.min(...ch) >= 100 && Math.max(...ch) >= 128, 'the accent is a colour, not near black (' + g.color + ')');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    for (const id of ['lso-win', 'lso-hard', 'lso-big']) {
      ok(awards.split("id: '" + id + "'").length === 2 && html.includes("unlock('" + id + "')"), id + ': defined once and unlocked by the game');
    }
    ok(/lso: 'lasso'/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'the awards belong to this game');
  }

  return { testLassoCapture, testLassoRope, testLassoWins, testLassoDialog, testLassoSaveOnClaim, testLassoPage };
};
