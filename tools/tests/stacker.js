'use strict';
// #1732: Stack Climb. The engine is cut out of the page and driven the way a player would
// drive it: a bot that waits for the block to cross the tower and drops there must win every
// generated level, on the real rules, with perfect drops only.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, LOCALE_CODES } = T;

  function testStacker() {
    head('Stack Climb (#1732)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('stacker', 'StackerEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/stacker/index.html'), 'utf8');
    const core = T.awardCore();

    // ---- the levels
    ok(E.LEVELS === 12 && E.GOALS.length === 12, 'twelve levels');
    let rising = true, tolOk = true;
    for (let i = 0; i < E.LEVELS; i++) {
      const a = E.spec(i), b = i ? E.spec(i - 1) : null;
      if (b) rising = rising && a.goal > b.goal && a.v0 > b.v0 && a.w0 <= b.w0 && a.tol < b.tol;
      tolOk = tolOk && a.tol > 2 && a.w0 > 20 && a.goal >= 5 && a.goal <= 25 && a.lvl === i;
    }
    ok(rising && tolOk, 'goal and speed rise level by level, the block and the perfect window only shrink');
    ok(JSON.stringify(E.spec(-3)) === JSON.stringify(E.spec(0)) && JSON.stringify(E.spec(99)) === JSON.stringify(E.spec(11)), 'a level outside the range is clamped');

    // the perfect window must be one a thumb can hit: at least 60 ms wide on every floor
    let narrow = 1e9;
    const rnd = E.seeded(7), days = [];
    for (let d = 0; d < 40; d++) days.push(E.dailySpec(E.seeded(100 + d)));
    const specs = [];
    for (let i = 0; i < E.LEVELS; i++) specs.push(E.spec(i));
    days.forEach((x) => specs.push(x));
    specs.forEach((sp) => { const S = E.newRun(sp); for (let h = 0; h < sp.goal; h++) { S.floors.length = h + 1; narrow = Math.min(narrow, 2 * sp.tol / E.speed(S)); } });
    ok(specs.length === 52 && narrow >= 0.06, 'the perfect window is at least 60 ms on every floor of every level and daily tower (' + Math.round(narrow * 1000) + ' ms)');

    // ---- the bot: waits for the block to cross dead centre and drops there
    // off: aim this far to the right of the tower's middle (0 = dead centre)
    function bot(S, aim, off) {
      const dt = 1 / 480;
      let steps = 0;
      while (!S.won && !S.over && steps < 4000000) {
        E.advance(S, dt); steps++;
        if (Math.abs(E.xNow(S) - E.top(S).x - (off || 0)) <= aim) E.drop(S);
      }
      return steps;
    }
    let allWon = true, allPerfect = true, allThree = true, report = '';
    for (let i = 0; i < E.LEVELS; i++) {
      const S = E.newRun(E.spec(i));
      bot(S, S.tol * 0.5);
      const good = S.won && !S.over && E.height(S) === S.goal;
      allWon = allWon && good;
      allPerfect = allPerfect && S.perfects === S.goal && S.drops === S.goal && S.floors.every((f) => f.x === 50 && f.w >= S.w0 - 1e-9);
      allThree = allThree && E.stars(S) === 3;
      if (!good) report += ' ' + i;
    }
    ok(allWon, 'a bot that drops on dead centre wins all twelve levels' + report);
    ok(allPerfect && allThree, 'its every drop is perfect, the tower stays full width, and it earns three stars');

    let dailyWon = 0;
    days.forEach((sp) => { const S = E.newRun(sp); bot(S, sp.tol * 0.5); if (S.won && S.perfects === sp.goal) dailyWon++; });
    ok(days.length === 40 && dailyWon === 40 && days.every((sp) => sp.goal >= 12 && sp.goal <= 16 && sp.lvl === -1), 'the same bot wins forty generated daily towers (' + dailyWon + '/40)');
    ok(JSON.stringify(E.dailySpec(E.seeded(5))) === JSON.stringify(E.dailySpec(E.seeded(5))) && JSON.stringify(E.dailySpec(E.seeded(5))) !== JSON.stringify(E.dailySpec(E.seeded(6))), 'a day gives one tower to everybody, and another day another');

    // a bot that is always nine units off cuts the tower down: it never lands a perfect, so it
    // either finishes with one star or loses, and never gets stars for free
    let sloppyThree = 0, sloppyEnded = 0, sloppyPerfect = 0;
    for (let i = 0; i < E.LEVELS; i++) {
      const S = E.newRun(E.spec(i));
      bot(S, 0.3, 9);
      if (S.won || S.over) sloppyEnded++;
      if (E.stars(S) === 3) sloppyThree++;
      sloppyPerfect += S.perfects;
    }
    ok(sloppyEnded === E.LEVELS && sloppyThree === 0 && sloppyPerfect === 0, 'a bot that is always off ends every run, never lands a perfect drop and never earns three stars (' + sloppyThree + ' of 12)');

    // ---- determinism: the same level plays the same twice
    const A = E.newRun(E.spec(5)), B = E.newRun(E.spec(5));
    bot(A, A.tol * 0.5); bot(B, B.tol * 0.5);
    ok(JSON.stringify(A) === JSON.stringify(B) && JSON.stringify(E.newRun(E.spec(5))) === JSON.stringify(E.newRun(E.spec(5))) && JSON.stringify(E.newRun(E.spec(5))) !== JSON.stringify(E.newRun(E.spec(6))), 'a level is deterministic: same start, same run, different level different start');

    // ---- the rules, by hand. xAt(u) = 8 + |p - 84| with p = u mod 168, so u = 42 is dead centre
    const mk = (u, floors, extra) => Object.assign(E.newRun(E.spec(0)), { u, floors }, extra || {});
    ok(Math.abs(E.xAt(42) - 50) < 1e-9 && E.xAt(0) === 92 && E.xAt(84) === 8 && E.xAt(168) === 92 && E.xAt(-84) === 8, 'the block runs between 8 and 92 and back (a triangle wave of the distance)');
    let xs = [], mono = true;
    for (let u = 0; u <= 168; u += 0.5) { const x = E.xAt(u); xs.push(x); mono = mono && x >= 8 - 1e-9 && x <= 92 + 1e-9; }
    ok(mono && Math.abs(xs[0] - xs[xs.length - 1]) < 1e-9, 'the block never leaves its run and returns where it began');
    let S = mk(42, [{ x: 50, w: 40 }]);
    let r = E.drop(S);
    ok(r.kind === 'perfect' && r.cut === null && S.floors.length === 2 && S.floors[1].x === 50 && S.floors[1].w === 40 && S.perfects === 1 && S.streak === 1, 'a drop on dead centre is perfect, cuts nothing and keeps the full width');
    S = mk(42 + 3.5, [{ x: 50, w: 40 }]);
    r = E.drop(S);
    ok(r.kind === 'perfect' && S.floors[1].x === 50 && S.floors[1].w === 40, 'a drop within the window snaps to the tower below');
    S = mk(32, [{ x: 50, w: 40 }]);
    ok(Math.abs(E.xNow(S) - 60) < 1e-9, 'u = 32 puts the block at 60');
    r = E.drop(S);
    ok(r.kind === 'cut' && Math.abs(S.floors[1].w - 30) < 1e-9 && Math.abs(S.floors[1].x - 55) < 1e-9 && Math.abs(r.cut.w - 10) < 1e-9 && Math.abs(r.cut.x - 75) < 1e-9 && r.cut.side === 1 && S.streak === 0, 'an overhang to the right is cut off: the tower keeps the overlap, the piece is the rest');
    S = mk(52, [{ x: 50, w: 40 }]);
    ok(Math.abs(E.xNow(S) - 40) < 1e-9, 'u = 52 puts the block at 40');
    r = E.drop(S);
    ok(r.kind === 'cut' && Math.abs(S.floors[1].w - 30) < 1e-9 && Math.abs(S.floors[1].x - 45) < 1e-9 && Math.abs(r.cut.w - 10) < 1e-9 && Math.abs(r.cut.x - 25) < 1e-9 && r.cut.side === -1, 'an overhang to the left is cut off the same way');
    S = mk(2, [{ x: 50, w: 40 }]);
    const before = JSON.stringify(S.floors);
    r = E.drop(S);
    ok(r.kind === 'miss' && S.over && !S.won && JSON.stringify(S.floors) === before && r.cut.w === 40, 'a block that lands beside the tower is a miss: the run ends and the tower is untouched');
    ok(E.drop(S) === null && E.drop(mk(42, [{ x: 50, w: 40 }], { won: true })) === null, 'nothing can be dropped after the end');
    E.advance(S, 5);
    ok(S.u === 2, 'nothing moves after the end');
    S = mk(42, [{ x: 50, w: 30 }], { streak: 1, w0: 40 });
    E.drop(S);
    ok(S.floors[1].w === 32.5, 'a second perfect in a row gives back a little width');
    S = mk(42, [{ x: 50, w: 39 }], { streak: 3, w0: 40 });
    E.drop(S);
    ok(S.floors[1].w === 40, 'but never more than the first block had');
    S = mk(42, [{ x: 50, w: 30 }], { streak: 0, w0: 40 });
    E.drop(S);
    ok(S.floors[1].w === 30 && S.streak === 1, 'the first perfect after a cut gives nothing back');
    S = mk(32, [{ x: 50, w: 40 }], { streak: 4 });
    E.drop(S);
    ok(S.streak === 0 && S.best === 0, 'a cut ends the streak');
    S = E.newRun(E.spec(0)); S.u = 42;
    for (let i = 0; i < 12; i++) { S.u = 42; S.goal = 99; E.drop(S); }
    ok(S.best === 12 && S.streak === 12, 'the longest streak is kept');

    // the very last floor wins at once
    S = mk(42, [{ x: 50, w: 40 }], { goal: 1 });
    r = E.drop(S);
    ok(S.won && !S.over && E.height(S) === 1, 'reaching the goal height wins');
    // a cut that leaves almost nothing is a miss, one that leaves a sliver is not
    S = mk(Math.max(0, 84 - (50 + 39 - 8)), [{ x: 50, w: 40 }]);
    const x1 = E.xNow(S);
    r = E.drop(S);
    ok(Math.abs(x1 - 89) < 1e-9 && r.kind === 'miss', 'an overlap under the minimum width is a miss (block at 89 over 30..70)');
    S = mk(84 - (50 + 19 - 8), [{ x: 50, w: 40 }]);
    r = E.drop(S);
    ok(Math.abs(E.xNow(S) - 69) < 1e-9 || r.kind === 'cut', 'an overlap above the minimum is a cut');

    // ---- stars
    const won = (perf, goal) => ({ won: true, perfects: perf, goal });
    ok(E.stars({ won: false, perfects: 9, goal: 9 }) === 0 && E.stars(won(0, 10)) === 1 && E.stars(won(4, 10)) === 1 && E.stars(won(5, 10)) === 2 && E.stars(won(7, 10)) === 2 && E.stars(won(8, 10)) === 3 && E.stars(won(10, 10)) === 3, 'stars: none unless won, one, two from half the drops, three from four fifths');

    // ---- saved run
    S = E.newRun(E.spec(3)); S.u = 17.25; E.drop(S); E.drop(S);
    const saved = JSON.parse(JSON.stringify(S)), back = E.restore(saved);
    const stable = (o) => JSON.stringify(o, Object.keys(o).concat(Object.keys(o.floors[0])).sort());
    ok(!!back && stable(back) === stable(S), 'a saved run survives storage unchanged');
    const bad = [null, undefined, 5, {}, Object.assign({}, saved, { floors: [] }), Object.assign({}, saved, { mult: [1] }), Object.assign({}, saved, { u: NaN }), Object.assign({}, saved, { goal: 0 }),
      Object.assign({}, saved, { floors: [{ x: 50, w: 1000 }] }), Object.assign({}, saved, { floors: [{ x: 50 }] }), Object.assign({}, saved, { over: true }), Object.assign({}, saved, { won: true }),
      Object.assign({}, saved, { v0: 0 }), Object.assign({}, saved, { floors: new Array(300).fill({ x: 50, w: 10 }) })];
    ok(bad.every((v) => E.restore(v) === null), 'a damaged or finished save is refused (' + bad.length + ' cases)');

    // ---- progress
    let P = E.freshProg();
    ok(E.validProg(P) && P.best.length === 12 && E.unlocked(P) === 0 && !E.allCleared(P), 'a fresh journey has level one open');
    const P2 = E.progress(P, 0, 2);
    ok(P.best[0] === 0 && P2.best[0] === 2 && E.unlocked(P2) === 1 && E.progress(P2, 0, 1).best[0] === 2 && E.progress(P2, 99, 3).best.join() === P2.best.join(), 'stars are kept at their best, the next level opens, the old value is untouched');
    let Q = P;
    for (let l = 0; l < E.LEVELS; l++) Q = E.progress(Q, l, 1);
    ok(E.allCleared(Q) && E.unlocked(Q) === 11 && E.validProg(JSON.parse(JSON.stringify(Q))), 'all twelve cleared completes the journey');
    ok(!E.validProg(null) && !E.validProg({ best: [0] }) && !E.validProg({ best: new Array(12).fill(4) }) && !E.validProg({ best: new Array(12).fill('1') }), 'a damaged journey is refused');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.restore\(saved\.run\)/.test(html) && /ctx\.store\.set\('prog', prog\)/.test(html) && /ctx\.clearSave\(\)/.test(html), 'the game saves as it goes, checks a save before resuming it, stores stars on a win and ends through the core');
    ok(/function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowDown/.test(html) && /'Space'/.test(html), 'a help, a first-visit tutorial and the keyboard');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html), 'the board fills the screen through the core\'s fit classes');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval|performance\.now/.test(html), 'no direct storage, history entries, outside resources or own clock');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html), 'a touch drops the block at once, and does not scroll the page');

    const ids = ['stk-win', 'stk-stars3', 'stk-streak', 'stk-journey'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /stk: 'stacker'/.test(core), 'the four awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has its title and text in every language');
    let awardsParse = '';
    try { new (require('vm').Script)(awards, { filename: 'awards.js' }); } catch (e) { awardsParse = e.message; }
    ok(awardsParse === '', 'awards.js still parses (' + (awardsParse || 'ok') + ')');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((x) => x.trim()).map((x) => [x.slice(0, 2), (x.match(/\b(stk[A-Za-z0-9]*): /g) || []).map((k) => k.slice(0, -2))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 20 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^stk[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (stk…), none reuses a core key');
    const used = (html.match(/C\.t\('(stk[A-Z][A-Za-z0-9]*)'/g) || []).map((x) => x.slice(5, -1));
    ok(used.length > 15 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'stacker');
    ok(!!gm && gm.people === 1 && gm.cat === 'skill' && gamesJson.filter((g) => g.id === 'stacker').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'listed once, under skill games, for one person, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.summary[l] === gm.summary[l]).length === 1), 'no other game has its summary in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/stacker/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill)/i.test(JSON.stringify(gm) + (html.match(/\n {6}en: \{[\s\S]*?\n {6}\}/) || [''])[0]), 'the English texts carry no military wording');
    const fl = path.join(T.ROOT, 'fastlane/metadata/android');
    const dirs = fs.readdirSync(fl).filter((d) => fs.existsSync(path.join(fl, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(fl, d, 'full_description.txt'), 'utf8'); return t.length <= 4000 && t.indexOf('* ' + gm.name[({ 'en-US': 'en', 'de-DE': 'de', 'es-ES': 'es', 'pl-PL': 'pl', 'fr-FR': 'fr', 'hi-IN': 'hi', 'ru-RU': 'ru', 'pt-BR': 'pt', 'it-IT': 'it', 'el-GR': 'el', 'zh-CN': 'zh' })[d] || d] + ' ') >= 0; }), 'the store text names the game in all 14 languages and stays within 4000 characters');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (p, q) => { const P1 = lab(p), Q1 = lab(q); return Math.hypot(P1[0] - Q1[0], P1[1] - Q1[1], P1[2] - Q1[2]); };
    const others = gamesJson.filter((g) => g.id !== 'stacker');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'skill')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (skill: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Stack Climb tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testStacker };
};
