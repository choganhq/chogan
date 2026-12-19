'use strict';
// #1732: Catch the Eggs. The engine is cut out of the page. A bot written here (not part of the game)
// plays every level on the arrow keys' speed alone and has to win it with three stars, so no
// level asks for more than a keyboard can do; a basket that never moves has to fall short of the
// first star, so no level plays itself.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testEggs() {
    head('Catch the Eggs (#1732)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('eggs', 'EggsEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/eggs/index.html'), 'utf8');
    const core = T.awardCore();

    const build = (l) => E.create(l, E.schedule(l, E.levelRng(l)));
    // plays a level: the policy picks where the basket aims each frame
    const play = (S, policy, vmax) => {
      let guard = 0;
      while (!S.done && guard++ < 60 * 400) { E.aim(S, policy(S), vmax); E.step(S, E.DT); }
      return S;
    };
    const chase = (S) => S.sched[S.caught + S.missed].x;
    const stay = () => 0.5;

    // ---- the levels
    ok(E.LEVELS === 12, 'twelve levels');
    let ramp = true, eggsGrow = true;
    for (let l = 1; l < E.LEVELS; l++) {
      const a = E.params(l - 1), b = E.params(l);
      ramp = ramp && b.gap < a.gap && b.fall < a.fall && b.bw < a.bw && b.lanes >= a.lanes && b.lanes - a.lanes <= 1;
      eggsGrow = eggsGrow && b.n > a.n;
    }
    ok(ramp && eggsGrow, 'each level has more eggs, a shorter gap, a quicker fall and a narrower basket than the one before, and never more than one new hen');
    ok(E.params(0).lanes === 3 && E.params(11).lanes === 5 && E.params(0).n === 36 && E.params(11).n === 58, 'three hens and 36 eggs to start, five hens and 58 eggs at the end');
    ok(E.params(-3).n === E.params(0).n && E.params(99).n === E.params(11).n, 'a level out of range is clamped, not invented');

    // ---- the schedule
    const a0 = E.schedule(4, E.levelRng(4)), a1 = E.schedule(4, E.levelRng(4)), b0 = E.schedule(5, E.levelRng(5));
    ok(JSON.stringify(a0) === JSON.stringify(a1) && JSON.stringify(a0) !== JSON.stringify(b0), 'a level is the same round every time and differs from its neighbours');
    let shape = true, golds = 0, order = true, lanesOk = true;
    for (let l = 0; l < E.LEVELS; l++) {
      const s = E.schedule(l, E.levelRng(l)), p = E.params(l);
      shape = shape && s.length === p.n && s[0].t >= E.LEAD - 1e-9;
      s.forEach((e, k) => {
        lanesOk = lanesOk && e.lane >= 0 && e.lane < p.lanes && Math.abs(e.x - E.laneX(p, e.lane)) < 1e-12;
        if (k) order = order && e.t > s[k - 1].t;
        if (e.gold) { golds++; shape = shape && k >= 3; }
      });
    }
    ok(shape && order && lanesOk, 'every level lays its fixed number of eggs in time order, each under a hen, no golden egg before the fourth');
    ok(golds >= 20 && golds <= 12 * 14, 'golden eggs are there but rare (' + golds + ' across the twelve levels)');
    // the promise the generator makes: after an egg, the next one is within keyboard reach
    let reach = true, minGap = 99;
    for (let l = 0; l < E.LEVELS; l++) {
      const s = E.schedule(l, E.levelRng(l));
      for (let k = 1; k < s.length; k++) {
        const dt = s[k].t - s[k - 1].t;
        minGap = Math.min(minGap, dt);
        reach = reach && Math.abs(s[k].x - s[k - 1].x) <= E.V_KEY * dt + 1e-9;
      }
    }
    ok(reach && minGap > 0.4, 'the next egg is always within the keys\' reach of the one before (shortest gap ' + minGap.toFixed(2) + ' s)');

    // ---- winnable on the keys' speed
    let allWin = true, allThree = true, notes = [];
    for (let l = 0; l < E.LEVELS; l++) {
      const S = play(build(l), chase, E.V_KEY);
      const good = S.done && S.missed === 0 && S.pts === S.max && E.stars(S) === 3 && S.caught === S.sched.length;
      if (!good) notes.push(l + ':' + S.missed);
      allWin = allWin && S.done; allThree = allThree && good;
    }
    ok(allWin && allThree, 'a bot at keyboard speed catches every egg of every level and earns three stars' + (notes.length ? ' (misses ' + notes.join(' ') + ')' : ''));
    // parked anywhere from the left wall to the right wall in tenths, the basket never reaches the first star
    let stuck = true, none = true, over = [], parks = 0;
    for (let l = 0; l < E.LEVELS; l++) {
      for (let x = 0.1; x < 0.95; x += 0.1) {
        const S = play(build(l), () => x, E.V_KEY);
        parks++;
        none = none && E.stars(S) === 0;
        if (E.stars(S) !== 0) over.push(l + '@' + x.toFixed(1) + ':' + S.pts + '/' + S.max);
        stuck = stuck && S.done && S.missed > 0;
      }
    }
    ok(parks === 108 && stuck && none, 'a basket parked anywhere misses eggs on every level and earns no star (' + parks + ' parked games)' + (over.length ? ' (' + over.join(' ') + ')' : ''));
    // a slow basket (a quarter of the keys' speed) cannot win either
    let slowLose = true;
    for (let l = 3; l < E.LEVELS; l++) slowLose = slowLose && E.stars(play(build(l), chase, E.V_KEY / 4)) < 3;
    ok(slowLose, 'at a quarter of the keys\' speed the later levels are not three stars: speed matters');

    // ---- scoring
    const S1 = build(0);
    const sch = S1.sched, gi = sch.findIndex((e) => e.gold);
    ok(gi >= 3 && E.weight(sch[gi]) === 3 && E.weight(sch[0]) === 1 && S1.max === sch.length + 2 * E.goldCount(sch), 'a golden egg is worth three and the most points follow from the schedule');
    // miss everything except the golds: the points are exactly the golds' weight
    const S2 = build(1);
    play(S2, (S) => { const e = S.sched[S.caught + S.missed]; return e.gold ? e.x : (e.x < 0.5 ? 1 : 0); }, 99);
    ok(S2.done && S2.gold === E.goldCount(S2.sched) && S2.pts === 3 * S2.gold + (S2.caught - S2.gold) && S2.goldMissed === 0, 'points are one per egg and three per golden egg');
    ok(S2.caught + S2.missed === S2.sched.length && S2.res.length === S2.sched.length && /^[cgm]+$/.test(S2.res), 'every egg ends up caught or missed, once, and the log says which');
    const bestRun = (() => { let r = 0, b = 0; for (const ch of S2.res) { r = ch === 'm' ? 0 : r + 1; b = Math.max(b, r); } return b; })();
    ok(S2.best === bestRun, 'the longest streak counts caught eggs in a row');
    ok(E.starsFor(0.59) === 0 && E.starsFor(0.6) === 1 && E.starsFor(0.79) === 1 && E.starsFor(0.8) === 2 && E.starsFor(0.94) === 2 && E.starsFor(0.95) === 3 && E.starsFor(1) === 3, 'one star from 60%, two from 80%, three from 95%');
    const Sp = build(2);
    ok(E.potential(Sp) === 1 && E.ratio(Sp) === 0, 'at the start every star is still possible and nothing is scored');
    play(Sp, stay, E.V_KEY);
    ok(E.potential(Sp) < 1 && E.potential(Sp) >= E.ratio(Sp) && Math.abs(Sp.pts + Sp.lostPts - Sp.max) === 0, 'points scored plus points lost always add up to the most there was');

    // ---- the basket
    const Sb = build(0);
    E.aim(Sb, -4, E.V_TOUCH); for (let i = 0; i < 400; i++) E.step(Sb, E.DT);
    const half = Sb.p.bw / 2;
    ok(Math.abs(Sb.bx - half) < 1e-9, 'the basket stops at the left wall, not beyond it');
    E.aim(Sb, 9, E.V_TOUCH); for (let i = 0; i < 400; i++) E.step(Sb, E.DT);
    ok(Math.abs(Sb.bx - (1 - half)) < 1e-9, 'and at the right wall');
    const Sv = build(0); E.aim(Sv, 1, E.V_KEY);
    for (let i = 0; i < 60; i++) E.step(Sv, E.DT);
    ok(Math.abs(Sv.bx - (0.5 + E.V_KEY)) < 1e-6 || Sv.bx >= 1 - half - 1e-9, 'one second of the keys moves the basket one key-speed (or to the wall)');
    // the catch window: inside half a basket plus an egg, outside it is a miss
    const edge = (off) => {
      const S = build(0); S.sched = [{ t: 0.1, lane: 1, x: 0.5, gold: false }]; S.max = 1;
      S.bx = 0.5 + off; S.tx = S.bx; play(S, () => S.bx, 0);
      return S.caught;
    };
    const win = E.params(0).bw / 2 + E.EGG_R;
    ok(edge(win - 0.002) === 1 && edge(win + 0.002) === 0 && edge(0) === 1, 'an egg is caught inside half the basket plus an egg\'s radius, and missed just outside');
    // the same round on a slow frame and a fast one
    const slowF = build(3), fastF = build(3);
    let accS = 0, accF = 0, guard = 0;
    while ((!slowF.done || !fastF.done) && guard++ < 30000) {
      if (!slowF.done) { E.aim(slowF, chase(slowF), E.V_KEY); accS = E.advance(slowF, accS, 0.1); }
      if (!fastF.done) { E.aim(fastF, chase(fastF), E.V_KEY); accF = E.advance(fastF, accF, 1 / 144); }
    }
    ok(slowF.done && fastF.done && slowF.pts === fastF.pts && slowF.res === fastF.res, 'a slow frame rate and a fast one play the same round');

    // ---- the daily
    const dr = rng(5);
    const dl = Array.from({ length: 200 }, () => E.dailyLevel(dr));
    ok(Math.min.apply(null, dl) >= 3 && Math.max.apply(null, dl) <= 8 && new Set(dl).size === 6, 'the daily round is a middle level, three to eight (levels 4 to 9)');

    // ---- saving
    const sv = build(2);
    play(sv, (S) => chase(S), E.V_KEY);
    const mid = build(2);
    let n = 0; while (!mid.done && mid.t < 20) { E.aim(mid, chase(mid), E.V_KEY); E.step(mid, E.DT); n++; }
    const save = JSON.parse(JSON.stringify(E.serialize(mid)));
    const back = E.restore(save, 2, mid.sched);
    ok(!!back && back.res === mid.res && back.caught === mid.caught && back.pts === mid.pts && Math.abs(back.t - mid.t) < 1e-3 && back.i === mid.i, 'a save brings back the clock, the log and the score');
    // the restored round finishes exactly as the original would have
    const fin = E.restore(save, 2, mid.sched);
    play(fin, chase, E.V_KEY);
    ok(fin.done && fin.missed === 0 && fin.pts === fin.max, 'a restored round carries on to the same end');
    const bad = (mut) => { const s = JSON.parse(JSON.stringify(save)); mut(s); return E.restore(s, 2, mid.sched) === null; };
    ok(bad((s) => { s.res += 'c'; }) && bad((s) => { s.res = s.res.slice(1); }) && bad((s) => { s.res = s.res.replace(/./, 'x'); }) && bad((s) => { s.t = -1; }) && bad((s) => { s.v = 2; }) && bad((s) => { s.bx = 'a'; }) && bad((s) => { s.t = 1e6; }),
      'a save with a wrong log, a bad clock, a foreign version or a position that is not a number is refused');
    const gAt = mid.sched.findIndex((e, k) => e.gold && E.landAt(mid.p, e) <= mid.t && k < mid.res.length);
    ok(gAt < 0 || bad((s) => { s.res = s.res.slice(0, gAt) + 'c' + s.res.slice(gAt + 1); }), 'a log that calls a golden egg a plain one is refused');
    ok(E.restore(null, 2, mid.sched) === null && E.restore(save, 3, mid.sched) === null && E.restore('x', 2, mid.sched) === null, 'no save, a save for another level or a string is refused');

    // ---- progress
    let P = E.freshProg();
    ok(E.validProg(P) && !E.validProg({ best: [1] }) && !E.validProg(null) && !E.validProg({ best: new Array(12).fill(4) }) && !E.validProg({ best: new Array(12).fill(0.5) }) && E.unlocked(P) === 0 && !E.allCleared(P), 'a new journey opens the first level');
    P = E.progress(P, 0, 2);
    ok(P.best[0] === 2 && E.unlocked(P) === 1, 'finishing a level stores its stars and opens the next');
    P = E.progress(P, 0, 1);
    ok(P.best[0] === 2, 'stars never go down');
    let Q = P;
    for (let l = 0; l < E.LEVELS; l++) Q = E.progress(Q, l, 1);
    ok(E.allCleared(Q) && E.unlocked(Q) === E.LEVELS - 1 && P.best[1] === 0 && E.validProg(JSON.parse(JSON.stringify(Q))), 'all twelve cleared completes the journey; the earlier value is untouched and survives storage');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.restore\(/.test(html) && /ctx\.store\.set\('progress', prog\)/.test(html) && /ctx\.clearSave\(\)/.test(html), 'the game saves as it goes, checks a save before resuming it, stores stars on a win and ends through the core');
    ok(/function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html) && /ArrowLeft/.test(html), 'a help, a first-visit tutorial and the arrow keys');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    const gear = (html.match(/function showSettings\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(/C\.icon\('gear', 20\)/.test(html) && /showSettings/.test(html) && /segmented/.test(gear), 'the touch setting lives behind the gear');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html) && /min-aspect-ratio: 5 \/ 4/.test(html) && /ch-nocq/.test(html), 'the yard fills the screen through the core\'s fit classes, tall or wide');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval|performance\.now\(\) *- *startedAt/.test(html), 'no direct storage, history entries, outside resources or own clock');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html) && /document\.querySelector\('\.ch-scrim'\)/.test(html), 'the round pauses with the app and behind any dialog');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');
    ok(/touch-action: none/.test(html) && /pointerdown/.test(html) && /pointermove/.test(html) && /pointerup/.test(html) && /pointercancel/.test(html), 'a drag moves the basket and is not taken for a scroll');
    ok(/C\.ui\.reduceMotion\(\)/.test(html), 'the sparks respect reduced motion');

    const ids = ['egg-win', 'egg-stars3', 'egg-gold', 'egg-journey'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /egg: 'eggs'/.test(core),
      'the four awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has its title and text in every language');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((x) => x.trim()).map((x) => [x.slice(0, 2), (x.match(/^ {8}([A-Za-z0-9]+): /gm) || []).map((k) => k.trim().slice(0, -1))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 25 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close', 'cancel', 'restart', 'stars', 'locked'];
    ok(en.length > 0 && en.every((k) => /^eg[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (eg…), none reuses a core key');
    const used = (html.match(/C\.t\('(eg[A-Z][A-Za-z0-9]*)'/g) || []).map((x) => x.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');
    const coreText = fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8');
    const coreUsed = [...new Set((html.match(/C\.t\('([a-zA-Z0-9]+)'/g) || []).map((x) => x.slice(5, -1)).filter((k) => !/^eg[A-Z]/.test(k)))];
    ok(coreUsed.length > 5 && coreUsed.every((k) => new RegExp('\\b' + k + ': \'').test(coreText)), 'the core keys the page uses exist in the core (' + coreUsed.join(' ') + ')');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'eggs');
    ok(!!gm && gm.people === 1 && gm.cat === 'skill' && gamesJson.filter((g) => g.id === 'eggs').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under skill games, for one person, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/eggs/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill)/i.test(JSON.stringify(gm) + (html.match(/\n {6}en: \{[\s\S]*?\n {6}\}/) || [''])[0]), 'the English texts carry no military wording');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (p, q) => { const P1 = lab(p), Q1 = lab(q); return Math.hypot(P1[0] - Q1[0], P1[1] - Q1[1], P1[2] - Q1[2]); };
    const others = gamesJson.filter((g) => g.id !== 'eggs');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'skill')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (skill: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Catch the Eggs tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testEggs };
};
