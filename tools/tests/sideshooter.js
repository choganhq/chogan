'use strict';
// #1836: Nova Run, a side-scrolling shooter. The engine is cut out of the page. A look-ahead bot written here
// (not part of the game) clears every level by the real rules; a ship that never moves has to lose on level
// one; and each check is run again against a deliberately broken copy of the engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/sideshooter/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('sideshooter', 'NovaRunEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=NovaRunEngineFactory();', sb);
    return sb.E;
  }

  const DIRS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function danger(En, S, x, y) {
    let d = 0;
    for (const b of S.eb) { const dx = b.x - x, dy = b.y - y, r2 = dx * dx + dy * dy; if (r2 < 784) d += 1000 * (1 - Math.sqrt(r2) / 28); }
    for (const e of S.es) { const r = En.KIND[e.k].r + 14, dx = e.x - x, dy = e.y - y, r2 = dx * dx + dy * dy; if (r2 < r * r * 2.2) d += 600 * (1 - Math.sqrt(r2) / (r * 1.5)); }
    if (S.boss) { const dx = S.boss.x - x, dy = S.boss.y - y, r = S.boss.r + 16; if (dx * dx + dy * dy < r * r) d += 2000; }
    return d;
  }
  // chooses one of nine directions by running a copy of the game eight decisions ahead; fires the special when it helps
  function think(En, S) {
    const P = S.p, W = En.W;
    let ty = P.y, td = 1e9;
    for (const c of S.pk) if (c.x > P.x && c.x < P.x + 180) { const dd = Math.abs(c.x - P.x) * 0.5; if (dd < td) { td = dd; ty = c.y; } }
    for (const e of S.es) if (e.x > P.x && e.x < W) { const dd = e.x - P.x; if (dd < td) { td = dd; ty = e.y; } }
    if (S.boss && td > 1e8) ty = S.boss.y; else if (S.boss && S.phase === 'boss' && td > 200) ty = S.boss.y;
    let best = null;
    for (const [dx, dy] of DIRS) {
      const C = En.clone(S); let cost = 0; const l0 = C.lives;
      for (let i = 0; i < 8; i++) { En.step(C, { dx, dy, sp: false }); if (C.lives < l0) { cost += 100000; break; } cost += danger(En, C, C.p.x, C.p.y) * 0.05; }
      cost += Math.abs(C.p.y - ty) * 0.8 + Math.abs(C.p.x - 70) * 0.25;
      if (!best || cost < best.cost) best = { cost, dx, dy };
    }
    let sp = false;
    if (S.sp.k) {
      const near = S.es.filter((e) => e.x < W - 10 && e.x > P.x).length;
      if ('s' === S.sp.k) sp = S.barrier <= 0 && (S.eb.some((b) => Math.hypot(b.x - P.x, b.y - P.y) < 60) || S.es.some((e) => Math.hypot(e.x - P.x, e.y - P.y) < 50));
      else if ('b' === S.sp.k) sp = S.beam <= 0 && (near >= 2 || (S.boss && S.phase === 'boss' && Math.abs(S.boss.y - P.y) < S.boss.r));
      else sp = near >= 2 || !!(S.boss && S.phase === 'boss');
    }
    return { dx: best.dx, dy: best.dy, sp };
  }
  // plays one level from its start until it is cleared (the level counter moves on), or the run ends, or secs run out
  function playLevel(En, level, seed, secs) {
    const S = En.newRun(seed, { level }); let n = 0, inp = null;
    while (!S.over && n < 60 * secs && S.level === level) { if (n % 12 === 0) inp = think(En, S); En.step(S, inp); n++; }
    return { S, cleared: S.level > level || S.won, secs: n / 60 };
  }
  function idle(En, secs) {
    const S = En.newRun(3); let n = 0;
    while (!S.over && n < 60 * secs) { En.step(S, { dx: 0, dy: 0, sp: false }); n++; }
    return S;
  }

  function testRules() {
    head('Nova Run: lives, waves, specials, bosses');
    ok(E.W === 480 && E.H === 320 && E.LEVELS === 5 && E.WAVES === 4 && E.LIVES === 3 && E.MAXL === 5, 'a 480x320 field, five levels of four waves and a boss, three lives, five at most');
    const S = E.newRun(1);
    ok(S.lives === 3 && S.score === 0 && S.level === 1 && !S.over && !S.won && S.sp.k === null && S.p.x < E.W / 2, 'a new run starts on level one with three lives, no special and the ship on the left');
    ok(eq(E.newRun(5), E.newRun(5)) && !eq(E.newRun(5), E.newRun(6)), 'a run is fixed by its seed');
    // determinism: the same inputs give the same game
    const a = E.newRun(9), b = E.newRun(9);
    for (let i = 0; i < 600; i++) { const inp = { dx: i % 90 < 45 ? 1 : -1, dy: i % 60 < 30 ? 1 : -1, sp: false }; E.step(a, inp); E.step(b, inp); }
    ok(eq(a, b), 'the same inputs always play out the same way');
    // the ship stays on the field and fires by itself
    const c = E.newRun(2);
    for (let i = 0; i < 400; i++) E.step(c, { dx: -1, dy: -1, sp: false });
    ok(c.p.x >= 0 && c.p.y >= 0 && c.p.x <= E.PXMAX && c.shots > 0, 'the ship cannot leave the field and fires without a button');
    const d = E.newRun(2);
    for (let i = 0; i < 400; i++) E.step(d, { dx: 1, dy: 1, sp: false });
    ok(d.p.x <= E.PXMAX && d.p.y <= E.H, 'nor at the other corner');
    // a hit costs one life, the ship comes back protected
    const h = E.newRun(3); let hitAt = -1;
    for (let i = 0; i < 60 * 90 && hitAt < 0; i++) { const l = h.lives; E.step(h, { dx: 0, dy: 0, sp: false }); if (h.lives < l) hitAt = i; }
    ok(hitAt > 0 && h.lives === 2 && h.hurt === 1 && h.p.dead > 0, 'a hit costs exactly one life and the ship is out for a moment');
    for (let i = 0; i < 60 * 4; i++) E.step(h, { dx: 0, dy: 0, sp: false });
    ok(h.p.dead === 0 && h.lives >= 1, 'then it returns');
    // staying still loses within a minute or two, and the end is stable
    const dead = idle(E, 150);
    ok(dead.over && !dead.won && dead.lives === 0 && dead.level === 1, 'a ship that never moves loses all lives on level one (' + dead.score + ' points)');
    const before = JSON.stringify(dead); E.step(dead, { dx: 1, dy: 0, sp: true });
    ok(JSON.stringify(dead) === before, 'a finished run accepts nothing more');
    // specials: the press fires, holding does not, empty does nothing
    const sp = E.newRun(4); sp.sp = { k: 'h', n: 2 };
    const ev1 = E.step(sp, { dx: 0, dy: 0, sp: true });
    ok(sp.sp.n === 1 && ev1.some((e) => e.e === 'special'), 'pressing the special uses one charge');
    E.step(sp, { dx: 0, dy: 0, sp: true });
    ok(sp.sp.n === 1, 'holding it does not keep spending');
    E.step(sp, { dx: 0, dy: 0, sp: false }); E.step(sp, { dx: 0, dy: 0, sp: true });
    ok(sp.sp.n === 0, 'releasing and pressing again does');
    const em = E.newRun(4); em.sp = { k: null, n: 0 };
    const ev2 = E.step(em, { dx: 0, dy: 0, sp: true });
    ok(ev2.some((e) => e.e === 'nospecial'), 'with nothing held the press says so');
    ok(Object.keys(E.SPECIAL).sort().join('') === 'bhs' && E.SPECIAL.h.give > 0 && E.SPECIAL.b.cap >= E.SPECIAL.b.give && E.SPECIAL.s.cap >= E.SPECIAL.s.give, 'three specials: homing, beam and barrier, each with a charge cap');
    // bosses grow with the level, ends in a win
    let grow = true;
    for (let l = 2; l <= E.LEVELS; l++) grow = grow && E.bossHp(l) > E.bossHp(l - 1) && E.bossR(l) > E.bossR(l - 1) && E.shotV(l) > E.shotV(l - 1) && E.diff(l, 1) > E.diff(l - 1, 1);
    ok(grow, 'each boss is tougher, bigger and faster-shooting than the last');
    ok(E.diff(1, 1) === 0 && E.diff(E.LEVELS, E.WAVES) === 1, 'difficulty runs from 0 on the first wave to 1 on the last');
  }

  function testBotEarly() {
    head('Nova Run: a bot clears levels 1 to 3');
    const t0 = Date.now();
    for (let l = 1; l <= 3; l++) {
      const r = playLevel(E, l, 7, 300);
      ok(r.cleared && r.S.lives >= 1 && !r.S.over, 'level ' + l + ' is cleared by the rules in ' + r.secs.toFixed(0) + ' s of play with ' + r.S.lives + ' lives left');
    }
    ok(Date.now() - t0 < 1500, 'and quickly (' + (Date.now() - t0) + ' ms)');
  }

  function testBotLate() {
    head('Nova Run: a bot clears levels 4 and 5 and wins the game');
    const t0 = Date.now();
    const r4 = playLevel(E, 4, 7, 300);
    ok(r4.cleared && !r4.S.over, 'level 4 is cleared in ' + r4.secs.toFixed(0) + ' s');
    const r5 = playLevel(E, 5, 7, 400);
    ok(r5.cleared && r5.S.won && r5.S.over && r5.S.lives >= 1 && r5.S.score > 0, 'level 5 ends in a win with ' + r5.S.lives + ' lives and ' + r5.S.score + ' points');
    ok(E.accuracy(r5.S) > 0 && E.accuracy(r5.S) <= 100 && E.score(r5.S) === r5.S.score, 'accuracy is a percentage and the score is the run score');
    ok(r5.S.score > playLevel(E, 1, 7, 300).S.score, 'a later level is worth more points');
    ok(Date.now() - t0 < 2500, 'and quickly (' + (Date.now() - t0) + ' ms)');
  }

  function testMutations() {
    head('Nova Run: the checks above fail on a broken engine');
    // hits cost nothing: the ship that never moves must then survive, which the idle check forbids
    const free = broken('S.lives--; S.hurt++;', 'S.hurt++;');
    const s1 = idle(free, 150);
    ok(!(s1.over && s1.lives === 0), 'with free hits the idle ship no longer loses (so the idle check can fail)');
    // shots do no damage: the bot can no longer clear level one
    const harmless = broken('e.hp -= dmg;', 'e.hp -= 0;');
    const r1 = playLevel(harmless, 1, 7, 100);
    ok(!r1.cleared, 'with harmless shots level one is not cleared (so the clear check can fail)');
    // no invulnerability after a respawn is not what the idle test sees, but a missing life cap is: extra lives past the maximum
    const noCap = broken('if (S.lives < MAXL) S.lives++;', 'S.lives++; if (false) ;');
    const T2 = noCap.newRun(1); T2.lives = noCap.MAXL; T2.pk = [{ x: T2.p.x, y: T2.p.y, k: 'L', t: 0 }];
    noCap.step(T2, { dx: 0, dy: 0, sp: false });
    const T3 = E.newRun(1); T3.lives = E.MAXL; T3.pk = [{ x: T3.p.x, y: T3.p.y, k: 'L', t: 0 }];
    E.step(T3, { dx: 0, dy: 0, sp: false });
    ok(T2.lives > noCap.MAXL && T3.lives === E.MAXL && T3.score === 200, 'a life capsule at the cap gives 200 points, and a build without the cap gives a sixth life');
    // the restore check must be able to refuse
    const lax = broken('(o.sp.k && o.sp.n > SPECIAL[o.sp.k].cap)', 'false');
    const g = E.newRun(1); g.sp = { k: 's', n: 9 };
    ok(E.restore(JSON.parse(JSON.stringify(g))) === null && lax.restore(JSON.parse(JSON.stringify(g))) !== null, 'a saved game holding more charges than the cap is refused, and a lax restore would take it');
  }

  function testSave() {
    head('Nova Run: saved runs');
    const S = E.newRun(11, { level: 3 });
    for (let i = 0; i < 900; i++) E.step(S, { dx: i % 120 < 60 ? 1 : -1, dy: i % 80 < 40 ? 1 : -1, sp: i % 200 === 5 });
    const o = JSON.parse(JSON.stringify(E.snapshot(S)));
    const R = E.restore(o);
    ok(!!R && eq(R, S) && R !== o, 'a saved run comes back exactly as it was, as a copy');
    for (let i = 0; i < 300; i++) { E.step(R, { dx: 1, dy: 0, sp: false }); E.step(S, { dx: 1, dy: 0, sp: false }); }
    ok(eq(R, S), 'and plays on the same way');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(broke((x) => { x.v = 2; }) && broke((x) => { x.level = 6; }) && broke((x) => { x.level = '3'; }) && broke((x) => { x.phase = 'nope'; }), 'a wrong version, level or phase is refused');
    ok(broke((x) => { x.lives = 6; }) && broke((x) => { x.lives = -1; }) && broke((x) => { x.score = -5; }) && broke((x) => { x.score = 1.5; }), 'lives or score out of range are refused');
    ok(broke((x) => { x.p.x = 9999; }) && broke((x) => { x.p.y = NaN; }) && broke((x) => { x.p = null; }), 'a ship off the field is refused');
    ok(broke((x) => { x.sp = { k: 'z', n: 1 }; }) && broke((x) => { x.sp = { k: 'h', n: 13 }; }), 'an unknown special or too many charges are refused');
    ok(broke((x) => { x.es = 5; }) && broke((x) => { x.eb = new Array(5000).fill({ x: 1, y: 1, vx: 0, vy: 0 }); }) && broke((x) => { x.pk = [{ x: 5, y: 5, k: 'Q' }]; }), 'damaged enemy, shot or capsule lists are refused');
    ok(broke((x) => { x.over = true; }) && broke((x) => { x.boss = { x: 1 }; }), 'a finished run or a boss out of phase is refused');
    ok(E.restore(null) === null && E.restore('x') === null && E.restore({}) === null && E.restore([]) === null && E.restore(undefined) === null, 'junk is refused');
  }

  function testPage() {
    head('Nova Run: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'sideshooter');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/sideshooter/index.html', 'Nova Run is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'sideshooter').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'sideshooter');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/sideshooter/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /pointermove/.test(html) && /touch-action: none/.test(html) && /ArrowUp/.test(html) && /nr-pad/.test(html) && /nr-sp/.test(html), 'a touch pad and a special button first, keys second');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--nr-pad:/.test(fixed[1]), 'dark colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(nr[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 30, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['nrLevelN', 'nrWaveN', 'nrBestN'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['nr-win', 'nr-flawless', 'nr-perfect'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /nr: 'sideshooter'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Nova Run |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
  }

  return { testRules, testBotEarly, testBotLate, testMutations, testSave, testPage };
};
