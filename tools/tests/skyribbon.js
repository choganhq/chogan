// Sky Ribbon (#2104): the test pilot flies every routine with the three buttons a player
// has, and the page, catalogue and awards are checked against each other.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('skyribbon', 'SkyRibbonEngineFactory');
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

  function fly(L, pilot) {
    const S = E.start(L);
    const seen = { ring: 0, miss: 0, bump: 0, roll: 0, end: 0 };
    for (let i = 0; i < 60 * 400 && !S.over; i++) {
      const c = pilot(S, L);
      E.step(S, L, c.pitch, c.roll).forEach(e => seen[e.t]++);
    }
    return { S, seen };
  }

  function testSkyRibbonRoutines() {
    head('Sky Ribbon: every routine can be flown with three stars');
    ok(E.ROUTINES.length === 8, 'eight routines');
    let total = 0;
    for (let n = 1; n <= E.ROUTINES.length; n++) {
      const L = E.routine(n), { S, seen } = fly(L, E.bot);
      ok(L.gates.length >= 6 && S.over && seen.end === 1, `routine ${n} comes to its end`);
      ok(S.hits === L.gates.length && S.bumps === 0 && E.stars(S, L) === 3, `routine ${n}: ${S.hits}/${L.gates.length} rings, ${S.bumps} bumps`);
      ok(L.gates.every(g => g.y - g.r > E.FLOOR && g.y + g.r < E.CEIL), `routine ${n}: every ring is inside the sky`);
      ok(S.t > 10 && S.t < 150, `routine ${n} is short (${Math.round(S.t)} s)`);
      total += S.t;
    }
    ok(total > 240 && total < 900, `the whole show is one sitting (${Math.round(total)} s)`);
    const all = [];
    for (let n = 1; n <= 8; n++) all.push(...E.routine(n).gates);
    ok(all.some(g => g.roll) && all.some(g => g.arc && g.arc.s > 0) && all.some(g => g.arc && g.arc.s < 0), 'rolls, loops and downward loops all appear');
  }

  function testSkyRibbonDaily() {
    head('Sky Ribbon: the daily show is one show a day and always flyable');
    ok(JSON.stringify(E.daily(5)) === JSON.stringify(E.daily(5)), 'the same seed gives the same show');
    ok(JSON.stringify(E.daily(5)) !== JSON.stringify(E.daily(6)), 'another seed gives another show');
    const bad = [];
    for (let s = 1; s <= 120; s++) {
      const L = E.daily(s * 7919), { S } = fly(L, E.bot);
      if (E.stars(S, L) !== 3) bad.push(s);
    }
    ok(!bad.length, `120 days flown with three stars (failed: ${bad.join(' ') || 'none'})`);
  }

  function testSkyRibbonRules() {
    head('Sky Ribbon: rings, rolls, the ground and saved flights');
    const L = E.routine(1);
    // hands off: level flight passes the first ring and misses the higher ones
    const idle = fly(L, () => ({ pitch: 0, roll: false }));
    ok(idle.S.over && idle.S.hits >= 1 && idle.seen.miss >= 2 && E.stars(idle.S, L) === 0, `doing nothing does not pass (${idle.S.hits}/6)`);
    // nose down all the way: the ground bounces the plane and the flight still ends
    const dive = fly(L, S => ({ pitch: S.t < 0.6 ? -1 : 0, roll: false }));
    ok(dive.seen.bump > 0 && dive.S.y >= E.FLOOR && dive.S.over, 'the ground bounces the plane and the routine still ends');
    // a roll ring flown level without rolling does not count
    const R = E.routine(3);
    const flat = fly(R, (S, l) => ({ pitch: E.bot(S, l).pitch, roll: false }));
    ok(flat.S.hits === R.gates.filter(g => !g.roll).length, 'a dashed ring needs a roll');
    const S = E.start(R);
    E.step(S, R, 0, true);
    ok(S.roll > 0, 'the button starts a roll');
    for (let i = 0; i < 70; i++) E.step(S, R, 0, false);
    E.step(S, R, 0, true);
    ok(S.roll === 0 && S.rest > 0, 'a short rest between two rolls');
    // a loop: holding one button brings the plane round
    const H = E.start(L);
    let upside = false;
    for (let i = 0; i < 240; i++) { E.step(H, L, 1, false); if (Math.cos(H.h) < -0.9) upside = true; }
    ok(upside, 'holding nose up flies a loop');
    const mid = E.start(E.routine(4));
    for (let i = 0; i < 600; i++) { const c = E.bot(mid, E.routine(4)); E.step(mid, E.routine(4), c.pitch, c.roll); }
    const back = E.restore(JSON.parse(JSON.stringify(mid)), E.routine(4));
    ok(back && back.next === mid.next && back.x === mid.x && back !== mid, 'a saved flight comes back');
    ok(!E.restore(null, L) && !E.restore({}, L) && !E.restore(Object.assign({}, mid, { x: 'a' }), E.routine(4)) && !E.restore(Object.assign({}, mid, { next: 999 }), E.routine(4)), 'a broken save is thrown away');
    const g = E.guide(E.routine(4));
    ok(g.pts.length > 100 && g.at.length === E.routine(4).gates.length && g.at.every((v, i) => !i || v >= g.at[i - 1]), 'the dotted line reaches every ring');
  }

  function testSkyRibbonPage() {
    head('Sky Ribbon: page, catalogue and awards');
    const html = read('www/games/skyribbon/index.html');
    const blocks = [...html.matchAll(/\n      (\w\w): \{\n([\s\S]*?)\n      \}/g)];
    ok(blocks.length === LOCALE_CODES.length && LOCALE_CODES.every(c => blocks.some(b => b[1] === c)), `strings for every language (${blocks.length})`);
    const keys = b => [...b.matchAll(/(?:^\s*|', )(srb\w+): '/gm)].map(m => m[1]).sort().join();
    ok(blocks.length > 0 && keys(blocks[0][2]).length > 100 && blocks.every(b => keys(b[2]) === keys(blocks[0][2])), 'every language has the same keys');
    const used = [...html.matchAll(/'(srb[A-Z]\w*)'/g)].map(m => m[1]);
    ok(used.length > 10 && used.every(k => keys(blocks[0][2]).split(',').includes(k)), 'every key the page asks for exists');
    const entry = JSON.parse(read('www/games.json')).games.find(x => x.id === 'skyribbon');
    ok(entry && entry.cat === 'skill' && entry.people === 1 && entry.path === 'games/skyribbon/index.html' && entry.daily !== false, 'in the catalogue');
    ok(LOCALE_CODES.every(c => entry.name[c] && entry.summary[c] && html.includes(`${c}: '${entry.name[c]}'`)), 'name and summary in every language, the same name on the page');
    ok(html.includes(`'${entry.color}'`) && read('www/games/skyribbon/icon.svg').includes(`rx="22" fill="${entry.soft}"`), 'accent and soft tint match');
    const awards = read('www/lib/awards.js'), core = read('www/lib/chogan.js');
    ['srb-first', 'srb-clean', 'srb-all', 'srb-daily'].forEach(id => {
      ok(awards.split(`id: '${id}'`).length === 2 && core.includes(`id: '${id}'`) && html.includes(`unlock('${id}')`), `award ${id}`);
    });
    ok(/srb: 'skyribbon'/.test(core), 'award prefix');
    ok(!/deviceorientation|devicemotion/.test(html), 'no tilt control');
  }

  return { testSkyRibbonRoutines, testSkyRibbonDaily, testSkyRibbonRules, testSkyRibbonPage };
};
