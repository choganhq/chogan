'use strict';
// #2013: Four Gates, a keeper in the middle of four corridors. The engine is cut out of the page. Every throw of
// long random games is replayed by a referee written here from the rules, not from the engine's code, a bot
// wins all the levels by the same rules, and the main checks are run again against broken copies of the engine.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/fourgates/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('fourgates', 'FourGatesEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const count = (S) => S.lanes.reduce((n, l) => n + l.length, 0);
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=FourGatesEngineFactory();', sb);
    return sb.E;
  }

  // One throw, from the rules: the list is ordered from the middle outwards, 9 is the burst
  // and 8 the bomb, which reaches past its own corridor and is judged by refBomb below.
  function ref(list, keeper) {
    const l = list.slice();
    if (!l.length) return null;
    if (l[0] === 9) return { list: [], keeper, gone: l.length };
    let gone = 0;
    while (l.length && l[0] === keeper) { l.shift(); gone++; }
    if (l.length && l[0] < 8) { const t = l[0]; l[0] = keeper; keeper = t; }
    return { list: l, keeper, gone };
  }
  // The bomb, on a drawn board: put every shape on an 11 by 11 square, wipe the 3 by 3 round the
  // bomb, and read the corridors back from the middle outwards.
  function refBomb(lanes, lane) {
    const board = Array.from({ length: 11 }, () => Array(11).fill(null));
    // the cells of a corridor from its outer edge inwards: up, right, down, left
    const way = (n) => [0, 1, 2, 3].map((s) => { const i = 4 + n % 3; return [[i, s], [10 - s, i], [i, 10 - s], [s, i]][(n - n % 3) / 3]; });
    lanes.forEach((l, n) => l.slice().reverse().forEach((v, s) => { const [x, y] = way(n)[s]; board[y][x] = v; }));
    const [bx, by] = way(lane)[lanes[lane].length - 1];
    let gone = 0;
    for (let y = by - 1; y <= by + 1; y++) for (let x = bx - 1; x <= bx + 1; x++) if (y >= 0 && y < 11 && x >= 0 && x < 11 && board[y][x] !== null) { board[y][x] = null; gone++; }
    return { lanes: lanes.map((l, n) => way(n).map(([x, y]) => board[y][x]).filter((v) => v !== null).reverse()), gone };
  }
  // A board with chosen shapes in the upper left corridor; far-off shapes keep the courtyard from being empty.
  function set(e, list, keeper, o) {
    const S = e.newGame(Object.assign({ mode: 'levels', level: 0, seed: 7 }, o));
    S.lanes = S.lanes.map(() => []);
    S.lanes[0] = list.slice(); S.lanes[6] = [2]; S.k = keeper; S.x = 0; S.y = 0;
    return S;
  }
  const throwUp = (e, list, keeper) => { const S = set(e, list, keeper); const r = e.shoot(S, 0); return { S, r }; };

  function testThrow() {
    head('Four Gates: a throw');
    let t = throwUp(E, [1, 1, 1], 1);
    ok(t.r.n === 3 && !t.r.swapped && t.S.lanes[0].length === 0 && t.S.k === 1 && t.S.score === 40, 'matching shapes are all cleared and the keeper keeps its own');
    t = throwUp(E, [2, 0], 1);
    ok(t.r.n === 0 && t.r.swapped && eq(t.S.lanes[0], [1, 0]) && t.S.k === 2, 'a different shape trades places with the keeper’s');
    t = throwUp(E, [1, 1, 0, 1], 1);
    ok(t.r.n === 2 && t.r.swapped && eq(t.S.lanes[0], [1, 1]) && t.S.k === 0, 'the first different shape behind a cleared run trades too');
    t = throwUp(E, [9, 0, 2], 1);
    ok(t.r.burst && t.r.n === 3 && t.S.lanes[0].length === 0 && t.S.k === 1, 'a burst at the front empties its corridor and leaves the keeper alone');
    t = throwUp(E, [1, 9, 0], 1);
    ok(t.r.n === 1 && !t.r.swapped && eq(t.S.lanes[0], [9, 0]) && t.S.k === 1, 'a burst behind a run stays for the next throw and is never carried');
    const S = set(E, [], 1), before = JSON.stringify(S.lanes);
    ok(E.shoot(S, 0) === null && JSON.stringify(S.lanes) === before && S.due === 0 && !S.started, 'an empty corridor costs nothing');
    ok(broken('if (l.length && l[0] < BOMB) {', 'if (!r.n && l[0] < BOMB) {').shoot !== E.shoot && throwUp(broken('if (l.length && l[0] < BOMB) {', 'if (!r.n && l[0] < BOMB) {'), [1, 1, 0, 1], 1).S.k === 1, 'mutation: no trade behind a run is caught');
    ok(throwUp(broken('while (l.length && l[0] === S.k)', 'if (l.length && l[0] === S.k)'), [1, 1, 1], 1).r.n === 1, 'mutation: clearing only one of a run is caught');
  }

  function testBomb() {
    head('Four Gates: the bomb');
    ok(E.BOMB === 8, 'the bomb is a shape of its own, beside the burst');
    // the middle corridor above holds the bomb in its second cell from the edge
    const lay = (e, o) => { const S = set(e, [], 1); S.x = 1; Object.keys(o).forEach((n) => { S.lanes[n] = o[n].slice(); }); return S; };
    let S = lay(E, { 0: [0, 1, 2, 0], 1: [8, 0], 2: [1], 4: [2, 2] });
    let r = E.shoot(S, 0);
    ok(r && r.n === 6 && !r.swapped && S.k === 1 && S.cleared === 6 && S.score === 85, 'a bomb at the front clears what lies in the square round it and leaves the keeper alone (' + (r && r.n) + ')');
    ok(eq(S.lanes[0].slice(0, 1), [0]) && S.lanes[1].length <= r.spawned && S.lanes[2].length <= r.spawned, 'neighbouring corridors lose the cells inside the square and no more');
    ok(eq(S.lanes[4].slice(0, 2), [2, 2]) && S.lanes[6][0] === 2, 'corridors out of its reach keep everything');
    S = lay(E, { 0: [8, 0, 0, 0], 9: [1, 1, 1, 1], 10: [2, 2, 2, 2] }); S.x = 0;
    r = E.shoot(S, 0);
    ok(r.n === 3 && eq(S.lanes[0].slice(0, 2), [0, 0]) && eq(S.lanes[9].slice(0, 3), [1, 1, 1]) && eq(S.lanes[10].slice(0, 4), [2, 2, 2, 2]), 'round the courtyard’s corner it takes the one cell that touches');
    let t = throwUp(E, [1, 8, 0], 1);
    ok(t.r.n === 1 && !t.r.swapped && eq(t.S.lanes[0].slice(0, 2), [8, 0]) && t.S.k === 1, 'a bomb behind a run stays for the next throw and is never carried');
    S = lay(E, { 0: [9, 0], 1: [8, 0] });
    r = E.shoot(S, 0);
    ok(r.n === 4 && r.bomb && !r.burst, 'a special caught in the square goes quietly, without going off itself');
    const early = E.newGame({ mode: 'levels', level: 0, seed: 4 }), late = E.newGame({ mode: 'levels', level: 8, seed: 4 });
    const seen = (G) => { let n = 0; for (let i = 0; i < 2000; i++) { if (G.next.kind === 8) n++; G.lanes = G.lanes.map(() => []); E.spawn(G); } return n; };
    const a = seen(early), b = seen(late);
    ok(a === 0 && b > 40 && b < 160, 'bombs come only from level 6 on, about one shape in twenty-three (' + b + ' of 2000)');
    ok(E.validate(lay(E, { 0: [8, 1] })), 'a save with a bomb on the board is taken back');
    ok(eq(E.cellOf(0, 0, 3), [4, 3]) && eq(E.cellOf(1, 2, 0), [10, 6]) && eq(E.cellOf(2, 1, 0), [5, 10]) && eq(E.cellOf(3, 0, 3), [3, 4]), 'the board places the four sides where they are drawn');
    ok(broken('at[1] - c[1]) > 1', 'at[1] - c[1]) > 0').shoot(lay(E, { 1: [8, 0] }), 0).n === 1, 'mutation: a flat blast is caught');
  }

  function testMoves() {
    head('Four Gates: the courtyard');
    const S = E.newGame({ mode: 'endless', seed: 3 });
    ok(S.x === 1 && S.y === 1, 'the keeper starts in the middle');
    E.move(S, 0); E.move(S, 0); E.move(S, 3); E.move(S, 3);
    ok(S.x === 0 && S.y === 0 && S.face === 3, 'it never leaves the courtyard and faces the way it was told');
    ok(E.laneFor(S, 0) === 0 && E.laneFor(S, 2) === 6 && E.laneFor(S, 1) === 3 && E.laneFor(S, 3) === 9, 'up and down throw along its column, the sides along its row');
    E.aim(S, 1, 2);
    ok(S.y === 2 && S.x === 0 && E.laneFor(S, 1) === 5, 'aiming at a corridor moves only along the other side');
    E.aim(S, 2, 1);
    ok(S.x === 1 && S.y === 2 && E.laneFor(S, 2) === 7, 'and the same for a column');
  }

  // Random games checked throw by throw: the corridor against the referee, then what came in.
  function testReferee() {
    head('Four Gates: long random games against a referee');
    let throws = 0, spawns = 0, losses = 0, bursts = 0, bombs = 0, bad = '';
    const rnd = T.rng(2013);
    for (let g = 0; g < 300 && !bad; g++) {
      const S = E.newGame(g % 2 ? { mode: 'endless', seed: g + 1 } : { mode: 'levels', level: g % 20, seed: g + 1 });
      for (let t = 0; t < 400 && !S.over && !bad; t++) {
        const dir = Math.floor(rnd() * 4);
        E.aim(S, dir, Math.floor(rnd() * 3));
        const lane = E.laneFor(S, dir), want = ref(S.lanes[lane], S.k), before = clone(S), arm = S.lastArm;
        const bomb = before.lanes[lane][0] === 8 ? refBomb(before.lanes, lane) : null;
        if (bomb) { want.gone = bomb.gone; want.list = bomb.lanes[lane]; want.keeper = before.k; }
        const r = E.shoot(S, dir);
        if (!want) { if (r !== null) bad = 'a throw into nothing'; continue; }
        throws++; if (r.burst) bursts++; if (bomb) bombs++;
        if (bomb && !bomb.lanes.every((l, n) => eq(S.lanes[n].slice(0, l.length), l))) bad = 'the bomb of game ' + g + ', throw ' + t;
        // what came in afterwards sits at the outer ends, so the corridor after the throw is a prefix
        if (!eq(S.lanes[lane].slice(0, want.list.length), want.list) || S.k !== want.keeper || r.n !== want.gone) bad = 'throw ' + t + ' of game ' + g;
        const came = count(S) - (count(before) - want.gone);
        if (came !== r.spawned && S.over !== 'lost') bad = 'shapes appeared from nowhere in game ' + g;
        if (r.spawned === 1 && arm >= 0 && Math.floor(before.next.lane / 3) === S.lastArm && before.lanes.filter((l) => l.length >= E.DEPTH).length === 0 && S.lastArm === arm) bad = 'the same side twice in a row in game ' + g;
        spawns += r.spawned;
        if (!S.over && (S.lanes.some((l) => l.length > E.DEPTH) || S.k >= 8 || S.k >= E.kinds(S))) bad = 'an impossible board in game ' + g;
        if (S.over === 'lost') { losses++; if (!S.lanes.some((l) => l.length > E.DEPTH)) bad = 'lost with no corridor overfull'; }
      }
    }
    ok(!bad && throws > 5000 && spawns > 3000 && losses > 100 && bursts > 20 && bombs > 20, 'every throw agrees with the referee' + (bad ? ': ' + bad : ' (' + throws + ' throws, ' + spawns + ' shapes, ' + bursts + ' bursts, ' + bombs + ' bombs)'));
  }

  function testArrivals() {
    head('Four Gates: how shapes arrive');
    const S = E.newGame({ mode: 'endless', seed: 11 });
    let last = -1, twice = 0, same = 0, seen = 0;
    for (let i = 0; i < 2000; i++) {
      S.lanes = S.lanes.map(() => []);
      const n = clone(S.next), arm = Math.floor(n.lane / 3);
      if (arm === last) twice++;
      last = arm; E.spawn(S);
      const m = S.next;
      if (S.lanes[m.lane].length) { seen++; if (m.kind === S.lanes[m.lane][0]) same++; }
    }
    ok(twice === 0, 'two shapes never come from the same side in a row');
    const T2 = E.newGame({ mode: 'endless', seed: 5 });
    let n = 0, hit = 0;
    for (let i = 0; i < 3000; i++) {
      const lane = T2.next.lane, l = T2.lanes[lane];
      if (l.length) { n++; if (T2.next.kind === l[l.length - 1]) hit++; }
      T2.lanes = T2.lanes.map(() => [1]); E.spawn(T2);
    }
    ok(n > 2000 && hit / n > 0.45, 'a shape often matches the one it pushes, so runs form (' + Math.round(100 * hit / n) + '%, 33% by chance)');
    const F = set(E, [0, 0, 0, 0], 1); F.next = { lane: 0, kind: 1 };
    ok(E.spawn(F) === false && F.over === 'lost' && E.shoot(F, 0) === null, 'a shape pushed into the courtyard ends the game');
    ok(broken('if (l.length > DEPTH)', 'if (l.length > DEPTH + 1)').spawn(Object.assign(set(E, [0, 0, 0, 0], 1), { next: { lane: 0, kind: 1 } })) === true, 'mutation: a corridor one cell too long is caught');
  }

  function testPaces() {
    head('Four Gates: calm and the clock');
    const S = set(E, [1, 1], 1);
    ok(E.tick(S, 1e6).spawned === 0 && count(S) === 3 && !S.started, 'calm: time alone brings nothing');
    S.lanes[0] = [0, 0, 0]; S.k = 1;
    let came = 0;
    for (let i = 0; i < 100; i++) { const r = E.shoot(S, 0); came += r.spawned; S.lanes = S.lanes.map(() => []); S.lanes[0] = [0]; S.lanes[6] = [2]; S.cleared = 0; }
    ok(came === E.rate(S), 'calm: a hundred throws bring ' + E.rate(S) + ' shapes (' + came + ')');
    const L = set(E, [1], 1); L.lanes[6] = [];
    ok(E.shoot(L, 0).spawned === 1 && count(L) === 1, 'an emptied courtyard gets the next shape at once');
    const C = set(E, [1, 1], 1, { pace: 'steady' }), ms = E.interval(C);
    ok(E.tick(C, ms - 1).spawned === 0 && E.tick(C, 1).spawned === 1 && C.started, 'clock: one shape each ' + ms + ' ms');
    ok(E.shoot(C, 0).spawned === 0 || count(C) === 1, 'clock: a throw brings nothing of itself');
    const slow = E.newGame({ mode: 'levels', level: 0, pace: 'steady', seed: 1 }), fast = E.newGame({ mode: 'levels', level: 19, pace: 'steady', seed: 1 }), brisk = E.newGame({ mode: 'levels', level: 19, pace: 'brisk', seed: 1 });
    ok(E.interval(slow) > E.interval(fast) && E.interval(fast) > E.interval(brisk) && E.interval(brisk) >= 600, 'later levels and Brisk are faster, never below 600 ms');
    const far = E.newGame({ mode: 'endless', pace: 'brisk', seed: 1 }); far.cleared = 1e6;
    ok(E.interval(far) >= 600 && E.rate(far) < 100, 'endless stops getting faster');
    ok(E.kinds(slow) === 3 && E.kinds(fast) === 5, 'the first levels have three shapes, the last five');
  }

  // A plain player: the best throw by what it leaves behind, no looking further ahead.
  function worth(S) {
    if (S.over) return S.over === 'win' ? 1e6 : -1e6;
    let v = S.cleared * 10;
    for (const l of S.lanes) { v -= l.length * l.length * 3; if (l.length && (l[0] === S.k || l[0] >= 8)) v += 4; }
    return v - S.lanes[S.next.lane].length * 4;
  }
  function bot(S) {
    for (let n = 0; n < 600 && !S.over; n++) {
      let best = null, bv = -Infinity;
      for (let d = 0; d < 4; d++) for (let i = 0; i < 3; i++) {
        const c = clone(S); E.aim(c, d, i);
        if (E.shoot(c, d) && worth(c) > bv) { bv = worth(c); best = c; }
      }
      if (!best) return S;
      S = best;
    }
    return S;
  }
  function testLevels() {
    head('Four Gates: every level can be finished');
    ok(E.LEVELS === 20 && E.goal(0) === 14 && E.goal(19) === 52, 'twenty levels, from 14 shapes to 52');
    const lost = [];
    for (let lv = 0; lv < E.LEVELS; lv++) {
      let won = false;
      for (let seed = 1; seed <= 12 && !won; seed++) {
        const S = bot(E.newGame({ mode: 'levels', level: lv, seed: seed * 977 }));
        won = S.over === 'win' && S.cleared >= E.goal(lv) && E.stars(S) >= 1;
      }
      if (!won) lost.push(lv + 1);
    }
    ok(!lost.length, 'a one-step player wins each of them by the real rules' + (lost.length ? '; not: ' + lost.join(', ') : ''));
    ok(E.stars({ close: 0 }) === 3 && E.stars({ close: 3 }) === 2 && E.stars({ close: 4 }) === 1, 'stars count how often a corridor filled up');
  }

  function testSave() {
    head('Four Gates: saving');
    const a = E.newGame({ mode: 'endless', seed: 99 });
    for (let i = 0; i < 30 && !a.over; i++) { E.aim(a, i % 4, i % 3); E.shoot(a, i % 4); }
    const b = clone(a);
    ok(!a.over && E.validate(b), 'a saved game is taken back');
    for (let i = 0; i < 40; i++) { E.aim(a, (i + 1) % 4, i % 3); E.shoot(a, (i + 1) % 4); E.aim(b, (i + 1) % 4, i % 3); E.shoot(b, (i + 1) % 4); }
    ok(eq(a, b), 'and goes on exactly as it would have, new shapes included');
    const good = E.newGame({ mode: 'levels', level: 3, seed: 1 });
    const hurt = [{ v: 2 }, { mode: 'x' }, { pace: 'x' }, { level: 20 }, { k: 9 }, { x: 3 }, { next: null }, { over: 'lost' }, { lanes: [] }, { lanes: good.lanes.map(() => [0, 0, 0, 0, 0]) }, { lanes: good.lanes.map(() => [7]) }];
    ok(!E.validate(null) && hurt.every((h) => !E.validate(Object.assign(clone(good), h))), 'a damaged one is not');
  }

  function testPage() {
    head('Four Gates: the page and its catalogue entry (#2013)');
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const g = all.find((x) => x.id === 'fourgates');
    ok(!!g && g.cat === 'puzzle' && g.people === 1 && g.daily === false && g.color === '#87032F', 'listed as a one-player puzzle with no daily');
    ok(LOCALE_CODES.every((c) => g.name[c] && g.summary[c] && html.includes(c + ": '" + g.name[c] + "'")), 'name and summary in every language, the page using the same names');
    const src = html.match(/strings: \{([\s\S]*?)\n    \}\n  \}\);/)[1];
    const tables = vm.runInNewContext('({' + src + '})');
    const keys = Object.keys(tables.en);
    ok(keys.length > 20 && LOCALE_CODES.every((c) => tables[c] && eq(Object.keys(tables[c]).sort(), keys.slice().sort())), keys.length + ' strings in all ' + LOCALE_CODES.length + ' languages');
    ok(LOCALE_CODES.every((c) => /[3۳][×x][3۳]/.test(tables[c].fgRules)), 'the help tells of the bomb’s square in every language');
    const used = [...html.matchAll(/C\.t\('(fg\w+)'/g)].map((m) => m[1]);
    ok(used.length > 15 && used.every((k) => keys.includes(k)), 'every key the page asks for exists');
    for (const id of ['fgt-win', 'fgt-chain', 'fgt-all', 'fgt-endless']) ok(html.includes("unlock('" + id + "')"), 'the page can unlock ' + id);
    ok(/E\.validate\(/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.onPause\(/.test(html), 'save, resume check, tutorial and pause are wired');
    ok(/data-colors|C\.eink/.test(html), 'the E-ink set has its own look');
    const lin = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (x) => {
      const [r, gr, b] = lin(x), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, y = f(r * 0.2126 + gr * 0.7152 + b * 0.0722);
      return [116 * y - 16, 500 * (f((r * 0.4124 + gr * 0.3576 + b * 0.1805) / 0.95047) - y), 200 * (y - f((r * 0.0193 + gr * 0.1192 + b * 0.9505) / 1.08883))];
    };
    const strict = new Set(require('../accent-exclusions').ACCENT_GUARDS.concat('corners', 'fourfold', 'spinner', 'tiletunes', 'trails'));
    const others = all.filter((x) => x.id !== 'fourgates');
    const close = others.filter((x) => Math.hypot(...lab(x.color).map((v, i) => v - lab(g.color)[i])) < (x.cat === 'puzzle' || strict.has(x.id) ? 15 : 8)).map((x) => x.id);
    ok(others.length > 100 && !close.length, 'the accent keeps its distance from ' + others.length + ' other games' + (close.length ? ' (too close: ' + close.join(', ') + ')' : ''));
    const [r, gr, b] = lin(g.color);
    ok(1.05 / (r * 0.2126 + gr * 0.7152 + b * 0.0722 + 0.05) >= 4.5, 'white text reads on it');
  }

  return { testFourGatesThrow: testThrow, testFourGatesBomb: testBomb, testFourGatesMoves: testMoves, testFourGatesReferee: testReferee, testFourGatesArrivals: testArrivals, testFourGatesPaces: testPaces, testFourGatesLevels: testLevels, testFourGatesSave: testSave, testFourGatesPage: testPage };
};
