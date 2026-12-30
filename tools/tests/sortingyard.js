'use strict';
// Sorting Yard: groups of eight walk a crowded track from container to container. The engine is cut out of the page. Its own
// bot (the one that points at a first move) plays whole puzzles by the real physics, so a puzzle that is dealt can be won; and
// rules are run again against a deliberately broken copy so they are proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const dir = path.join(ROOT, 'www/games/sortingyard'), html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('sortingyard', 'SortingYardEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=SortingYardEngineFactory();', sb);
    return sb.E;
  }
  // plays a run with the bot; check(S, T) is called now and then
  function play(En, cfg, secs, check) {
    const { S, T } = En.newRun(cfg);
    for (let f = 1; !S.over && S.t < secs; f++) {
      En.step(S, T, 1 / 60); S.ev.length = 0;
      if (f % 12 === 0) { const d = En.bot(S); if (d >= 0) En.tap(S, d); }
      if (check && f % 10 === 0) check(S, T);
    }
    return { S, T };
  }
  // the first n seconds of a run, with the bot letting groups out
  function open(En, cfg, secs) { return play(En, cfg, secs); }

  function testPuzzles() {
    head('Sorting Yard: the puzzles that are dealt');
    const bad = [], sizes = E.GRADES.map(() => new Set());
    E.GRADES.forEach((G, g) => {
      for (let i = 0; i < (g < 3 ? 12 : 4); i++) {
        const c = E.puzzle(g, i + 1), n = {}, within = (v, r) => v >= r[0] && v <= r[1], own = c.own.filter((k) => k !== null); sizes[g].add(c.docks);
        c.stacks.forEach((s) => s.forEach((k) => { n[k] = (n[k] || 0) + 1; }));
        if (!within(c.docks, G.k) || !within(c.room, G.room) || !within(own.length, G.own) || own.length > 4 || c.stacks.length !== c.docks || Object.keys(n).length !== c.docks || Object.values(n).some((v) => v !== E.CAP) || !(c.par > 0)) bad.push(g + ':' + i);
      }
    });
    ok(!bad.length, 'containers, room and one-colour containers stay in the range of their difficulty, with four groups of every colour' + (bad.length ? ' (' + bad.join(', ') + ')' : ''));
    ok(sizes.slice(0, 3).every((s) => s.size > 1), 'one difficulty deals puzzles of different sizes');
    ok(eq(E.puzzle(1, 7), E.puzzle(1, 7)) && !eq(E.puzzle(1, 7).stacks, E.puzzle(1, 8).stacks), 'a number always deals the same puzzle, another number another one');
    const rng = (a) => () => (a = (a * 16807) % 2147483647) / 2147483647;
    ok(eq(E.dailyPuzzle('2026-12-27', rng(5)), E.dailyPuzzle('2026-12-27', rng(5))) && !eq(E.dailyPuzzle('2026-12-27', rng(5)).stacks, E.dailyPuzzle('2026-12-28', rng(6)).stacks), 'the daily depends only on the random numbers of its date');
  }

  function testTracks() {
    head('Sorting Yard: tracks');
    const kinds = {}, wrong = [], blind = []; let recent = [], seed = 1, twice = 0, alike = 0; const seen = [];
    for (let i = 0; i < 60; i++) {
      const c = E.freshTrack({ id: 'puzzle', seed: i, docks: 4 + i % 9, stacks: [] }, recent, () => (seed = (seed * 48271) % 2147483647)), T = E.trackOf(c), o = E.outline(T), kind = T.shape || 'loop';
      kinds[kind] = (kinds[kind] || 0) + 1; if (T.docks.length < c.docks) wrong.push(i);
      if (seen.slice(-11).some((q) => q[0] === o)) twice++; if (seen.slice(-2).some((q) => q[1] === kind)) alike++; seen.push([o, kind]);
      if (T.pt.some((p, k) => { const q = T.pt[(k + 1) % T.n]; return Math.hypot(p.x - q.x, p.z - q.z) > .5; })) wrong.push('gap ' + i);
      if (T.open && !T.tunnels.length) wrong.push('no tunnel ' + i);
      if (T.shape === 'eight' && !(T.cross && T.pt.some((p) => p.y > 1) && T.pt.every((p) => !p.hid))) blind.push('eight ' + i);
      if (T.shape === 'split' && T.tunnels.some(([a, l]) => Math.min(Math.abs(T.pt[a].x - T.pt[(a + l - 1) % T.n].x), Math.abs(T.pt[a].z - T.pt[(a + l - 1) % T.n].z)) > .3)) blind.push('split ' + i);
    }
    ok(!wrong.length, 'every track is one closed way with a bay for each container' + (wrong.length ? ' (' + wrong.slice(0, 5).join(', ') + ')' : ''));
    ok(!blind.length, 'a track only ever crosses itself on an open bridge, never inside a hill or a building' + (blind.length ? ' (' + blind.slice(0, 5).join(', ') + ')' : ''));
    ok(['S', 'U', 'L', 'eight', 'split', 'loop'].every((k) => kinds[k] > 2), 'S, U and L tunnels, figure-eights, split tracks and plain loops all turn up (' + JSON.stringify(kinds) + ')');
    let roads = 0, lost = 0, paved = 0; for (let i = 1; i < 80; i++) {
      const t = E.trackOf(Object.assign(E.puzzle(2, i), { track: i })); if (t.ramp || t.sites.some((q) => q.style === 2)) paved++;
      ['west', 'post', 'pirate', 'farm'].forEach((p) => { const v = E.onLand(t, p); if (v.ramp || v.pt.some((q) => q.dip) || v.sites.some((q) => q.style === 2)) roads++; if (v.docks !== t.docks || v.pt.length !== t.pt.length || v.pt.some((q, k) => q.x !== t.pt[k].x || q.z !== t.pt[k].z)) lost++; });
    }
    ok(paved > 3 && !roads && !lost, 'highways and ramps are only drawn on the Highway, and the track stays the same elsewhere (' + paved + ')');
    ok(twice === 0 && alike === 0 && recent.length === 12, 'a new game never repeats one of the last twelve outlines or the kind of the last two');
  }

  function testPlay() {
    head('Sorting Yard: the bot wins by the real physics');
    [0, 1, 2].forEach((g) => {
      let over = 0, off = 0, sum = true; const cfg = E.puzzle(g, 11);
      const { S } = play(E, cfg, 900, (s, t) => {
        if (s.objs.length > cfg.room * E.GROUP) over++;
        s.objs.forEach((o) => { const p = t.pt[o.i]; if (!(Math.hypot(o.x - p.x, o.z - p.z) < .65)) off++; });
        if (s.objs.length + s.docks.reduce((n, c) => n + (c ? c.slots.reduce((m, l) => m + l.m.length, 0) : 0), 0) !== cfg.docks * E.CAP * E.GROUP) sum = false;
      });
      ok(S.over === 'win' && S.done === cfg.goal, 'difficulty ' + (g + 1) + ' is won (' + S.clicks + ' picks, par ' + cfg.par + ')');
      ok(!over && !off && sum, 'the track never holds more than its room, nobody leaves it and nobody gets lost');
      ok(E.stars(S) >= 1 && E.stars(S) <= 3 && E.target(cfg) >= cfg.par, 'stars go from one to three');
    });
    const { S } = play(E, E.endless(3), 60); ok(S.done > 0 && S.t > 20, 'the endless game fills containers while others arrive (' + S.done + ')');
    // a colour with a container of its own never settles anywhere else, in a puzzle or in the endless game
    let astray = 0, home = 0; [E.puzzle(2, 21), E.endless(6)].forEach((c) => {
      const { S: R, T } = E.newRun(c);
      for (let f = 0; f < (c.stacks ? 6000 : 2400) && !R.over; f++) {
        const own = {}; R.docks.forEach((q) => { if (q && q.sp != null && q.st !== 'out' && !q.done) own[q.sp] = 1; });
        E.step(R, T, 1 / 60); R.ev.splice(0).forEach((e) => { if (e.e !== 'in' || !own[e.k]) return; const q = R.docks[e.di]; if (q && q.sp === e.k) home++; else if (q && q.sp !== e.k) astray++; });
        if (f % 12 === 0) { const d = E.bot(R); if (d >= 0) E.tap(R, d); }
      }
    });
    ok(home >= 2 * E.GROUP && !astray, 'a colour with its own container waits for that one (' + home + ' in, ' + astray + ' elsewhere)');
    // colours come in a fixed order, the easiest to tell apart first
    const COLOURS = [0, 1, 2, 3, 4, 8, 9, 6, 5, 7, 11, 10], same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    ok([[0, 1], [0, 2], [1, 3], [2, 4], [4, 5]].every(([g, n]) => { const c = E.puzzle(g, n); return same([...new Set([].concat(...c.stacks))], COLOURS.slice(0, c.k)); }) && E.newRun(E.endless(4)).S.order.join() === COLOURS.slice(0, 10).join(), 'every game uses the first colours of the list');
    ok([5, 6, 7].every((n) => { const c = E.puzzle(0, n); return E.target(c) === c.par + 1; }) && E.target(E.puzzle(4, 5)) > E.puzzle(4, 5).par + 3, 'three stars on Easy leave one pick to spare, harder grades a little more');
    let dumps = 0, crowded = 0, loaded = 0; [3, 4].forEach((n) => {
      const { S: R, T } = E.newRun(E.endless(n)), begun = {}, load = (c) => c.slots.reduce((q, l) => q + l.m.length, 0);
      for (let f = 0; f < 60 * 75 && !R.over; f++) {
        E.step(R, T, 1 / 60); R.ev.length = 0;
        const now = R.docks.filter((c) => c && c.dump && c.act && !begun[c.id]);
        if (now.length) { dumps += now.length; now.forEach((c) => { begun[c.id] = 1; }); if (R.objs.length + R.docks.reduce((q, c) => q + (c && c.dump && c.act ? load(c) : 0), 0) + E.GROUP > R.cfg.room * E.GROUP) crowded++; }
        R.docks.forEach((c) => { if (c && c.st === 'out' && c.slots.length && !E.filled(c)) loaded++; });
        if (f % 12 === 0) { const d = E.bot(R); if (d >= 0) E.tap(R, d); }
      }
    });
    ok(dumps > 3 && !crowded, 'a striped container waits until the track has room for its whole load and one group more (' + dumps + ')');
    ok(!loaded, 'nobody drives off with a load that is not finished');
    // a player who only watches loses nothing, with or without the hard endless mode
    ok([1, 2].every((n) => { const { S: R, T } = E.newRun(E.endless(n)); R.cfg.hard = n === 2; for (let f = 0; f < 60 * 240 && !R.over; f++) { E.step(R, T, 1 / 60); R.ev.length = 0; } return !R.over; }), 'four minutes without a pick do not end the endless game');
    // more on the track than it holds ends the game within seconds, even while some could still get in
    ok([2, 3, 6].every((n) => {
      const { S: R, T } = E.newRun(E.endless(n)); let long = 0, now = 0;
      for (let f = 0; f < 60 * 60 && !R.over; f++) { E.step(R, T, 1 / 60); R.ev.length = 0; now = R.objs.length > R.cfg.room * E.GROUP ? now + 1 : 0; long = Math.max(long, now); if (f % 20 === 0) R.docks.forEach((c, i) => E.tap(R, i)); }
      return R.over === 'jam' && long <= 60 * 3 + 2;
    }), 'letting everybody out at once overfills the track and ends the game');
    // six bays taken, others waiting, and no colour with four groups: somebody has to make room
    const settle = (fill, sec, dump, also) => {
      const { S: R, T } = E.newRun(E.endless(5)), one = R.docks.find((c) => c), make = (ks) => ({ id: R.id++, sp: null, dump: false, st: 'dock', t: 0, tries: 0, act: null, slots: ks.map((k) => ({ k, m: Array.from({ length: E.GROUP }, () => ({ id: R.id++, p: 1 })) })) });
      ok(!!one, 'the endless game starts with containers'); R.docks = fill.map(make); R.line = [make([5, 6, 5, 6])]; R.line[0].st = 'line'; R.line[0].dump = !!dump; R.next = 1e6; if (also) also(R); const ids = R.docks.map((c) => c.id), quit = [], sizes = [];
      for (let f = 0; f < 60 * sec; f++) { E.step(R, T, 1 / 60); R.ev.splice(0).forEach((e) => { if (e.e === 'quit') quit.push(e.di); if (e.e === 'arrive' && R.docks[e.di].dump) sizes.push(R.docks[e.di].slots.length); }); }
      return { R, quit, sizes, gone: ids.filter((id) => !R.docks.some((c) => c && c.id === id)).length };
    };
    const a = settle([[0, 1, 0], [], [1, 2, 1], [], [2, 3, 2], [3, 4]], 8), b = settle([[0, 1, 0], [2, 0, 2], [3, 1, 3], [4, 2, 4], [6, 3, 6], [5, 4]], 5.6);
    ok(a.quit.join() === '1,3' || a.quit.slice(0, 2).sort().join() === '1,3', 'when no colour can fill a container, the empty ones leave');
    ok(b.quit[0] === 5 && b.R.objs.length > 0, 'without an empty one, the one with the least in it unloads and leaves');
    ok(settle([[0, 0, 1], [], [0, 1, 0], [2, 1], [2, 3, 2], [3, 4]], 8).quit.length === 0, 'nobody leaves while a colour still has its four groups');
    // one empty container is enough: a second one leaves within seconds, one that was paid for only after it was used
    const two = [[0, 0, 1], [], [0, 1, 0], [], [2, 3, 2], [3, 4]], c = settle(two, 5), d = settle(two, 20), p = settle(two, 20, false, (R) => { R.docks[1].free = R.docks[1].paid = true; }), q = settle(two, 20, false, (R) => { R.docks[1].paid = R.docks[3].paid = true; });
    ok(!c.quit.length && d.quit.join() === '1' && p.quit.join() === '3' && !q.quit.length, 'of two empty containers one leaves after six seconds and one stays, and a bought one is never sent away unused');
  }

  function testSaves() {
    head('Sorting Yard: saved games');
    const c = E.freshTrack(E.puzzle(1, 5), [], () => 77), { S } = open(E, c, 8), snap = JSON.parse(JSON.stringify(E.snapshot(S))), back = E.restore(snap);
    ok(!!back && back.S.clicks === S.clicks && eq(back.S.docks, JSON.parse(JSON.stringify(S.docks))) && eq(back.S.objs, JSON.parse(JSON.stringify(S.objs))), 'a puzzle comes back as it was left');
    ok(!!back && back.S.cfg.track === 77 && E.outline(back.T) === E.outline(E.trackOf(c)), 'on the same track');
    const e = open(E, E.endless(9), 20).S; ok(!!E.restore(JSON.parse(JSON.stringify(E.snapshot(e)))), 'so does an endless game');
    const spoil = [(o) => { o.v = 1; }, (o) => { o.grade = 9; }, (o) => { o.seed = '__proto__'; }, (o) => { o.run = null; }, (o) => { o.track = 'x'; }, (o) => { o.run.docks.pop(); }, (o) => { o.run.docks[0] = null; }, (o) => { o.run.docks[0].slots = 3; },
      (o) => { o.run.objs.push({}); }, (o) => { o.run.objs[0].i = 1e9; }, (o) => { o.run.objs.pop(); }, (o) => { o.run.t = 'x'; }, (o) => { o.run.over = 'win'; }, (o) => { o.run.done = 3; }, (o) => { o.daily = 'x'; }, (o) => { o.run.docks.find((q) => q.slots.length).slots[0].k = 99; }];
    const passed = spoil.map((f, i) => { const o = JSON.parse(JSON.stringify(snap)); f(o); let r = null; try { r = E.restore(o); } catch (x) { return i; } return r === null ? -1 : i; }).filter((i) => i >= 0);
    ok(S.objs.length > 0 && !passed.length, 'a damaged save is refused, never played and never thrown on' + (passed.length ? ' (' + passed.join(', ') + ')' : ''));
    ok([null, 1, 'x', [], {}].every((o) => E.restore(o) === null), 'neither is something that is no save at all');
    ok([E.cleanCount(7), E.cleanCount(-1), E.cleanCount('9'), E.cleanCount(null)].join() === '7,0,0,0' && eq(E.cleanRecent([[1, 'S'], 3, ['x', 1]]), [[1, 'S']]), 'progress from storage is cleaned');
  }

  function testCoins() {
    head('Sorting Yard: help and places for coins');
    ok(eq(E.PRICES, { box: 50, slot: 40, turn: 25, place: 100, marble: 500 }), 'an empty container costs 50, a slot 40, a reshuffle 25, a place 100 and the Marble Run 500');
    const run = (g, n) => { const c = E.puzzle(g, n), r = E.newRun(c); for (let i = 0; i < 240; i++) E.step(r.S, r.T, 1 / 60); r.S.ev.length = 0; return r; };
    const a = run(1, 5), room = a.S.cfg.room, base = JSON.stringify(E.puzzle(1, 5));
    const parked = a.S.docks.length, more = Math.min(3, a.T.spare.length);
    ok(a.S.docks.every(Boolean) && parked === a.S.cfg.docks && a.T.docks.length === parked, 'a puzzle starts without an empty bay');
    ok(E.canHelp(a.S, a.T, 'box') && E.help(a.S, a.T, 'box') && a.S.docks.length === parked + 1 && a.T.docks.length === parked + 1 && !a.S.docks[parked].slots.length, 'a bought container comes with a bay of its own');
    for (let i = 1; i < more; i++) E.help(a.S, a.T, 'box');
    ok(!E.canHelp(a.S, a.T, 'box') && !E.help(a.S, a.T, 'box'), 'no more than three, and only while the map has room');
    ok(more === 3 && a.S.docks.length === parked + 3 && a.S.docks.every(Boolean), 'three of them on a map with room');
    ok([1, 2, 3].every((n) => E.help(a.S, a.T, 'slot') && a.S.cfg.room === room + n) && !E.help(a.S, a.T, 'slot'), 'each slot bought is room for one more group, three at most');
    ok(JSON.stringify(E.dealt(a.S)) === base, 'a retry starts from the puzzle as it was dealt');
    // the endless game opens a bay for every ten filled, and a saved one keeps them
    const n = E.newRun(E.endless(3)), start = n.S.docks.length; for (const done of [9, 10, 30]) { n.S.done = done; for (let i = 0; i < 5; i++) E.step(n.S, n.T, 1 / 60); ok(n.S.docks.length === start + Math.floor(done / 10) && n.T.docks.length === n.S.docks.length, 'bays with ' + done + ' filled'); }
    n.S.ev.length = 0; const kept = E.restore(JSON.parse(JSON.stringify(E.snapshot(n.S)))); ok(!!kept && kept.T.docks.length === start + 3 && eq(kept.T.docks, n.T.docks), 'a saved endless game keeps its bays');
    const cheat = E.snapshot(n.S); cheat.run.docks.push(null); ok(!E.restore(cheat), 'and none that were not earned');
    const b = run(1, 5), di = b.S.docks.findIndex((c, i) => E.canHelp(b.S, b.T, 'turn', i)), was = b.S.docks[di].slots.map((l) => l.k), back = was[0];
    ok(E.help(b.S, b.T, 'turn', di) && b.S.docks[di].slots.map((l) => l.k).pop() === back && eq(b.S.docks[di].slots.map((l) => l.k).sort(), was.slice().sort()), 'a reshuffle brings the colour at the back to the front and loses nobody');
    ok(!E.canHelp(b.S, b.T, 'turn', di), 'not again while they are still moving'); for (let i = 0; i < 60; i++) E.step(b.S, b.T, 1 / 60);
    ok(E.canHelp(b.S, b.T, 'turn', di), 'but afterwards');
    [a, b].forEach((r, i) => {
      const o = JSON.parse(JSON.stringify(E.snapshot(r.S))), s = E.restore(o);
      ok(!!s && s.S.cfg.room === r.S.cfg.room && eq(s.S.docks, JSON.parse(JSON.stringify(r.S.docks))), 'a saved game keeps what was bought (' + (i + 1) + ')');
      o.run.more = 9; ok(E.restore(o) === null, 'and room nobody can buy is refused');
      for (let f = 1; !r.S.over && r.S.t < 900; f++) { E.step(r.S, r.T, 1 / 60); r.S.ev.length = 0; if (f % 12 === 0) { const d = E.bot(r.S); if (d >= 0) E.tap(r.S, d); } }
      ok(r.S.over === 'win', 'and the puzzle can still be won');
    });
    const all = ['west', 'post', 'air', 'road'];
    ok(eq(E.cleanPlaces(null, all), ['west', 'post']) && eq(E.cleanPlaces(['road', 'x', 3], all), ['west', 'post', 'road']), 'two places are free, bought ones stay, nothing else gets in');
  }

  function testBroken() {
    head('Sorting Yard: the checks above fail on a broken engine');
    const crowd = broken('const limit = cfg.room * GROUP', 'const limit = 9999'); let most = 0; const cfg = crowd.puzzle(1, 5);
    const { S, T: tr } = crowd.newRun(cfg); for (let f = 0; f < 60 * 20; f++) { S.docks.forEach((c, i) => { if (f % 30 === 0) crowd.tap(S, i); }); crowd.step(S, tr, 1 / 60); S.ev.length = 0; most = Math.max(most, S.objs.length); }
    ok(most > cfg.room * crowd.GROUP, 'without the limit the track holds more than its room (' + most + ' of ' + cfg.room * crowd.GROUP + ')');
    const same = broken('(recent.some(r => r[0] === o)', '(false'); let r = [], s = 1, twice = 0; const seen = [];
    for (let i = 0; i < 150; i++) { const o = same.outline(same.trackOf(same.freshTrack({ id: 'puzzle', seed: i, docks: 4, stacks: [] }, r, () => (s = (s * 48271) % 2147483647)))); if (seen.slice(-11).indexOf(o) >= 0) twice++; seen.push(o); }
    ok(twice > 0, 'without its memory of outlines a new game repeats one (' + twice + ' of 150)');
  }

  function testPage() {
    head('Sorting Yard: page, texts and listing');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games, gm = games.find((g) => g.id === 'sortingyard');
    const scripts = ['gl.js', 'places.js', 'scene.js'], all = html + scripts.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    ok(!!gm && scripts.every((f) => gm.files.indexOf('games/sortingyard/' + f) >= 0 && html.indexOf('<script src="' + f + '"></script>') > 0), 'the page loads its three drawing files and games.json lists them');
    ok(html.indexOf("accent: '" + gm.color + "'") > 0 && fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8').indexOf('fill="' + gm.soft + '"') > 0, 'page and icon use the listed colours');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|https?:\/\/(?!www\.w3\.org)/.test(all), 'no direct storage, history, network, interval or clock');
    ok(!/\?\?|\|\|=|\?\.[a-zA-Z(\[]|color-mix|:has\(|@layer|[^-]inset:/.test(all), 'nothing the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    const keys = [...new Set((html.match(/\n {8}(sy[A-Za-z0-9_]*): /g) || []).map((s) => s.trim().replace(/:$/, '')))], count = (k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length;
    ok(keys.length >= 40 && keys.every((k) => count(k) === LOCALE_CODES.length), 'every string exists once in each of the 14 languages (' + keys.length + ')');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8'), used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    ok(used.length > 25 && used.every((k) => keys.indexOf(k) >= 0 || new RegExp('\\b' + k + ': ').test(core)), 'every C.t key the page uses exists');
    const texts = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['syPar', 'syRow', 'syFaster'].every((k) => texts(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with numbers keep their placeholders');
    const ctxStats = ['track', 'picks', 'filled'].every((k) => html.indexOf("stat('" + k + "'") > 0) && !/S\.score/.test(html) && /rail: true/.test(html);
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8'), ids = ['sy-first', 'sy-hard', 'sy-fifty'], row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'the three awards are listed, unlocked and named in all 14 languages');
    ok(!/data-awards/.test(html) && ctxStats && /c\.grade >= 2 && !S\.helps\) C\.achievements\.unlock\('sy-hard'\)/.test(html), 'the numbers and the awards button are the core bar’s own, and help for coins rules out the hard one');
    const box = { window: {} }; vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(dir, 'gl.js'), 'utf8'), box); const G = box.window.YardGL, geo = G.orb(1, 8, 6), ball = G.fuse([{ geo, color: '#336699', pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] }]), xyz = new Float32Array(ball.data);
    ok(ball.count === geo.p.length / 3 && ball.points < ball.count / 2 && ball.index.length === ball.count && geo.p.every((v, i) => Math.abs(v - xyz[ball.index[Math.floor(i / 3)] * 5 + i % 3]) < 1e-5), 'a model keeps every shared point once and still has all its faces (' + ball.points + ' of ' + ball.count + ')');
    ok(!/shareText|paint:/.test(html) && /onAgain: \(\) => start\(fresh\(/.test(html) && /syGiveUp'\), onClick: giveUp/.test(html), 'giving up ends the game at once, and the result offers a new map and nothing to share');
    const pay = JSON.parse((html.match(/PAY = (\[[^\]]+\])/) || [0, '[]'])[1]); ok(pay.length === 5 && pay.every((n, i) => !i || n > pay[i - 1]) && pay[4] + 3 <= 40, 'a harder puzzle pays more coins, within what other games pay (' + pay.join(', ') + ')');
    const places = fs.readFileSync(path.join(dir, 'places.js'), 'utf8') + fs.readFileSync(path.join(dir, 'scene.js'), 'utf8');
    ok(keys.filter((k) => k.indexOf('sy_') === 0).length === 11 && keys.filter((k) => k.indexOf('sy_') === 0).every((k) => new RegExp('\\b' + k.slice(3) + ': ').test(places) || new RegExp('\\b' + k.slice(3) + ' ?[=:(]').test(places)), 'each of the eleven places is drawn and named');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8'); ok(md.indexOf('| Sorting Yard |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const base = path.join(ROOT, 'fastlane/metadata/android'), store = fs.readdirSync(base).filter((d) => fs.existsSync(path.join(base, d, 'full_description.txt')));
    ok(store.length === 14 && store.every((d) => { const t = fs.readFileSync(path.join(base, d, 'full_description.txt'), 'utf8'); return t.length <= 4000 && t.indexOf('\n* ' + gm.name[d.slice(0, 2)] + ' ') > 0; }), 'the store text lists it in all 14 languages and fits 4000 characters');
  }

  return { testPuzzles, testTracks, testPlay, testSaves, testCoins, testBroken, testPage };
};
