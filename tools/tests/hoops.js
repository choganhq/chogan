'use strict';
// #1850: Hoop Shot, a flick-and-aim basketball game with 20 levels. The engine is cut out of the page. A grid-search bot
// written here (not part of the game) wins every level by the real physics, so no level can be unwinnable; a ball that is
// never thrown does nothing; and each rule is run again against a deliberately broken copy of the engine so it is
// proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/hoops/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('hoops', 'HoopsEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=HoopsEngineFactory();', sb);
    return sb.E;
  }

  // the throw the bot picks: a scoring cell of the angle x power grid with the most scoring neighbours, so it is not a knife edge
  function best(En, S) {
    const A = [], P = [];
    for (let a = 10; a <= 86; a += 2) A.push(a);
    for (let p = 0.25; p <= 1.0001; p += 0.02) P.push(p);
    const hit = A.map((a) => P.map((p) => En.fly(S, a, p).scored));
    let pick = null;
    A.forEach((a, i) => P.forEach((p, j) => {
      if (!hit[i][j]) return;
      let nb = 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (hit[i + di] && hit[i + di][j + dj]) nb++;
      if (!pick || nb > pick.nb) pick = { a, p, nb };
    }));
    return pick;
  }
  function play(En, n) {
    const S = En.newLevel(n); let guard = 0;
    while (!S.won && !S.dead && guard++ < 20) {
      const b = best(En, S);
      if (!b) return { S, none: true };
      En.step(S, En.velocity(b.a, b.p));
      let g = 0; while (S.phase === 1 && g++ < 20000) En.step(S, null);
    }
    return { S };
  }

  function testRules() {
    head('Hoop Shot: the rules');
    ok(E.W === 480 && E.H === 300 && E.LEVELS === 20 && E.DT === 1 / 120, 'a 480x300 field, 20 levels and a fixed 1/120 s step');
    let fine = true;
    for (let n = 1; n <= E.LEVELS; n++) { const L = E.level(n); fine = fine && L.need >= 2 && L.shots === L.need + 3 && L.hy > 60 && L.hy < E.FLOOR - 40 && L.bx < E.W && L.sx < L.fx; }
    ok(fine, 'every level has a hoop in the field, a thrower left of it, and three spare shots over the baskets it needs');
    ok(eq(E.level(9), E.level(9)) && !eq(E.level(9), E.level(10)), 'a level is fixed by its number');
    const walls = (n) => E.level(n).walls.length;
    ok(walls(1) === 0 && walls(4) === 0 && walls(5) > 0 && Array.from({ length: 20 }, (_, i) => E.level(i + 1).walls.some((w) => w.ay > 0)).some(Boolean) && Array.from({ length: 20 }, (_, i) => E.level(i + 1).bobAy > 0).some(Boolean) && E.level(12).bobAy === 0 && E.level(13).bobAy > 0, 'the first levels are open court, walls come at level 5, sliding walls and a bobbing hoop later');
    // a ball at rest does nothing; a throw spends a shot
    const S = E.newLevel(1);
    for (let i = 0; i < 500; i++) E.step(S, null);
    ok(S.tick === 0 && S.shots === 5 && S.phase === 0 && S.time === 0, 'a ball that is not thrown never moves and time does not run');
    ok(E.step(S, { vx: 1, vy: -1 }).length === 0 && S.phase === 0 && S.used === 0, 'a limp throw below the minimum power is ignored');
    const ev = E.step(S, E.velocity(50, 0.8));
    ok(ev.some((e) => e.e === 'throw') && S.phase === 1 && S.shots === 4 && S.used === 1, 'a throw puts the ball in flight and uses a shot');
    const v0 = E.velocity(50, 1), v1 = E.velocity(50, 5), w = E.velocity(1, 1);
    ok(Math.hypot(v0.vx, v0.vy) <= E.VMAX + 1e-6 && Math.abs(Math.hypot(v1.vx, v1.vy) - Math.hypot(v0.vx, v0.vy)) < 1e-6 && Math.atan2(-w.vy, w.vx) * 180 / Math.PI >= E.ANG_MIN - 1e-6, 'power and angle are clamped');
    const T2 = E.newLevel(1); E.step(T2, { vx: 9999, vy: -9999 });
    ok(Math.hypot(T2.vx, T2.vy) <= E.VMAX + 1e-6, 'a throw faster than the limit is capped');
    // gravity pulls the ball down: a ball thrown flat falls below its start
    const G = E.newLevel(1); E.step(G, { vx: 300, vy: 0 }); for (let i = 0; i < 30; i++) E.step(G, null);
    ok(G.y > E.level(1).sy + 10 && G.vy > 0, 'gravity bends a flat throw downward');
    // the ball ends on the floor, out, or on a basket, and a miss returns it to the podium
    let end = null; for (let i = 0; i < 5000 && !end; i++) end = E.step(G, null).find((e) => e.e === 'end');
    ok(end && end.why === 'floor' && G.phase === 0 && G.x === E.level(1).sx && G.y === E.level(1).sy, 'a ball that lands is over and comes back to the podium');
    // deterministic: the same throw gives the same flight
    ok(eq(E.fly(E.newLevel(3), 47, 0.7).S, E.fly(E.newLevel(3), 47, 0.7).S), 'the same throw plays out the same way every time');
    // stars and score
    const R = (used, made, won) => ({ used, made, swish: 0, won });
    ok(E.stars(R(2, 2, true)) === 3 && E.stars(R(3, 2, true)) === 3 && E.stars(R(4, 2, true)) === 2 && E.stars(R(5, 2, true)) === 1, 'no or one miss is three stars, two is two, three is one');
    ok(E.score({ made: 2, swish: 1, won: true }) > E.score({ made: 2, swish: 0, won: true }) && E.score({ made: 2, swish: 0, won: true }) > E.score({ made: 1, swish: 0, won: false }), 'a clean basket and a win score more');
    ok(eq(E.openLevels({ done: 3 }), [1, 2, 3, 4]) && E.openLevels({ done: 20 }).length === 20 && E.nextLevel(5) === 6 && E.nextLevel(20) === 20, 'finished levels and the next one are open; the last level has no next');
    ok(E.recordWin({ done: 3 }, 2).done === 3 && E.recordWin({ done: 3 }, 4).done === 4, 'a win moves progress on and never back');
    ok(E.cleanProgress(null).done === 0 && E.cleanProgress({ done: 99 }).done === 0 && E.cleanProgress({ done: 'x' }).done === 0 && E.cleanProgress({ done: 7 }).done === 7, 'junk progress becomes none');
    ok(E.previewSecs(1) > E.previewSecs(10) && E.previewSecs(10) > E.previewSecs(20), 'the dotted preview shortens as levels go on');
  }

  function bots(from, to) {
    const t0 = Date.now(); let tried = 0;
    for (let n = from; n <= to; n++) {
      const r = play(E, n); tried++;
      ok(!r.none && r.S.won && r.S.made >= E.level(n).need, 'level ' + n + ' is won by the rules with ' + r.S.made + ' baskets in ' + r.S.used + ' shots');
    }
    ok(tried === to - from + 1, 'every level of the range was tried');
    return Date.now() - t0;
  }
  function testBotEarly() { head('Hoop Shot: a bot wins levels 1 to 10'); const ms = bots(1, 10); ok(ms < 20000, 'and in time (' + ms + ' ms)'); }
  function testBotLate() { head('Hoop Shot: a bot wins levels 11 to 20'); const ms = bots(11, 20); ok(ms < 20000, 'and in time (' + ms + ' ms)'); }

  function testWalls() {
    head('Hoop Shot: the rim, the board and the walls bounce the ball');
    // a flat hard throw on level 5 meets the wall at x 236
    const flat = E.fly(E.newLevel(5), 8, 1);
    ok(flat.touched === true && !flat.scored, 'a flat throw hits the wall on level 5 and does not score');
    const noWall = broken('for (i = 0; i < L.walls.length; i++) { var q = wallRect(L.walls[i], S.time); hitBox(S, q.x0, q.y0, q.x1, q.y1, E_WALL, ev); }', '');
    ok(noWall.fly(noWall.newLevel(5), 8, 1).touched === false, 'without wall collisions the same throw flies through (so the wall check can fail)');
    // a sliding wall is somewhere else later in time
    const L9 = E.level(9).walls[0], a = E.wallRect(L9, 0), b = E.wallRect(L9, L9.per / 4);
    ok(a.y0 !== b.y0 && a.x0 === b.x0, 'a sliding wall moves up and down and not sideways');
    const L13 = E.level(13);
    ok(E.hoopDy(L13, 0) === 0 && Math.abs(E.hoopDy(L13, L13.bobPer / 4) - L13.bobAy) < 1e-6 && E.hoopDy(E.level(1), 3) === 0, 'a bobbing hoop moves, a fixed one stays');
    // a basket only counts coming down through the hoop
    const L = E.level(1), S = E.newLevel(1);
    S.phase = 1; S.x = (L.fx + L.bx) / 2; S.y = L.hy + 6; S.vx = 0; S.vy = -200; S.age = 1;
    let evs = []; for (let i = 0; i < 200 && S.phase === 1 && S.vy < 0; i++) evs = evs.concat(E.step(S, null));
    ok(!evs.some((e) => e.e === 'basket') && !S.scored, 'a ball rising up through the hoop from below scores nothing');
    const up = broken('!S.scored && S.vy > 0 && py < hy', '!S.scored && py > hy');
    const U = up.newLevel(1); U.phase = 1; U.x = (L.fx + L.bx) / 2; U.y = L.hy + 6; U.vx = 0; U.vy = -200; U.age = 1;
    let uev = []; for (let i = 0; i < 200 && U.phase === 1 && U.vy < 0 && !U.scored; i++) uev = uev.concat(up.step(U, null));
    ok(uev.some((e) => e.e === 'basket'), 'a copy that counts upward passes would score it (so the check can fail)');
    // a clean basket vs one that touched something
    let cl = null;
    for (let a2 = 20; a2 <= 80 && !cl; a2 += 2) for (let p = 0.3; p <= 1 && !cl; p += 0.02) { const r = E.fly(E.newLevel(1), a2, p); if (r.scored && !r.touched) cl = r; }
    ok(!!cl, 'a throw on level 1 that touches nothing and scores is found, and counts as clean');
    // the first level has no walls to touch, so touching comes from the rim or board: find a rim shot
    let rim = null;
    for (let a2 = 20; a2 <= 80 && !rim; a2 += 1) for (let p = 0.3; p <= 1 && !rim; p += 0.01) { const r = E.fly(E.newLevel(1), a2, p); if (r.scored && r.touched) rim = r; }
    ok(!!rim, 'a basket that touched the rim or board is found and is not clean');
  }

  function testMutations() {
    head('Hoop Shot: the checks above fail on a broken engine');
    const nothing = broken('S.made++;', 'S.made += 0;');
    ok(play(nothing, 1).S.won !== true, 'if baskets counted for nothing no level is won (so the bot check can fail)');
    const grav = broken('S.vy += GRAV * DT;', 'S.vy += 0;');
    const gf = grav.newLevel(1); grav.step(gf, { vx: 300, vy: 0 }); for (let i = 0; i < 30; i++) grav.step(gf, null);
    ok(gf.vy === 0, 'without gravity a flat throw keeps flying level (so the gravity check can fail)');
    const free = broken('if (S.shots <= 0) {', 'if (false) {');
    const fr = free.newLevel(1); fr.shots = 1;
    free.step(fr, free.velocity(10, 0.3)); for (let i = 0; i < 3000 && fr.phase === 1; i++) free.step(fr, null);
    ok(fr.dead === null, 'a copy that ignores running out of shots keeps the level going (so the lose rule can fail)');
    const real = E.newLevel(1); real.shots = 1;
    E.step(real, E.velocity(10, 0.3)); for (let i = 0; i < 3000 && real.phase === 1; i++) E.step(real, null);
    ok(real.dead === 'out' && !real.won, 'while the real engine ends the level when the shots run out');
    const lax = broken('o.phase !== 0', 'false');
    const mid = JSON.parse(JSON.stringify(E.newLevel(2))); mid.phase = 1;
    ok(E.restore(mid) === null && lax.restore(JSON.parse(JSON.stringify(mid))) !== null, 'a save taken mid-flight is refused, and a lax restore would take it');
  }

  function testSave() {
    head('Hoop Shot: saved levels');
    const S = E.newLevel(4);
    const b = best(E, S); E.step(S, E.velocity(b.a, b.p)); while (S.phase === 1) E.step(S, null);
    E.step(S, E.velocity(30, 0.4)); while (S.phase === 1) E.step(S, null);
    const o = JSON.parse(JSON.stringify(E.snapshot(S)));
    const R = E.restore(o);
    ok(!!R && eq(R, S) && R !== o && !S.dead && !S.won, 'a saved level comes back exactly as it was, as a copy');
    const nb = best(E, R), nb2 = best(E, S);
    E.step(R, E.velocity(nb.a, nb.p)); E.step(S, E.velocity(nb2.a, nb2.p)); while (R.phase === 1) E.step(R, null); while (S.phase === 1) E.step(S, null);
    ok(eq(R, S), 'and plays on the same way');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(broke((x) => { x.v = 2; }) && broke((x) => { x.level = 21; }) && broke((x) => { x.level = '4'; }) && broke((x) => { x.level = 0; }), 'a wrong version or level is refused');
    ok(broke((x) => { x.shots = 99; }) && broke((x) => { x.used = -1; }) && broke((x) => { x.made = 9; }) && broke((x) => { x.swish = x.made + 1; }) && broke((x) => { x.used = x.used + 1; }), 'impossible shot or basket counts are refused');
    ok(broke((x) => { x.x = 99; }) && broke((x) => { x.vy = 3; }) && broke((x) => { x.tick = NaN; }), 'a ball off its podium or at speed is refused');
    ok(broke((x) => { x.won = true; }) && broke((x) => { x.dead = 'out'; }), 'a finished level is not a save');
    ok(E.restore(null) === null && E.restore('x') === null && E.restore({}) === null && E.restore([]) === null && E.restore(undefined) === null, 'junk is refused');
  }

  function testPage() {
    head('Hoop Shot: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'hoops');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/hoops/index.html', 'Hoop Shot is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'hoops').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'hoops');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/hoops/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html) && /ArrowUp/.test(html) && /C\.keyIs/.test(html), 'a drag on the court first, keys second');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--hp-key:/.test(fixed[1]), 'dark colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(hp[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 24, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 12 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['hpLevelN'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['hp-win', 'hp-swish', 'hp-stars'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /hp: 'hoops'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Hoop Shot |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const store = LOCALE_CODES.length === 14 && fs.readdirSync(path.join(ROOT, 'fastlane/metadata/android')).filter((d) => fs.existsSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt')));
    ok(store.length === 14 && store.every((d) => { const t = fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt'), 'utf8'); const l = d.slice(0, 2); return t.length <= 4000 && t.indexOf('\n* ' + gm.name[l === 'zh' ? 'zh' : l] + ' ') > 0; }), 'the store text lists it in all 14 languages and fits 4000 characters');
  }

  return { testRules, testBotEarly, testBotLate, testWalls, testMutations, testSave, testPage };
};
