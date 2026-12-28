// Signal Box (#1958): one train, junctions set to the main line or the loop, platforms
// in a given order. Every level is solved here by playing the game's own rules.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  const E = loadEngine('signalbox', 'SignalBoxEngineFactory');
  const LV = E.LEVELS.map(E.parse);

  // plays a level with every route set from the start, one junction at a time
  function play(L, routes) {
    const S = E.fresh(L);
    routes.forEach((v, j) => { while (S.set[j] !== v) E.toggle(S, j); });
    while (!S.done && !S.failed) { if (!E.enter(L, S)) return S; E.serve(L, S); if (!S.done) E.leave(L, S); }
    return S;
  }

  function testLevels() {
    head('Signal Box: 30 levels, each won by the real rules (#1958)');
    ok(LV.length === 30, '30 levels (' + LV.length + ')');
    ok(new Set(E.LEVELS.map((d) => d.s + '|' + d.o + '|' + d.l)).size === LV.length, 'no level twice');
    const bad = [], easy = [], spare = [];
    LV.forEach((L, i) => {
      const wins = E.solve(L);
      if (!wins.length || !wins.every((w) => play(L, w).done && play(L, w).holds === 0)) bad.push(i + 1);
      if (play(L, L.st.map(() => E.MAIN)).done) easy.push(i + 1);
      if (L.laps > 1 && E.solve(Object.assign({}, L, { laps: L.laps - 1 })).length) spare.push(i + 1);
    });
    ok(!bad.length, 'every level is won with three stars by some setting ' + bad);
    ok(!easy.length, 'no level is won by leaving every junction on the main line ' + easy);
    ok(!spare.length, 'every lap a level gives is needed ' + spare);
    ok(LV.every((L, i) => L.laps === 1 + Math.floor(i / 10) && L.n >= 2 && L.n <= 8 && L.st.every((s) => /^[A-F.]{2}$/.test(s) && s !== '..') && /^[A-F]{2,}$/.test(L.order)), 'packs of one, two and three laps with well-formed platforms');
  }

  function testRules() {
    head('Signal Box: holds, locks, stars and saves');
    const L = E.parse({ s: 'AB,CD', o: 'BC', l: 1 });
    const S = E.fresh(L);
    ok(!E.enter(L, S) && S.held && S.holds === 1 && !E.enter(L, S) && S.holds === 1, 'an unset junction holds the train and counts once');
    ok(E.toggle(S, 0) && S.set[0] === E.MAIN && E.toggle(S, 0) && S.set[0] === E.LOOP && E.toggle(S, 0) && S.set[0] === E.UNSET, 'a tap goes main, loop, no route');
    E.toggle(S, 0); E.toggle(S, 0);
    ok(E.enter(L, S) && S.locked[0] && !E.toggle(S, 0) && S.set[0] === E.LOOP, 'a passed junction is locked');
    ok(E.serve(L, S).hit && S.got === 1, 'the wanted platform counts');
    E.leave(L, S);
    E.toggle(S, 1); E.enter(L, S); E.serve(L, S);
    ok(S.done && !S.failed && E.stars(S.holds) === 2 && !E.toggle(S, 1), 'the last platform wins, one red hold is two stars');
    ok(E.stars(0) === 3 && E.stars(2) === 1 && E.stars(9) === 1, 'three stars for none, one for two or more');
    const F = play(L, [E.MAIN, E.MAIN]);
    ok(F.failed && !F.done, 'the laps run out on a wrong setting');
    const W = E.parse({ s: 'BA,.C', o: 'CA', l: 2 });
    ok(play(W, [E.LOOP, E.LOOP]).done && play(W, [E.LOOP, E.LOOP]).lap === 1, 'a platform out of turn is run through and served the next time round');
    const good = { set: [1, 0], locked: [true, false], at: 1, lap: 0, got: 0, holds: 0 };
    ok(E.validSave(L, good), 'a sound save is taken');
    ok([{ set: [1] }, { set: [3, 0] }, { locked: [false, true] }, { at: 2 }, { lap: 1 }, { got: 2 }, { holds: -1 }, { locked: null }]
      .every((x) => !E.validSave(L, Object.assign({}, good, x))), 'a broken save is dropped');
  }

  // Left junctions are entered from the bottom: measured from the top of the cell the
  // home signal stood at the exit, and the distant one was not ahead of anything (#1958).
  function testSignalSpots() {
    head('Signal Box: signals stand by the entry, the distant one before it');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/signalbox/index.html'), 'utf8');
    const src = (html.match(/function signalSpots\(s\) \{[\s\S]*?\n  \}/) || [''])[0];
    ok(!!src, 'the page places its signals in one function');
    if (!src) return;
    const spots = new Function(src + '; return signalSpots;')();
    const L = spots({ left: true, y0: 10 }), R = spots({ left: false, y0: 10 });
    ok(L.home < 10 && L.distant > 10, 'upward side: home past the entry, distant before it');
    ok(R.home > 10 && R.distant < 10, 'downward side: home past the entry, distant before it');
  }

  function testCatalogue() {
    head('Signal Box: catalogue entry');
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const me = all.find((g) => g.id === 'signalbox');
    ok(!!me && me.cat === 'puzzle' && me.people === 1, 'listed as a puzzle for one');
    const names = Object.keys(me.name);
    ok(names.length && names.every((l) => all.every((g) => g === me || !g.name[l] || g.name[l] !== me.name[l])), 'no other game has the name in any language');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/signalbox/index.html'), 'utf8');
    ok(html.indexOf("var ACCENT = '" + me.color + "'") > 0, 'the page and the catalogue agree on the accent');
  }

  return { testLevels, testRules, testSignalSpots, testCatalogue };
};
