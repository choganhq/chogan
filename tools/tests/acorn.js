'use strict';
// #1917: Acorn Swat, a squirrel bats an acorn across a meadow. The engine is cut out of the page. A bot written here
// (not part of the game) swings at every step the toss can be hit and clears all 12 levels by the real physics, with a
// window wide enough for a person; rules are run again against a deliberately broken copy so they are proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/acorn/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('acorn', 'AcornEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=AcornEngineFactory();', sb);
    return sb.E;
  }
  // every swing that connects on a course, by the tick it was made on
  function swings(En, course) {
    const out = [];
    for (let t = En.apexTick(course.toss); t < 600; t++) { const s = En.swingAt(course, t); if (s.hit) out.push({ t, dist: s.dist, events: s.events }); }
    return out;
  }
  // the longest run of neighbouring ticks that all reach the flag: how much slack a person has
  function window_(list, target) {
    let best = 0, cur = 0, mid = -1;
    list.forEach((s) => { cur = s.dist >= target ? cur + 1 : 0; if (cur > best) { best = cur; mid = s.t - (cur >> 1); } });
    return { best, mid };
  }
  function play(En, n) {
    const course = En.level(n), w = window_(swings(En, course), course.target), S = En.newRun(course);
    if (w.mid < 0) return { S, w };
    En.step(S, course, true);
    while (S.phase === 1 && S.t < w.mid) En.step(S, course, false);
    En.step(S, course, true);
    let g = 0; while (S.phase === 2 && g++ < 10000) En.step(S, course, false);
    return { S, w };
  }

  function testRules() {
    head('Acorn Swat: the rules');
    ok(E.LEVELS === 12 && E.TRIES === 3 && E.DT === 1 / 120, '12 levels, 3 swings and a fixed 1/120 s step');
    const all = Array.from({ length: 12 }, (_, i) => E.level(i + 1));
    ok(all.every((L) => L.target > 0 && L.items.every((i) => ['mushroom', 'mud', 'leaves', 'dandelion'].indexOf(i.k) >= 0 && i.x > 10)), 'every level has a flag and only known things on the meadow');
    ok(all.every((L, i) => i === 0 || L.target > all[i - 1].target), 'each flag is farther than the one before');
    ok(all[0].items.length === 0 && all.slice(2).every((L) => L.items.some((i) => i.k === 'mud' || i.k === 'leaves') && L.items.some((i) => i.k === 'mushroom' || i.k === 'dandelion')), 'the first level is bare, later ones have things that help and things that harm');
    const c = E.level(3), S = E.newRun(c);
    for (let i = 0; i < 500; i++) E.step(S, c, false);
    ok(S.phase === 0 && S.t === 0 && S.used === 0, 'nothing happens until a tap');
    E.step(S, c, true);
    ok(S.phase === 1, 'the first tap tosses the acorn');
    E.step(S, c, true);
    ok(S.phase === 1 && S.used === 0, 'a tap while it is still rising is ignored (a double tap is not a swing)');
    let g = 0; while (S.phase === 1 && g++ < 2000) E.step(S, c, false);
    ok(S.phase === 0 && S.used === 0, 'an acorn left to drop costs no swing');
    E.step(S, c, true);
    while (!(S.t >= E.apexTick(c.toss) && S.y > E.ZONE_HI)) E.step(S, c, false);
    const early = E.step(S, c, true);
    ok(early.some((e) => e.e === 'miss' && e.early), 'a swing above the frame misses, early');
    g = 0; while (S.phase === 3 && g++ < 2000) E.step(S, c, false);
    ok(S.used === 1 && S.best === 0 && S.phase === 0, 'and spends a swing');
    const lo = E.contact(E.ZONE_LO), hi = E.contact(E.ZONE_HI), sw = E.contact(E.ZONE_LO + (E.ZONE_HI - E.ZONE_LO) * E.SWEET);
    ok(lo.angle < sw.angle && sw.angle < hi.angle && sw.speed === E.VMAX && lo.speed < sw.speed && hi.speed < sw.speed, 'higher contact lofts it, and the sweet spot hits hardest');
    const one = (k, extra) => ({ n: 1, target: 0, tries: 3, toss: 6, items: k ? [Object.assign({ k, x: 0, h: 0 }, extra)] : [] });
    const t = window_(swings(E, one()), 100).mid;
    const bare = E.swingAt(one(), t).dist;
    // put each thing where the bare flight first comes down
    const P = E.newRun(one()); E.step(P, one(), true); while (P.t < t) E.step(P, one(), false); E.step(P, one(), true);
    let landX = 0; while (P.phase === 2) { const ev = E.step(P, one(), false); if (ev.some((e) => e.e === 'bounce')) { landX = P.x; break; } }
    const at = (k) => E.swingAt({ n: 1, target: 0, tries: 3, toss: 6, items: [{ k, x: landX, h: 0 }] }, t).dist;
    ok(landX > 20 && at('mushroom') > bare + 10, 'a mushroom throws it farther (' + at('mushroom') + ' against ' + bare + ')');
    ok(at('leaves') < bare - 3, 'a leaf pile slows it (' + at('leaves') + ')');
    ok(at('mud') === Math.floor(landX), 'mud stops it where it lands (' + at('mud') + ')');
    const Q = E.newRun(one()); E.step(Q, one(), true); while (Q.t < t) E.step(Q, one(), false); E.step(Q, one(), true);
    for (let i = 0; i < 120; i++) E.step(Q, one(), false);
    const puff = E.swingAt({ n: 1, target: 0, tries: 3, toss: 6, items: [{ k: 'dandelion', x: Q.x, h: Q.y }] }, t);
    ok(puff.events.some((e) => e.e === 'dandelion') && puff.dist > bare, 'a dandelion in the path puffs it onward (' + puff.dist + ')');
    ok(eq(E.swingAt(E.level(7), 200).dist, E.swingAt(E.level(7), 200).dist), 'the same tap always flies the same way');
  }

  function testBot() {
    head('Acorn Swat: a bot clears every level by the real rules');
    let n = 0;
    for (let L = 1; L <= E.LEVELS; L++) {
      const { S, w } = play(E, L), need = L <= 2 ? 24 : L <= 5 ? 12 : 8;
      ok(S.won && S.used === 1 && w.best >= need, 'level ' + L + ': ' + S.best + ' m for a ' + E.level(L).target + ' m flag, ' + w.best + ' ticks of slack (at least ' + need + ')');
      n++;
    }
    ok(n === 12, 'all 12 levels were played');
    const two = Array.from({ length: 12 }, (_, i) => E.level(i + 1)).some((c) => swings(E, c).some((s) => s.events.filter((e) => e.e === 'mushroom').length >= 2));
    ok(two, 'some level lets one flight take two mushrooms (the award can be earned)');
  }

  function testRunAndDaily() {
    head('Acorn Swat: a run of three swings, the daily meadow, saving');
    const c = E.level(12), S = E.newRun(c);
    const miss = () => { E.step(S, c, true); while (S.t < E.apexTick(c.toss)) E.step(S, c, false); E.step(S, c, true); let g = 0; while (S.phase === 3 && g++ < 2000) E.step(S, c, false); };
    miss();
    const snap = E.snapshot(S), back = E.restore(JSON.parse(JSON.stringify(snap)));
    ok(!!back && back.used === 1 && back.level === 12 && back.phase === 0, 'a run between swings saves and restores');
    miss(); miss();
    ok(S.over && !S.won && S.used === 3 && E.stars(S) === 0, 'three swings without reaching the flag end the run with no stars');
    ok(E.step(S, c, true).length === 0, 'a finished run takes no more taps');
    const bad = [null, 5, {}, Object.assign({}, snap, { v: 2 }), Object.assign({}, snap, { level: 13 }), Object.assign({}, snap, { used: 3 }),
      Object.assign({}, snap, { used: -1 }), Object.assign({}, snap, { best: 'x' }), Object.assign({}, snap, { last: 50 }), Object.assign({}, snap, { phase: 2 }), Object.assign({}, snap, { won: true })];
    ok(bad.length === 11 && bad.every((o) => E.restore(o) === null), 'a damaged or edited save is refused');
    ok(E.stars({ won: true, used: 1 }) === 3 && E.stars({ won: true, used: 2 }) === 2 && E.stars({ won: true, used: 3 }) === 1, 'the fewer swings, the more stars');
    ok(E.cleanProgress({ done: 99 }).done === 0 && E.openLevels({ done: 0 }).length === 1 && E.openLevels({ done: 4 }).length === 5 && E.openLevels({ done: 12 }).length === 12 && E.recordWin({ done: 5 }, 2).done === 5, 'levels open in order and a replay loses nothing');
    let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const a = E.dailyCourse(rnd); seed = 1; const b = E.dailyCourse(rnd); seed = 2; const d = E.dailyCourse(rnd);
    ok(eq(a, b) && !eq(a, d) && a.n === 0 && a.target === 0 && a.items.length >= 8, 'the daily meadow comes from the seed alone and has no flag');
    ok(window_(swings(E, a), 100).best > 0, 'a daily meadow can be swung far');
    const D = E.newRun(a);
    const mid = window_(swings(E, a), 100).mid;
    for (let i = 0; i < 3; i++) { E.step(D, a, true); while (D.t < mid && D.phase === 1) E.step(D, a, false); E.step(D, a, true); let g = 0; while (D.phase > 1 && g++ < 10000) E.step(D, a, false); }
    ok(D.over && D.used === 3 && !D.won && D.best > 0, 'the daily is three swings and keeps the best distance (' + D.best + ' m)');
  }

  function testMutations() {
    head('Acorn Swat: the checks can fail');
    const weak = broken('speed: VMAX * (1 - POW_LOSS * d * d)', 'speed: 0.5 * VMAX');
    let cleared = 0; for (let L = 1; L <= 12; L++) if (play(weak, L).S.won) cleared++;
    ok(cleared < 12, 'with a weak bat the bot no longer clears every level (' + cleared + ' of 12)');
    const free = broken('S.used++; S.last = dist;', 'S.last = dist;');
    const c = free.level(1), S = free.newRun(c);
    free.step(S, c, true); while (S.t < free.apexTick(c.toss)) free.step(S, c, false); free.step(S, c, true);
    let g = 0; while (S.phase === 3 && g++ < 2000) free.step(S, c, false);
    ok(S.used === 0, 'a copy that forgets to count swings is told apart');
  }

  function testPage() {
    head('Acorn Swat: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'acorn');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/acorn/index.html', 'Acorn Swat is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'acorn').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'acorn');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/acorn/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html) && /ArrowUp/.test(html) && /C\.keyIs/.test(html), 'a tap first, keys second');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--ac-go:/.test(fixed[1]), 'dark colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(ac[A-Z0-9][A-Za-z0-9]*): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 32, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 20 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['acLevelN', 'acMeters'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['ac-win', 'ac-stars', 'ac-bounce', 'ac-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /ac: 'acorn'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Acorn Swat |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const store = LOCALE_CODES.length === 14 && fs.readdirSync(path.join(ROOT, 'fastlane/metadata/android')).filter((d) => fs.existsSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt')));
    ok(store.length === 14 && store.every((d) => { const t = fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt'), 'utf8'); const l = d.slice(0, 2); return t.length <= 4000 && t.indexOf('\n* ' + gm.name[l === 'zh' ? 'zh' : l] + ' ') > 0; }), 'the store text lists it in all 14 languages and fits 4000 characters');
  }

  return { testRules, testBot, testRunAndDaily, testMutations, testPage };
};
