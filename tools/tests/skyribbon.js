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
      ok(S.t >= 120 && S.t <= 185, `routine ${n} takes two to three minutes (${Math.round(S.t)} s)`);
      total += S.t;
    }
    ok(total > 960 && total < 1500, `one routine is a sitting, the show several (${Math.round(total)} s)`);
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

  function testSkyRibbonFormation() {
    head('Sky Ribbon: formation flying along the dotted line');
    const tol = [1, 2, 3, 4, 5, 6, 7, 8].map(n => E.routine(n).tol);
    ok(tol.every((t, i) => t > 0 && (!i || t < tol[i - 1])), `the band gets narrower (${tol.join(' ')})`);
    let full = 0, flights = 0;
    const levels = [1, 2, 3, 4, 5, 6, 7, 8].map(n => E.routine(n));
    for (let s = 1; s <= 120; s++) levels.push(E.daily(s * 7919));
    levels.forEach(L => {
      const { S } = fly(L, E.bot);
      flights++;
      if (S.form === L.gates.length && S.score >= (10 + E.FORM) * L.gates.length) full++;
    });
    ok(flights === 128 && full === flights, `the test pilot stays in formation to every ring (${full}/${flights})`);
    // the same flight beside a line moved far away: every ring, no bonus
    const L = E.routine(1), near = fly(L, E.bot);
    const F = E.routine(1);
    F.path.pts = F.path.pts.map(p => [p[0], p[1] + 30]);
    const far = fly(F, E.bot);
    ok(far.S.hits === F.gates.length && far.S.form === 0 && near.S.score - far.S.score === E.FORM * F.gates.length, 'away from the line the rings pay no bonus');
    // a line a little to the side is fine early on and too far on the last routine
    const shifted = n => {
      const R = E.routine(n);
      R.path.pts = R.path.pts.map(p => [p[0], p[1] + 7]);
      return fly(R, E.bot).S.form / R.gates.length;
    };
    ok(shifted(1) > 0.8 && shifted(8) < 0.5, `7 m off: ${shifted(1).toFixed(2)} on the first, ${shifted(8).toFixed(2)} on the last`);
    // a saved flight keeps its bonus, and one saved before there was a bonus still loads
    const M = E.routine(2), mid = E.start(M);
    for (let i = 0; i < 600; i++) { const c = E.bot(mid, M); E.step(mid, M, c.pitch, c.roll); }
    const back = E.restore(JSON.parse(JSON.stringify(mid)), M);
    ok(mid.form > 0 && back.form === mid.form && back.gi === mid.gi && back.near === mid.near, 'a saved flight keeps its formation count');
    const old = JSON.parse(JSON.stringify(mid));
    ['gi', 'gf', 'on', 'near', 'span', 'form'].forEach(k => delete old[k]);
    const o = E.restore(old, M);
    ok(o && o.form === 0 && o.gi === 0 && o.span === 0, 'an older save still loads');
    const html = read('www/games/skyribbon/index.html');
    ok(html.includes("C.t('srbFormation')") && html.includes("srbFormHit"), 'formation is shown on screen and in the result');
  }

  function testSkyRibbonWingmen() {
    head('Sky Ribbon: formation is measured from the wingmen');
    const L = E.routine(1);
    // on the dotted line all the way, but the wingmen trail further back than they should
    const S = E.start(L);
    let most = 0;
    for (let i = 0; i < 60 * 400 && !S.over; i++) {
      S.wu = S.gi + S.gf - 9;
      const c = E.bot(S, L);
      E.step(S, L, c.pitch, c.roll);
      most = Math.max(most, E.drift(S, L));
    }
    ok(S.hits === L.gates.length && S.form === 0 && most > L.tol, `on the line but far from the wingmen pays nothing (${S.form} bonuses, ${most.toFixed(1)} m)`);
    const T = E.start(L);
    let worst = 0;
    for (let i = 0; i < 60 * 400 && !T.over; i++) { const c = E.bot(T, L); E.step(T, L, c.pitch, c.roll); worst = Math.max(worst, E.drift(T, L)); }
    ok(T.over && worst < 2, `the test pilot keeps its spacing (${worst.toFixed(2)} m at worst)`);
    const w = E.wings(E.start(L), L);
    ok(w.length === 2 && w.every(p => p.x < 0) && w[0].y > L.startY && w[1].y < L.startY, 'one wingman behind on each side');
    ok(read('www/games/skyribbon/index.html').includes('E.wings(S, L).forEach'), 'the page draws the wingmen the score measures');
  }

  function testSkyRibbonSplitS() {
    head('Sky Ribbon: the split S');
    const has = g => g.some(x => x.half === 1);
    const fixed = [1, 2, 3, 4, 5, 6, 7, 8].filter(n => has(E.routine(n).gates));
    ok(fixed.length >= 1, `in a fixed routine (${fixed.join(' ')})`);
    let days = 0;
    for (let s = 1; s <= 120; s++) if (has(E.daily(s * 7919).gates)) days++;
    ok(days > 0 && days < 120, `in some daily shows (${days} of 120)`);
    if (!fixed.length) return;
    const L = E.routine(fixed[0]), at = L.gates.findIndex(x => x.half === 1);
    const [a, b, c] = L.gates.slice(at, at + 3);
    ok(a.roll && b.dir === -1 && b.y < a.y && b.x === a.x && c.half === 2 && c.roll && c.y === a.y, 'half roll, half a loop down, and the way back up');
    const S = E.start(L), seen = [];
    for (let i = 0; i < 60 * 400 && !S.over; i++) {
      const p = E.bot(S, L), was = S.next;
      E.step(S, L, p.pitch, p.roll);
      if (S.next !== was && was >= at && was <= at + 2) seen.push({ inv: S.inv, left: Math.cos(S.h) < 0, hit: S.marks[was] });
    }
    ok(seen.length === 3 && seen.every(x => x.hit) && seen[1].inv === 1 && seen[1].left && !seen[2].left && S.inv === 0, `on its back going down and back, upright at the end (${JSON.stringify(seen)})`);
    // without the roll the first ring of it does not count and the plane stays upright
    const N = E.start(L);
    for (let i = 0; i < 60 * 400 && !N.over; i++) { const p = E.bot(N, L); E.step(N, L, p.pitch, p.roll && L.gates[N.next].half !== 1); }
    ok(N.over && N.marks[at] === 0, 'it needs the half roll');
  }

  function testSkyRibbonTime() {
    head('Sky Ribbon: only flying time is counted');
    const L = E.routine(1), S = E.start(L);
    ok(E.flightMs(S) === 0, 'nothing before take-off');
    for (let i = 0; i < 90; i++) E.step(S, L, 0, false);
    ok(E.flightMs(S) === 1500, `90 steps are a second and a half (${E.flightMs(S)})`);
    const html = read('www/games/skyribbon/index.html');
    ok(html.includes('timeMs: E.flightMs(S)') && !html.includes('startedAt'), 'the result takes its time from the flight, not the clock');
  }

  // two flights saved by the first version (#2104), one ring before their old ends
  const OLD_ROUTINE_6 = '{"x":560.0764654226772,"y":65.24875871726178,"h":-0.0003119074087174073,"w":-1.0672262748793597,"v":17.090204558332502,"t":47.616666666665246,"roll":0,"rest":0,"next":16,"hits":16,"bumps":0,"score":374,"marks":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"over":false,"gi":714,"gf":0.24843119091034757,"on":1,"near":0,"span":0,"form":16,"wu":714.2484311909103,"inv":0,"half":0}';
  const OLD_DAILY_7919 = '{"x":490.16401797855497,"y":41.602805038802266,"h":-0.03237244780357844,"w":-0.0007389704944474098,"v":22.916941209774514,"t":52.46666666666497,"roll":0,"rest":0,"next":19,"hits":19,"bumps":0,"score":435,"marks":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"over":false,"gi":787,"gf":0,"on":1,"near":0,"span":0,"form":19,"wu":787,"inv":0,"half":0}';

  function testSkyRibbonOldSaves() {
    head('Sky Ribbon: a flight saved before the longer routines goes on');
    [['routine 6', E.routine(6), OLD_ROUTINE_6, 17], ['the daily show', E.daily(7919), OLD_DAILY_7919, 20]].forEach(([name, L, json, was]) => {
      const S = E.restore(JSON.parse(json), L);
      ok(!!S && L.gates.length > was + 10, `${name}: the save loads into the longer flight (${was} -> ${L.gates.length} rings)`);
      const T = S || E.start(L);
      for (let i = 0; i < 60 * 400 && !T.over; i++) { const c = E.bot(T, L); E.step(T, L, c.pitch, c.roll); }
      ok(T.over && T.hits === L.gates.length && T.bumps === 0, `${name}: and is flown to the new end (${T.hits}/${L.gates.length})`);
    });
  }

  function testSkyRibbonCraft() {
    head('Sky Ribbon: three planes on the same routines');
    const C = E.CRAFT || {};
    ok(!!(C.jet && C.prop && C.glider), 'a jet, a propeller plane and a glider');
    ok(!!C.jet && C.jet.wmax > C.prop.wmax && C.prop.wmax > C.glider.wmax && C.jet.cruise > C.prop.cruise && C.prop.cruise > C.glider.cruise, 'they fly and turn at different rates');
    const time = {};
    ['jet', 'prop', 'glider'].forEach(c => {
      const levels = [1, 2, 3, 4, 5, 6, 7, 8].map(n => E.routine(n, c));
      for (let s = 1; s <= 60; s++) levels.push(E.daily(s * 7919, c));
      const bad = [];
      let min = 1e9, max = 0;
      levels.forEach((L, i) => {
        const { S } = fly(L, E.bot);
        if (E.stars(S, L) !== 3 || S.form !== L.gates.length) bad.push(i);
        min = Math.min(min, S.t); max = Math.max(max, S.t);
        if (i === 0) time[c] = S.t;
      });
      ok(levels.length === 68 && !bad.length, `${c}: every flight with three stars and in formation (failed: ${bad.join(' ') || 'none'})`);
      ok(min >= 120 && max <= 185, `${c}: two to three minutes (${Math.round(min)}-${Math.round(max)} s)`);
    });
    ok(time.jet < time.prop && time.prop < time.glider, 'the same routine takes the jet least and the glider most');
    const j = E.routine(1, 'jet'), p = E.routine(1), g = E.routine(1, 'glider');
    ok(j.tol < p.tol && p.tol < g.tol, `formation is tighter in the jet, looser in the glider (${j.tol} ${p.tol} ${g.tol})`);
    ok(JSON.stringify(j.gates) === JSON.stringify(g.gates), 'the rings themselves are the same');
    const html = read('www/games/skyribbon/index.html');
    ok(html.includes("ctx.store.get('craft', 'prop')") && html.includes('craft: craft }') && html.includes("ctx.button({ icon: 'gear'"), 'chosen behind a gear, remembered, and saved with the flight');
  }

  function testSkyRibbonBank() {
    head('Sky Ribbon: the horizon leans with the plane');
    const L = E.routine(1), S = E.start(L), bank = E.bank || (() => 0);
    ok(bank(S, L) === 0, 'level in level flight');
    for (let i = 0; i < 40; i++) E.step(S, L, 1, false);
    const up = bank(S, L);
    for (let i = 0; i < 80; i++) E.step(S, L, -1, false);
    const down = bank(S, L);
    ok(up > 0.05 && down < -0.05, `one way nose up, the other nose down (${up.toFixed(2)} ${down.toFixed(2)})`);
    const R = E.start(L);
    let most = 0;
    for (let i = 0; i < 70; i++) { E.step(R, L, 0, i === 0); most = Math.max(most, Math.abs(bank(R, L))); }
    ok(most > 0.1 && most < 0.3, `and rocks through a barrel roll, gently (${most.toFixed(2)})`);
    ok(read('www/games/skyribbon/index.html').includes('C.ui.reduceMotion() || eink() ? 0 : E.bank(S, L)'), 'level for reduced motion and e-ink');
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

  return { testSkyRibbonRoutines, testSkyRibbonDaily, testSkyRibbonRules, testSkyRibbonFormation, testSkyRibbonWingmen, testSkyRibbonSplitS, testSkyRibbonTime, testSkyRibbonOldSaves, testSkyRibbonCraft, testSkyRibbonBank, testSkyRibbonPage };
};
