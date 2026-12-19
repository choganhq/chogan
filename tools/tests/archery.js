'use strict';
// #1732: Archery. The engine is cut out of the page. A bot written here picks a ring for every
// arrow, asks the engine where to point for that ring (wind drift and sag included) and the
// real rules must then score exactly what was chosen. That separates "the physics is what the
// help text says" from "the page draws something".
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, LOCALE_CODES } = T;

  function testArchery() {
    head('Archery (#1732)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('archery', 'ArcheryEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/archery/index.html'), 'utf8');
    const core = T.awardCore();

    // ---- the rules
    ok(E.ARROWS === 10 && E.RINGS === 10 && E.MAX_ROUND === 110 && E.LEVELS === 12 && E.LV.length === 12, 'ten arrows, ten rings, 110 at most, twelve rounds');
    let grows = true;
    for (let l = 1; l < E.LEVELS; l++) grows = grows && E.LV[l].d >= E.LV[l - 1].d && E.LV[l].w >= E.LV[l - 1].w - 1;
    ok(grows && E.LV[0].w === 0 && E.LV[0].d === 15 && E.LV[11].d === 80, 'rounds only get farther, from a calm 15 m to 80 m');
    ok(E.ringOf(0) === 10 && E.ringOf(0.0999) === 10 && E.ringOf(0.1) === 9 && E.ringOf(0.55) === 5 && E.ringOf(0.9999) === 1 && E.ringOf(1) === 0 && E.ringOf(3) === 0, 'ring edges: 10 inside 0.1, 1 up to the rim, 0 outside');

    // the plan is the same for the same seed, and only reads the level's own limits
    let planOk = true, calmOk = true, rangeOk = true, noNegZero = true;
    for (let l = 0; l < E.LEVELS; l++) for (let seed = 1; seed <= 20; seed++) {
      const a = E.plan(l, seed), b = E.plan(l, seed), L = E.LV[l];
      planOk = planOk && JSON.stringify(a) === JSON.stringify(b) && a.wind.length === 10 && a.tx.length === 10 && a.ty.length === 10;
      rangeOk = rangeOk && a.wind.every((w) => Math.abs(w) <= L.w + 1e-9 && w * 2 === Math.round(w * 2)) && a.tx.every((x) => Math.abs(x) <= L.sx + 1e-9) && a.ty.every((y) => Math.abs(y) <= L.sy + 1e-9);
      calmOk = calmOk && (L.w > 0 || a.wind.every((w) => w === 0));
      noNegZero = noNegZero && !a.wind.concat(a.tx, a.ty).some((v) => Object.is(v, -0));
    }
    ok(planOk && rangeOk && calmOk && noNegZero, 'a plan is the same for the same seed, stays inside the round\'s wind and sway, and never holds -0');
    ok(JSON.stringify(E.plan(7, 1)) !== JSON.stringify(E.plan(7, 2)), 'different seeds give different plans');
    let windy = 0;
    for (let l = 0; l < E.LEVELS; l++) { const w = E.plan(l, 3).wind; if (E.LV[l].w >= 3 && w.some((x) => x > 0) && w.some((x) => x < 0)) windy++; }
    ok(windy >= 6, 'windy rounds blow both ways (' + windy + ' of 9 or more checked)');

    // ---- physics: the arrow lands where the formulas say
    const lv = 9, s0 = E.newRound(lv, 5, 1), w0 = s0.plan.wind[0];
    const sh = E.shoot(s0, 0.2, 0.3);
    ok(Math.abs(sh.x - (0.2 + w0 * E.LV[lv].d * E.DRIFT_K)) < 1e-12 && Math.abs(sh.y - (0.3 - E.LV[lv].d * E.SAG_K)) < 1e-12, 'the arrow drifts with the wind and sags with the distance');
    const near = E.newRound(0, 5, 1), far = E.newRound(11, 5, 1);
    ok(E.shoot(near, 0, 0).y > E.shoot(far, 0, 0).y && E.sagOf(11) > E.sagOf(0), 'a farther round sags more');
    let missCentre = 0;
    for (let l = 0; l < E.LEVELS; l++) {
      const s = E.newRound(l, 9, 1);
      for (let k = 0; k < 10; k++) { const a = E.shoot(s, s.plan.tx[k], s.plan.ty[k]); if (a.score < 11) missCentre++; }
    }
    ok(missCentre > 60, 'pointing straight at the target does not hit the middle on the far rounds (' + missCentre + ' of 120 arrows short of a bullseye)');
    const clampS = E.newRound(0, 1, 1), cl = E.shoot(clampS, 99, -99);
    ok(Math.abs(cl.ax) <= E.viewOf(0) + 1e-9 && Math.abs(cl.ay) <= E.viewOf(0) + 1e-9, 'the aim cannot leave the view');

    // ---- the bot: choose a score for each arrow, aim for it with the engine's own physics
    const offsetFor = (score, ang) => {
      // the arrow must land this far from the middle for this ring; the bull is the dead centre
      const dist = score === 11 ? 0 : score === 0 ? 1.3 : score === 10 ? 0.075 : (10 - score) * E.RING_W + E.RING_W / 2;
      return [Math.cos(ang) * dist, Math.sin(ang) * dist];
    };
    function playPlan(l, seed, players, picks) {
      const s = E.newRound(l, seed, players);
      let i = 0;
      while (!E.done(s)) {
        const want = picks[i % picks.length], o = offsetFor(want, 0.7 + i * 1.3), a = E.aimFor(s, o[0], o[1]);
        const h = E.shoot(s, a.x, a.y);
        if (h.score !== want) return { s, bad: [l, seed, i, want, h.score, a.x, a.y] };
        i++;
      }
      return { s, bad: null };
    }
    let exact = 0, tried = 0, firstBad = '';
    for (let l = 0; l < E.LEVELS; l++) for (let seed = 1; seed <= 6; seed++) for (const picks of [[11], [10, 9, 8, 7, 6, 5, 4, 3, 2, 1], [0], [6, 11, 3, 0, 10, 1, 8, 5, 11, 2]]) {
      tried++;
      const r = playPlan(l, seed, 1, picks);
      if (!r.bad) {
        const want = r.s.shots.reduce((a, h, k) => a + picks[k % picks.length], 0);
        if (E.totals(r.s)[0] === want) exact++; else firstBad = firstBad || 'sum ' + l + '/' + seed;
      } else firstBad = firstBad || r.bad.join(',');
    }
    ok(tried === 12 * 6 * 4 && exact === tried, 'the bot hits every chosen ring and the total is the sum of what it chose (' + exact + '/' + tried + ' rounds' + (firstBad ? ', first miss ' + firstBad : '') + ')');
    const perfect = playPlan(11, 4, 1, [11]).s;
    ok(E.totals(perfect)[0] === 110 && E.stars(110) === 3 && perfect.shots.every((h) => h.bull), 'ten bullseyes on the hardest round give 110 and three stars');
    ok(perfect.shots.every((h) => Math.abs(h.ax) < E.viewOf(11) && Math.abs(h.ay) < E.viewOf(11)), 'even the hardest round is aimable inside the view');
    ok(E.stars(54) === 0 && E.stars(55) === 1 && E.stars(74) === 1 && E.stars(75) === 2 && E.stars(89) === 2 && E.stars(90) === 3, 'stars start at 55, 75 and 90');
    let starsReach = true;
    for (let l = 0; l < E.LEVELS; l++) for (const [pick, st] of [[6, 1], [8, 2], [9, 3]]) starsReach = starsReach && E.stars(E.totals(playPlan(l, 2, 1, [pick]).s)[0]) >= st;
    ok(starsReach, 'every round can be finished with one, two and three stars by the real rules');

    // ---- a moving target slides to a new place per arrow and arrows move with it
    const mv = E.newRound(10, 3, 1);
    ok(new Set(mv.plan.tx).size > 3 && new Set(mv.plan.ty).size > 3, 'a moving round puts the target in different places');
    const stat = E.newRound(0, 3, 1);
    ok(stat.plan.tx.every((x) => x === 0) && stat.plan.ty.every((y) => y === 0), 'the first round keeps the target still');
    const one = E.shoot(mv, E.aimFor(mv, 0.05, 0.02).x, E.aimFor(mv, 0.05, 0.02).y);
    ok(Math.abs(one.rx - 0.05) < 1e-9 && Math.abs(one.ry - 0.02) < 1e-9 && Math.abs(one.x - mv.plan.tx[0] - one.rx) < 1e-9, 'a stuck arrow is kept relative to its target');

    // ---- two players
    const two = E.newRound(3, 8, 2);
    const order = [];
    while (!E.done(two)) { const t = E.turn(two); order.push(t.p + ':' + t.k); const a = E.aimFor(two, 0, 0); E.shoot(two, a.x, a.y); }
    ok(order.length === 20 && order.slice(0, 4).join(' ') === '0:0 1:0 0:1 1:1' && order[19] === '1:9', 'two players alternate, ten arrows each, the same wind and target per arrow number');
    ok(two.shots[0].k === two.shots[1].k && E.totals(two).length === 2 && E.totals(two)[0] + E.totals(two)[1] === two.shots.reduce((a, h) => a + h.score, 0), 'both players shoot at the same plan and totals are per player');
    ok(E.shoot(two, 0, 0) === null && E.done(two), 'a finished round takes no more arrows');
    const solo = E.newRound(3, 8, 1);
    ok(E.totals(solo).length === 1 && E.turn(solo).p === 0, 'one player has one total');

    // ---- replay from the saved aims
    const g = E.newRound(5, 11, 2);
    for (let i = 0; i < 7; i++) E.shoot(g, Math.sin(i) * 0.4, Math.cos(i) * 0.4);
    const aimsSaved = g.shots.map((h) => [h.ax, h.ay]);
    const back = E.replay(5, 11, 2, JSON.parse(JSON.stringify(aimsSaved)));
    ok(!!back && JSON.stringify(back.shots) === JSON.stringify(g.shots), 'a saved round replays to exactly the same arrows');
    ok(E.replay(99, 1, 1, []) === null && E.replay(1, 1, 1, [[NaN, 0]]) === null && E.replay(1, 1, 1, 'x') === null && E.replay(1, 1, 1, new Array(11).fill([0, 0])) === null, 'a damaged save is refused');

    // ---- progress
    let pr = E.freshProg();
    ok(E.validProg(pr) && E.unlocked(pr) === 0 && !E.allCleared(pr), 'a new player has only the first round');
    pr = E.progress(pr, 0, 60);
    ok(pr.best[0] === 60 && pr.stars[0] === 1 && pr.plays === 1 && E.unlocked(pr) === 1, 'one star opens the next round and counts the play');
    const worse = E.progress(pr, 0, 30);
    ok(worse.best[0] === 60 && worse.stars[0] === 1, 'a worse result keeps the best');
    ok(E.unlocked(E.progress(E.freshProg(), 0, 20)) === 0, 'no stars, no next round');
    let full = E.freshProg();
    for (let l = 0; l < E.LEVELS; l++) full = E.progress(full, l, 95);
    ok(E.allCleared(full) && E.unlocked(full) === 11 && E.validProg(full), 'clearing all twelve rounds is recognised');
    ok(!E.validProg(null) && !E.validProg({ best: [], stars: [], plays: 0 }) && !E.validProg({ best: new Array(12).fill(500), stars: new Array(12).fill(0), plays: 0 }) && !E.validProg(Object.assign(E.freshProg(), { plays: -1 })), 'a broken progress record is refused');
    ok(E.seedFor(E.freshProg(), 2) !== E.seedFor(pr, 2), 'a new play of a round gets a new seed');

    // ---- the page
    ok(/ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.clearSave/.test(html), 'a round in progress is saved and a finished one is not');
    ok(/function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html), 'a help, a first-visit tutorial and the keyboard');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/C\.icon\('gear'/.test(html) && /gear\.addEventListener\('click', options\)/.test(html) && /C\.ui\.segmented/.test(html), 'the player count is behind a gear');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html) && /touch-action: none/.test(html), 'the board fills the screen through the core\'s fit classes and takes the touch itself');
    ok(/pointerdown/.test(html) && /pointermove/.test(html) && /pointerup/.test(html) && /pointercancel/.test(html) && /setPointerCapture/.test(html), 'the sight is dragged with pointer events');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval|setTimeout\([^)]*\d{5,}/.test(html), 'no direct storage, history entries, outside resources, own clock or long timers');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');
    ok(/reduceMotion/.test(html), 'motion respects reduced motion');

    const ids = ['arc-win', 'arc-bull', 'arc-stars3', 'arc-journey'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /arc: 'archery'/.test(core), 'the four awards exist once and are unlocked by the page');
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
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^arc[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (arc…), none reuses a core key');
    const used = (html.match(/C\.t\('(arc[A-Z][A-Za-z0-9]*)'/g) || []).map((x) => x.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    const placeholders = strBlock.match(/\{[A-Za-z]+\}/g) || [];
    ok(placeholders.length > 0 && placeholders.every((x) => ['{n}', '{m}', '{name}'].indexOf(x) >= 0), 'strings carry only the placeholders the page fills');
    // each language keeps the placeholders of its English line
    const perLang = {};
    LOCALE_CODES.forEach((l) => { const m = strBlock.match(new RegExp('(?:^|\\n) {6}' + l + ': \\{\\n([\\s\\S]*?)\\n {6}\\}')); perLang[l] = m ? m[1] : ''; });
    let phSame = true;
    en.forEach((k) => {
      const grab = (l) => { const m = perLang[l].match(new RegExp('^ {8}' + k + ": '((?:[^'\\\\]|\\\\.)*)'", 'm')); return m ? (m[1].match(/\{[A-Za-z]+\}/g) || []).sort().join('') : null; };
      const base = grab('en'); if (base === null) phSame = false;
      LOCALE_CODES.forEach((l) => { if (grab(l) !== base) phSame = false; });
    });
    ok(phSame, 'every language keeps the placeholders of the English line');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((x) => x.id === 'archery');
    ok(!!gm && gm.people === 2 && gm.cat === 'skill' && gamesJson.filter((x) => x.id === 'archery').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under skill, for one or two people, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((x) => x.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/archery/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill|weapon|hunt)/i.test(JSON.stringify(gm) + (html.match(/\n {6}en: \{[\s\S]*?\n {6}\}/) || [''])[0]), 'the English texts carry no military or hunting wording');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (p, q) => { const P1 = lab(p), Q1 = lab(q); return Math.hypot(P1[0] - Q1[0], P1[1] - Q1[1], P1[2] - Q1[2]); };
    const others = gamesJson.filter((x) => x.id !== 'archery');
    const nearest = (set) => set.map((x) => [x.id, dE(x.color, gm.color)]).sort((a, b) => a[1] - b[1])[0];
    const same = nearest(others.filter((x) => x.cat === 'skill')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (skill: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Archery tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testArchery };
};
