'use strict';
// Long Hound (#1983): the engine is read out of the shipped page, and every level is won by its real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  const E = loadEngine('longhound', 'LongHoundEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/longhound/index.html'), 'utf8');
  const LV = E.LEVELS.map(E.parse);
  const lv = (r) => E.parse({ r, p: 1 });
  // body cells, head first, as "x,y"
  const body = (L, S) => S.body.map((c) => (c % L.w) + ',' + Math.floor(c / L.w)).join(' ');

  function testLevels() {
    head('Long Hound: levels');
    const paths = LV.map((l) => E.solve(l, 2000000));
    ok(E.LEVELS.length >= 30 && E.LEVELS.length % 12 === 0, 'at least 30 levels in packs of twelve (' + E.LEVELS.length + ')');
    ok(new Set(E.LEVELS.map((l) => l.r.join('/'))).size === E.LEVELS.length, 'no level is listed twice');
    const unsolved = LV.map((l, i) => i + 1).filter((n) => !paths[n - 1]);
    ok(!unsolved.length, 'every level is solvable by the game rules (unsolved: ' + unsolved.join(' ') + ')');
    const lost = LV.map((l, i) => i + 1).filter((n) => {
      const L = LV[n - 1], r = E.replay(L, paths[n - 1].path);
      return !r || !E.won(L, r.S);
    });
    ok(!lost.length, 'playing each solution move by move wins the level (failed: ' + lost.join(' ') + ')');
    const off = LV.map((l, i) => i + 1).filter((n) => paths[n - 1].path.length !== LV[n - 1].par);
    ok(!off.length, 'the par of every level is its shortest solution (off: ' + off.join(' ') + ')');
    const mean = [0, 1, 2].map((p) => LV.slice(p * 12, p * 12 + 12).reduce((a, l) => a + l.par, 0) / 12);
    ok(mean[0] < mean[1] && mean[1] < mean[2], 'each pack is longer than the one before (' + mean.map((m) => m.toFixed(1)).join(', ') + ')');
    ok(LV[0].par <= 3 && LV[0].sausage.length === 0 && !LV[0].gap.some(Boolean), 'the first level only asks the dog to walk');
    // from the third level on, a level that can be won without growing or around the gaps teaches nothing
    const noFood = LV.map((l, i) => i).filter((i) => i > 1 && E.solve(Object.assign({}, LV[i], { sausage: [] }), 2000000));
    ok(!noFood.length, 'from level three, no level can be won without eating (' + noFood.map((i) => i + 1).join(' ') + ')');
    const noGap = LV.map((l, i) => i).filter((i) => {
      if (i < 1) return false;
      const L = LV[i];
      return E.solve(Object.assign({}, L, { gap: L.gap.map(() => 0), wall: L.wall.map((w, c) => (w || L.gap[c] ? 1 : 0)) }), 2000000);
    });
    ok(!noGap.length, 'from level two, no level can be won without stretching over a gap (' + noGap.map((i) => i + 1).join(' ') + ')');
  }

  function testRules() {
    head('Long Hound: rules');
    let L = lv(['.....', '21H.p']);
    let S = E.fresh(L), r = E.move(L, S, 1);
    ok(!r.why && body(L, S) === '3,1 2,1 1,1', 'a step moves the head and the body follows: ' + body(L, S));
    ok(E.move(L, S, 3).why === 'self', 'the dog cannot turn back into itself');
    ok(E.move(L, S, 2).why === 'edge', 'the garden has an edge');
    r = E.move(L, S, 1);
    ok(r.pup === 0 && E.won(L, S), 'the head on the puppy rescues it and wins');
    L = lv(['.#...', '21H.p']);
    S = { body: [6, 5, 0], eaten: 0, saved: 0 };
    ok(E.move(L, S, 0).why === 'rock' && S.body[0] === 6, 'a rock refuses the step and nothing moves');
    L = lv(['21Hs.p']);
    S = E.fresh(L); E.move(L, S, 1);
    ok(S.body.length === 4 && S.eaten === 1, 'a sausage makes the dog one square longer');
    E.move(L, S, 1);
    ok(S.body.length === 4, 'an eaten sausage does not feed it again');
    ok(E.reach(3) === 1 && E.reach(4) === 2 && E.reach(7) === 3, 'at most half of the dog, rounded down, may be over gaps');
    L = lv(['21H~~.p']);
    S = E.fresh(L); E.move(L, S, 1);
    ok(E.overGap(L, S.body) === 1 && E.move(L, S, 1).why === 'fall' && S.body.length === 3 && S.body[0] === 3, 'a short dog would fall on the second gap square');
    L = lv(['1Hs~~.p', '2......']);
    S = E.fresh(L);
    const walk = [1, 1, 1, 1, 1].map((d) => E.move(L, S, d).why || 'ok').join(' ');
    ok(walk === 'ok ok ok ok ok' && E.won(L, S), 'the longer dog crosses two gap squares: ' + walk);
    L = lv(['21H', '##.']);
    S = E.fresh(L);
    ok(!E.stuck(L, S) && !E.move(L, S, 2).why && E.stuck(L, S), 'a dead end is reported as stuck');
    ok(E.replay(L, [2]) && !E.replay(L, [0]) && !E.replay(L, 'x') && !E.replay(L, [9]) && !E.replay(L, new Array(2001).fill(2)), 'a saved game that does not follow the rules is dropped');
    ok(E.stars(10, 10) === 3 && E.stars(11, 10) === 2 && E.stars(14, 10) === 2 && E.stars(15, 10) === 1, 'three stars at par, two within 35 percent, one after that');
  }

  function testCatalogue() {
    head('Long Hound: catalogue');
    const gm = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((g) => g.id === 'longhound');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && html.indexOf("var ACCENT = '" + gm.color + "'") > 0, 'games.json lists a one-player puzzle with the accent of the page');
    ok(['lh-win', 'lh-par', 'lh-all'].every((id) => html.indexOf("unlock('" + id + "')") > 0), 'the three awards are unlocked by the page');
    ok(/ctx\.autosave\(/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.keyIs\(e, 'r'\)/.test(html), 'it autosaves, shows its tutorial once, and takes the undo and restart keys');
  }

  // the page's own functions, cut out by name and run with stand-ins for the core
  function cut(from, to) {
    const a = html.indexOf(from), b = html.indexOf(to, a);
    return a < 0 || b < 0 ? '' : html.slice(a, b);
  }
  function testLeaving() {
    head('Long Hound: leaving a level');
    const pickSrc = cut('  function pick(idx) {', '  function showLevels() {');
    const finishSrc = cut('  function finish() {', '  /* ----');
    ok(pickSrc && finishSrc, 'the level picker and the win are found in the page');
    if (!pickSrc || !finishSrc) return;
    const run = (state) => {
      const log = { begun: [], asked: null };
      const C = { t: (k) => k, ui: { confirm: (o) => { log.asked = o; } } };
      const pick = new Function('S', 'over', 'lv', 'steps', 'begin', 'C', pickSrc + 'return pick;')(state.S, state.over, state.lv, state.steps, (i) => log.begun.push(i), C);
      return { log, pick };
    };
    let t = run({ S: {}, over: false, lv: 4, steps: [1] });
    t.pick(4);
    ok(!t.log.begun.length && !t.log.asked, 'picking the level being played resumes it');
    t.pick(7);
    ok(!t.log.begun.length && !!t.log.asked && t.log.asked.body === 'resetWarn', 'another level asks before a started one is dropped');
    if (t.log.asked) t.log.asked.onOk();
    ok(t.log.begun.join() === '7', 'confirming begins the picked level');
    t = run({ S: {}, over: false, lv: 4, steps: [] });
    t.pick(7);
    ok(t.log.begun.join() === '7' && !t.log.asked, 'an untouched level is left without a question');
    t = run({ S: {}, over: true, lv: 4, steps: [1] });
    t.pick(4);
    ok(t.log.begun.join() === '4' && !t.log.asked, 'a won level can be played again');

    const stored = [], later = [];
    const C = { t: (k) => k, num: String, now: () => 0, achievements: { unlock: () => {} }, stats: { best: () => {} }, shareHead: () => '' };
    const win = new Function('lv', 'steps', 'E', 'L', 'prog', 'ctx', 'C', 'setTimeout', 'PACK', 'N', 'startedAt',
      'var winning = false, winTimer = 0;\n' + finishSrc + 'finish(); return function () { return winning; };');
    const winning = win(0, [1, 1], E, { par: 2 }, { v: 1, stars: [0, 0] }, { store: { set: (k, v) => stored.push(k + ':' + v.stars.join()) }, finish: () => {} }, C, (fn) => { later.push(fn); return 1; }, 12, 2, 0);
    ok(stored.join() === 'prog:3,0', 'the win is stored before the pause that shows the last step (' + stored.join() + ')');
    ok(winning() && /function showLevels\(\) \{\s*if \(winning\) return;/.test(html), 'the level list stays shut during that pause');
    later.forEach((fn) => fn());
    ok(!winning(), 'and opens again once the result is up');
  }

  return { testLevels, testRules, testCatalogue, testLeaving };
};
