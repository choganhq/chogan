'use strict';
// #1868: Critter Hop, a game where you only steer and every landing on a critter throws you back up. The engine
// is cut out of the page. A bot written here (not part of the game) clears every wave by the real rules, looking
// a few moves ahead on copies of the state, so it shows the waves can be won and the generator did not lie.
// Each rule is run again against a deliberately broken copy of the engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, os, spawnSync, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/critterhop/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('critterhop', 'CritterHopEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, () => to) + ';this.E=CritterHopEngineFactory();', sb);
    return sb.E;
  }

  // The bot is a function of the engine alone, so the same source plays the engine here and the real page below.
  // It tries steering left, none and right for 8, 20 and 40 steps, two moves deep, on clones, and keeps the first
  // move of the best line: kills count most, lost hearts and a long way from the nearest critter count against.
  function makeBot(En) {
    const MAC = [];
    for (const d of [-1, 0, 1]) for (const k of [8, 20, 40]) MAC.push([d, k]);
    function cost(S) {
      const Lv = En.level(S.level); let best = 1e9, padd = 1e9;
      for (const p of Lv.pads) padd = Math.min(padd, Math.abs(S.x - p.x));
      for (let i = 0; i < Lv.critters.length; i++) {
        if (S.al[i] <= 0) continue;
        const c = Lv.critters[i], cx = En.critX(c, S.tick), top = c.y - En.chh(c);
        const v = S.y <= top + 1 ? Math.abs(S.x - cx) : Math.min(Math.abs(S.x - cx) + (S.y - top) * 1.2 + 60, padd + 120 + Math.abs(S.x - cx) * 0.3);
        if (v < best) best = v;
      }
      return best;
    }
    function run(S0, seq) {
      const S = En.clone(S0); let kills = 0;
      for (const [d, k] of seq) for (let i = 0; i < k; i++) {
        const l0 = S.left; En.step(S, d);
        if (S.left < l0) kills += l0 - S.left;
        if (S.won || S.dead) return { S, kills, won: S.won };
      }
      return { S, kills, won: false };
    }
    // when no critter has fallen for a long while the same plan may be walking in a circle: for stretches of
    // 200 ticks it tries other lengths of walk
    const MAC2 = [];
    for (const d of [-1, 0, 1]) for (const k of [5, 12, 28, 60]) MAC2.push([d, k]);
    let lastLeft = -1, lastTick = 0;
    return function plan(S0) {
      let best = null;
      if (S0.tick < lastTick || S0.left < lastLeft || lastLeft < 0) { lastLeft = S0.left; lastTick = S0.tick; }
      const M = S0.tick - lastTick > 500 && Math.floor(S0.tick / 200) % 2 === 0 ? MAC2 : MAC;
      for (const a of M) for (const b of M) {
        const r = run(S0, [a, b]), S = r.S;
        const v = (r.won ? 1e6 : 0) + r.kills * 1000 - (S.lost - S0.lost) * 700 - (S.dead ? 1e5 : 0) - cost(S);
        if (!best || v > best.v) best = { v, first: a };
      }
      return best.first;
    };
  }
  function clear(En, n, limit) {
    const plan = makeBot(En), S = En.newState(n);
    while (!S.won && !S.dead && S.tick < limit) { const [d, k] = plan(S); for (let i = 0; i < k && !S.won && !S.dead; i++) En.step(S, d); }
    return S;
  }
  // a hero falling straight onto critter i of wave n, one step from touching its back
  function above(En, n, i) {
    const S = En.newState(n), c = En.level(n).critters[i];
    S.inv = 0; S.stand = false; S.tick = 100;
    S.x = En.critX(c, S.tick + 1); S.y = c.y - En.chh(c) - 2; S.vy = 120; S.vx = 0;
    return S;
  }

  function testRules() {
    head('Critter Hop: the rules');
    ok(E.WAVES === 5 && E.W === 480 && E.H === 300, 'five waves on a 480 x 300 field');
    const S = above(E, 1, 0), ev = E.step(S, 0);
    const pop = ev.find((e) => e.e === 'pop');
    ok(!!pop && pop.i === 0 && pop.chain === 1 && pop.pts === 10 && S.left === E.totalCritters(1) - 1 && S.vy < 0 && S.score === 10 && !S.stand, 'landing on a critter pops it, scores, and throws the hero back up');
    // the throw reaches the same height above the critter each time
    const c0 = E.level(1).critters[0]; let top = S.y; for (let n = 0; n < 200 && S.vy < 0; n++) { E.step(S, 0); top = Math.min(top, S.y); }
    ok(Math.abs((c0.y - E.chh(c0)) - top - 90) < 4 || Math.abs(top - (c0.y - 90)) < 4, 'a pop throws about ninety units above the critter\'s ledge (apex ' + top.toFixed(0) + ')');
    const C2 = above(E, 1, 0); C2.chain = 2; const p2 = E.step(C2, 0).find((e) => e.e === 'pop');
    ok(!!p2 && p2.chain === 3 && p2.pts === 30 && C2.bestChain === 3, 'every pop in a row is worth more: the third in a chain scores thirty');
    const C3 = above(E, 1, 0); C3.chain = 50; const p3 = E.step(C3, 0).find((e) => e.e === 'pop');
    ok(!!p3 && p3.pts === 10 * 8 && E.mult(C3) === 8, 'the multiplier stops at eight');
    // a critter hit from the side hurts, and a hurt hero is put back on its last safe spot, safe for a moment
    const H = E.newState(1), c = E.level(1).critters[0];
    H.inv = 0; H.tick = 100; H.x = E.critX(c, 101); H.y = E.GROUND - 5; H.stand = false; H.vy = 0; H.sx = 400; H.sy = E.GROUND;
    const he = E.step(H, 0);
    ok(he.some((e) => e.e === 'hurt') && H.hp === E.MAXHP - 1 && H.lost === 1 && H.stand && H.inv > 1 && E.supported(E.level(1), H.x, H.y), 'walking into a critter costs a heart and puts the hero on a ledge it can stand on, safe for a moment');
    const before = H.hp; for (let n = 0; n < 30; n++) E.step(H, 0);
    ok(H.hp === before, 'a hurt hero cannot be hurt again at once');
    const Z = E.newState(1); Z.hp = 1; Z.inv = 0; Z.tick = 100; Z.x = E.critX(c, 101); Z.y = E.GROUND;
    const ze = E.step(Z, 0);
    ok(ze.some((e) => e.e === 'dead') && Z.dead && Z.hp === 0, 'the last heart ends the wave');
    const tk = Z.tick; E.step(Z, 1); ok(Z.tick === tk, 'nothing moves after the end');
    // water
    const P = E.newState(3), pit = E.level(3).pits[0];
    P.x = (pit.x0 + pit.x1) / 2; P.y = E.DEEP + 1; P.stand = false; P.vy = 50; P.inv = 0;
    ok(E.step(P, 0).some((e) => e.e === 'hurt') && P.hp === E.MAXHP - 1, 'falling into the water costs a heart');
    // spring and post
    const L1 = E.level(1), sp = L1.pads.find((p) => !p.k), po = L1.pads.find((p) => p.k);
    const Sp = E.newState(1); Sp.x = sp.x; Sp.y = E.padTop(sp) - 1; Sp.stand = false; Sp.vy = 80; Sp.chain = 4;
    const spe = E.step(Sp, 0); let apex = Sp.y; for (let n = 0; n < 300 && Sp.vy < 0; n++) { E.step(Sp, 0); apex = Math.min(apex, Sp.y); }
    ok(spe.some((e) => e.e === 'spring') && Math.abs(apex - (sp.y - 140)) < 8 /* fixed 1/60 s steps stop the walk up a few units short of the exact apex */ && Sp.chain === 4, 'a spring throws the hero high and keeps the chain (apex ' + apex.toFixed(0) + ')');
    const Po = E.newState(1); Po.x = po.x; Po.y = E.padTop(po) - 1; Po.stand = false; Po.vy = 80; Po.chain = 4;
    const poe = E.step(Po, 0); let apex2 = Po.y; for (let n = 0; n < 300 && Po.vy < 0; n++) { E.step(Po, 0); apex2 = Math.min(apex2, Po.y); }
    ok(poe.some((e) => e.e === 'post') && apex2 < apex && Po.chain === 0, 'a post throws higher still and ends the chain (apex ' + apex2.toFixed(0) + ')');
    // hearts
    const hp = E.level(3).hearts[0], He = E.newState(3); He.hp = 2; He.x = hp.x; He.y = hp.y; He.stand = false; He.vy = 0;
    ok(E.step(He, 0).some((e) => e.e === 'heart') && He.hp === 3 && He.ht[0] === 1, 'a heart gives a heart back');
    const Hf = E.newState(3); Hf.x = hp.x; Hf.y = hp.y; Hf.stand = false;
    ok(E.step(Hf, 0).some((e) => e.e === 'heartbonus') && Hf.hp === 3 && Hf.score === 25, 'with all hearts a heart is worth points instead');
    // the big critter takes three pops
    const bigI = E.level(4).critters.findIndex((q) => q.big);
    const B = above(E, 4, bigI); const p1 = E.step(B, 0).find((e) => e.e === 'pop');
    ok(bigI >= 0 && !!p1 && p1.gone === false && B.al[bigI] === 2 && B.left === E.totalCritters(4), 'a big critter does not go on the first pop');
    ok(E.stars({ lost: 0 }) === 3 && E.stars({ lost: 1 }) === 2 && E.stars({ lost: 2 }) === 1 && E.stars({ lost: 5 }) === 1, 'no heart lost is three stars, one is two, more is one');
  }

  function testLevels() {
    head('Critter Hop: the waves');
    for (let n = 1; n <= E.WAVES; n++) {
      const L = E.level(n);
      ok(L.critters.length >= 5 && L.start[1] === E.GROUND && L.pads.length >= 2, 'wave ' + n + ' has critters, a start on the ground and pads (' + L.critters.length + ' critters)');
      let sane = true;
      for (const q of L.critters) if (!(q.a >= 10 && q.b <= E.W - 5 && q.b > q.a && q.v > 0 && E.supported(L, q.a + 1, q.y) && E.supported(L, q.b - 1, q.y))) sane = false;
      ok(sane, 'wave ' + n + ': every critter walks on ground or a ledge, inside the screen');
    }
    ok(E.level(1).critters.length < E.level(5).critters.length && E.level(4).critters.some((q) => q.big) && !E.level(3).critters.some((q) => q.big) && E.level(3).pits.length > 0 && E.level(1).pits.length === 0, 'later waves are fuller; the water comes in wave 3 and the big critter in wave 4');
    ok(eq(E.level(2), loadEngine('critterhop', 'CritterHopEngineFactory').level(2)), 'a wave is the same every time it is built');
    const a = E.newState(1), b = E.newState(1); for (let i = 0; i < 400; i++) { E.step(a, i % 90 < 40 ? 1 : -1); E.step(b, i % 90 < 40 ? 1 : -1); }
    ok(eq(a, b), 'the same steering plays the same wave twice');
  }

  function testBot() {
    head('Critter Hop: a bot clears all five waves');
    const t0 = Date.now(); const res = [];
    for (let n = 1; n <= E.WAVES; n++) { const S = clear(E, n, 60 * 150); res.push(S); }
    ok(res.every((S) => S.won && !S.dead && S.left === 0 && S.hp >= 1), 'it wins waves 1 to 5 by the real rules (' + res.map((S) => 'lost ' + S.lost + ' in ' + (S.tick / 60).toFixed(0) + ' s').join(', ') + ')');
    ok(res.every((S) => S.score > 0 && S.pops >= E.totalCritters(S.level)), 'and every critter was really popped (' + res.map((S) => S.pops).join(', ') + ')');
    ok(Date.now() - t0 < 60000, 'and in time (' + (Date.now() - t0) + ' ms)');
  }

  function testMutations() {
    head('Critter Hop: the checks above fail on a broken engine');
    const nohurt = broken('if (P.inv <= 0) {', 'if (false) {');
    const H = nohurt.newState(1), c = nohurt.level(1).critters[0]; H.inv = 0; H.tick = 100; H.x = nohurt.critX(c, 101); H.y = nohurt.GROUND;
    ok(!nohurt.step(H, 0).some((e) => e.e === 'hurt'), 'without the side hit a critter would be harmless (so the hurt check can fail)');
    const nowater = broken('if (!P.stand && P.y > DEEP) { hurt(S, P, ev); return; }', '');
    const P = nowater.newState(3), pit = nowater.level(3).pits[0]; P.x = (pit.x0 + pit.x1) / 2; P.y = nowater.DEEP + 1; P.stand = false; P.vy = 50;
    ok(!nowater.step(P, 0).some((e) => e.e === 'hurt'), 'without the water rule a pit would not matter');
    const nopop = broken('S.al[best.i]--;', '');
    const w1 = clear(nopop, 1, 60 * 90), r1 = clear(E, 1, 60 * 90);
    ok(r1.won && !w1.won, 'if landing never popped a critter the bot could not clear wave 1 (so the clear check can fail)');
    const nochain = broken('P.chain++;', '');
    const C = above(nochain, 1, 0); C.chain = 2; ok(nochain.step(C, 0).find((e) => e.e === 'pop').pts !== 30 && E.mult({ chain: 3 }) === 3, 'without counting the chain a third pop would not be worth thirty');
    const lax = broken('o.v !== 1 ||', 'false ||');
    const sv = JSON.parse(JSON.stringify(E.snapshot(above(E, 1, 0)))); sv.v = 2;
    ok(E.restore(sv) === null && lax.restore(sv) !== null, 'a save of another version is refused, and a lax restore would take it');
  }

  function testSave() {
    head('Critter Hop: saved waves');
    const S = E.newState(3); for (let i = 0; i < 40; i++) E.step(S, 1);
    const o = JSON.parse(JSON.stringify(E.snapshot(S)));
    const R = E.restore(o);
    ok(!!R && R !== o && R.left === S.left && R.hp === S.hp && R.score === S.score && R.tick === S.tick && eq(R.al, S.al), 'a saved wave comes back as a copy with the same critters, hearts and score');
    ok(R.stand && R.vx === 0 && R.vy === 0 && R.inv > 0 && E.supported(E.level(3), R.x, R.y), 'and the hero stands on a safe spot, protected for a moment');
    const air = E.clone(S); air.stand = false; air.vy = -200; air.chain = 4; const snap = E.snapshot(air);
    ok(snap.stand && snap.vy === 0 && snap.chain === 0 && E.restore(JSON.parse(JSON.stringify(snap))) !== null, 'a hero in the air is saved standing on the spot it left');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(broke((x) => { x.v = 2; }) && broke((x) => { x.level = 6; }) && broke((x) => { x.level = '2'; }) && broke((x) => { x.level = 0; }), 'a wrong version or wave is refused');
    ok(broke((x) => { x.al = [1]; }) && broke((x) => { x.al[0] = 9; }) && broke((x) => { x.al[0] = 'a'; }) && broke((x) => { x.al = x.al.map(() => 0); }) && broke((x) => { x.ht = [2]; }), 'damaged critter or heart lists are refused, and a wave with nothing left is not a save');
    ok(broke((x) => { x.hp = 0; }) && broke((x) => { x.hp = 9; }) && broke((x) => { x.lost = -1; }) && broke((x) => { x.tick = 1e9; }) && broke((x) => { x.score = NaN; }), 'damaged counters are refused');
    ok(broke((x) => { x.sx = 9999; }) && broke((x) => { x.sy = 12; }) && broke((x) => { x.sx = NaN; }), 'a spot nobody can stand on is refused');
    ok(E.restore(null) === null && E.restore('x') === null && E.restore({}) === null && E.restore([]) === null && E.restore(undefined) === null, 'junk is refused');
    ok(eq(E.cleanProgress(null), { done: 0 }) && eq(E.cleanProgress({ done: 2 }), { done: 2 }) && eq(E.cleanProgress({ done: 99 }), { done: 0 }) && eq(E.cleanProgress({ done: 1.5 }), { done: 0 }) && eq(E.cleanProgress('x'), { done: 0 }), 'progress is cleaned');
    ok(eq(E.openLevels({ done: 0 }), [1]) && E.openLevels({ done: 1 }).length === 2 && E.openLevels({ done: 3 }).length === 4 && E.openLevels({ done: 5 }).length === 5, 'waves open one after another');
    ok(E.recordWin({ done: 1 }, 2).done === 2 && E.recordWin({ done: 3 }, 1).done === 3 && E.nextLevel(1) === 2 && E.nextLevel(5) === 5, 'a win is recorded once and never lowers progress');
  }

  function testPage() {
    head('Critter Hop: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'critterhop');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/critterhop/index.html' && gm.icon === 'games/critterhop/icon.svg', 'Critter Hop is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'critterhop').length === 1 && new Set(games.map((g) => g.name.en)).size === games.length, 'it is listed once and its English name is new');
    ok(LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names the game exactly as games.json does, in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'critterhop');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/critterhop/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()) && !/href=|url\(/.test(icon), 'the icon starts on the soft tint of games.json and loads nothing');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html) && /C\.keyIs/.test(html), 'touch first, keys second');
    const keys = [...new Set((html.match(/\n {8}(ct[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 12 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['ctLevelN'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['chp-win', 'chp-chain', 'chp-clean', 'chp-duo', 'chp-guard'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /chp: 'critterhop'/.test(core), 'the five awards are in the core, the texts and unlocked by the page, and map to the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Critter Hop |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const root = path.join(ROOT, 'fastlane/metadata/android');
    const code = (d) => ({ 'de-DE': 'de', 'el-GR': 'el', 'en-US': 'en', 'es-ES': 'es', 'fr-FR': 'fr', 'hi-IN': 'hi', 'it-IT': 'it', 'pl-PL': 'pl', 'pt-BR': 'pt', 'ru-RU': 'ru', 'zh-CN': 'zh' }[d] || d);
    const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(root, d, 'full_description.txt'), 'utf8'); return [...t].length <= 4000 && t.split('\n').some((l) => l.startsWith('* ' + gm.name[code(d)])); }), 'every store text lists the game under its own name and stays within 4000 characters');
  }

  // The page is played for real: headless Chrome, the bot above steering with real key events, then the result
  // screen and the saved progress are read back.
  async function testCritterHopPlay() {
    head('Critter Hop: wave 1 can be finished in the real page');
    const http = require('http');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available to play Critter Hop');
    if (!chrome) return;
    const seedOf = () => `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.critterhop.tutSeen', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/critterhop/index.html');
</script>`;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-play-root-'));
    for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seedOf()); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-play-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let ws = null, out = null, err = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) throw new Error('Chrome did not open its debugging port');
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {}, errors = []; let id = 0;
      ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (pending[d.id]) { pending[d.id](d); return; }
        if (d.method === 'Runtime.exceptionThrown') errors.push('exception: ' + ((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description) || d.params.exceptionDetails.text));
        else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console.error: ' + d.params.args.map((a) => a.value || a.description).join(' '));
        else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && d.params.entry.source !== 'network') errors.push('log: ' + d.params.entry.text);
      };
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
      await send('Runtime.enable', {}); await send('Log.enable', {});
      await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html' });
      for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/critterhop/') === 0 && document.readyState === 'complete' && !!document.querySelector('.ct-canvas')")); i++) await sleep(100);
      await sleep(400);
      const READ = `(function () {
        var v = [].map.call(document.querySelectorAll('.ct-pill__value'), function (e) { return e.textContent; });
        var m = document.querySelector('.ch-modal'), lit = 0, r = m && m.getBoundingClientRect();
        if (m) m.querySelectorAll('svg').forEach(function (s) { if (s.getAttribute('fill') === 'currentColor') lit++; });
        var cv = document.querySelector('.ct-canvas'), st = window.__critterhopState && window.__critterhopState();
        return { pills: v, shown: !!(m && r.width > 0 && r.height > 0), stars: lit, text: m ? m.textContent.replace(/\\s+/g, ' ').slice(0, 90) : '',
          canvas: !!cv && cv.getBoundingClientRect().width > 100, won: !!(st && st.won), dead: !!(st && st.dead), left: st && st.left, lost: st && st.lost,
          prog: JSON.parse(localStorage.getItem('chogan.critterhop.progress') || 'null'), stars2: JSON.parse(localStorage.getItem('chogan.critterhop.stars') || 'null') };
      })()`;
      const start = await ev(READ);
      // the bot runs inside the page: it reads the state the page exposes for tests, plans on clones with the
      // page's own engine, and holds real key events for as many steps as the plan says
      // The bot plans on the page's own state and the page then advances exactly the planned number of ticks through
      // its own step code: nothing depends on how fast the runner delivers frames.
      await ev(`(function () {
        var En = CritterHopEngineFactory(), plan = (${makeBot.toString()})(En), guard = 0;
        var S = window.__critterhopState();
        while (S && !S.won && !S.dead && guard++ < 20000) {
          var c = plan(S);
          S = window.__critterhopTicks(c[0], Math.max(1, c[1]));
        }
        return guard;
      })()`);
      let end = null;
      for (let i = 0; i < 600; i++) { end = await ev(READ); if (end.shown) break; await sleep(100); }
      out = { start, end, errors: errors.slice() };
    } catch (e) { err = String((e && e.message) || e); }
    finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      srv.close();
      fs.rmSync(prof, { recursive: true, force: true });
      fs.rmSync(root, { recursive: true, force: true });
    }
    ok(!err && !!out, 'wave 1 was played in the page' + (err ? ': ' + err : ''));
    if (!out) return;
    ok(out.start && out.start.canvas && out.start.pills.length === 4 && /^1\//.test(out.start.pills[0]), 'the page opened on wave 1 with its canvas and four counters (' + JSON.stringify(out.start && out.start.pills) + ')');
    ok(out.errors.length === 0, 'playing raised no page error (' + out.errors.join(' | ') + ')');
    ok(out.end && out.end.shown && out.end.won && out.end.stars >= 1, 'the result screen opened with stars after the last critter popped (' + JSON.stringify(out.end && { won: out.end.won, stars: out.end.stars, text: out.end.text, left: out.end.left, lost: out.end.lost }) + ')');
    ok(out.end && out.end.prog && out.end.prog.done === 1 && out.end.stars2 && out.end.stars2['1'] === out.end.stars, 'saved progress holds wave 1 and the stars the screen showed (' + JSON.stringify(out.end && { prog: out.end.prog, st: out.end.stars2, lit: out.end.stars }) + ')');
  }

  return { testRules, testLevels, testBot, testMutations, testSave, testPage, testCritterHopPlay };
};
