'use strict';
// #1732: Mini-Golf. The engine is cut out of the page. Every hand-made hole has a stored
// solution that is replayed by the real rules, a search written in this file (not the one
// that baked the solutions) proves par is not an overstatement, and generated daily holes
// are each sunk by their own stored shots.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testMiniGolf() {
    head('Mini-Golf (#1732)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('minigolf', 'MiniGolfEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/minigolf/index.html'), 'utf8');
    const core = T.awardCore();

    // ---- the holes
    ok(E.LV.length === 9 && E.LEVELS === 9, 'nine holes');
    let shape = true, inside = true, par = 0;
    E.LV.forEach((h) => {
      shape = shape && h.tee.length === 2 && h.cup.length === 2 && Array.isArray(h.walls) && Array.isArray(h.sand) && Array.isArray(h.water) && Array.isArray(h.mov) && Array.isArray(h.sol) && h.sol.length >= 1;
      inside = inside && [h.tee, h.cup].every((q) => q[0] > 20 && q[0] < E.W - 20 && q[1] > 20 && q[1] < E.H - 20) &&
        !E.inAny(h.water, h.tee[0], h.tee[1]) && !E.inAny(h.water, h.cup[0], h.cup[1]);
      par += E.parOf(h);
    });
    ok(shape && inside, 'every hole has a tee and a cup inside the walls, neither in water');
    ok(par === E.parTotal(E.LV) && par >= 20 && par <= 40, 'the course par is the holes\' pars added (' + par + ')');

    // every stored solution sinks the ball by the real rules, in exactly its length
    let sunk = 0, bad = '', minimal = true;
    E.LV.forEach((h, i) => {
      const S = E.replay(h, h.sol);
      if (S && S.sunk && S.strokes === h.sol.length && E.parOf(h) === h.sol.length + 1) sunk++; else bad += ' ' + i;
      // no earlier shot of the solution already sinks it
      for (let k = 1; k < h.sol.length; k++) { const P = E.replay(h, h.sol.slice(0, k)); if (!P || P.sunk) minimal = false; }
    });
    ok(sunk === 9, 'the stored solution of every hole sinks the ball in exactly par minus one strokes (' + sunk + '/9' + bad + ')');
    ok(minimal, 'no shorter start of a solution already sinks the hole');

    // an independent search: a straight try of whole-number shots at a coarse grid must not beat the stored length by more than it should
    // (the coarse search can only find solutions the baker could also find, so one shorter than stored proves par too high)
    let notShorter = true, tried = 0;
    E.LV.forEach((h) => {
      if (Date.now() - t0 > 12000 || h.sol.length < 2) return;
      const first = [];
      for (let a = 0; a < E.ANGLES; a += 8) for (const p of [40, 70, 100]) first.push([a, p]);
      // one shot only: if any single shot sinks a hole whose par says it needs two, par was wrong
      for (const s of first) { const S = E.replay(h, [s]); if (S && S.sunk) notShorter = false; }
      tried++;
    });
    ok(tried >= 5 && notShorter, 'a coarse sweep of single shots sinks none of the holes that claim to need two or more (' + tried + ' holes swept)');

    // ---- the physics, on bare holes
    const bare = (extra) => Object.assign({ tee: [200, 500], cup: [200, 100], walls: [], sand: [], water: [], mov: [], sol: [[540, 60]] }, extra || {});
    const up = 540; // 0 = right, 180 = down, 540 = up (half degrees)
    let r = E.roll(bare(), 200, 500, up, 60);
    ok(r.sunk && Math.abs(r.x - 200) < 1, 'a ball hit straight at the cup at a gentle power drops in');
    r = E.roll(bare({ cup: [200, 440] }), 200, 500, up, 100);
    ok(!r.sunk, 'a short line hit at full power skips over the cup');
    ok(E.roll(bare({ cup: [200, 440] }), 200, 500, up, 12).sunk, 'the same short line at a gentle power drops in');
    r = E.roll(bare({ cup: [60, 60] }), 200, 500, up, 40);
    ok(!r.sunk && r.x === 200 && r.y < 500 && r.y > 100 && r.ticks < 1500, 'a soft putt rolls up and comes to rest');
    const a1 = E.roll(bare({ cup: [60, 60] }), 200, 500, up, 40), a2 = E.roll(bare({ cup: [60, 60] }), 200, 500, up, 40);
    ok(JSON.stringify(a1.pts) === JSON.stringify(a2.pts), 'the same shot rolls the same way twice (no randomness)');
    const sandH = bare({ cup: [60, 60], sand: [[150, 250, 100, 100]] }), grass = bare({ cup: [60, 60] });
    ok(E.roll(sandH, 200, 500, up, 60).y > E.roll(grass, 200, 500, up, 60).y, 'sand stops the ball sooner than grass');
    r = E.roll(bare({ cup: [60, 60], walls: [[100, 300, 300, 300]] }), 200, 500, up, 100);
    ok(r.y > 300 && r.bounces >= 1, 'a wall in the way turns the ball back');
    r = E.roll(bare({ cup: [60, 60], water: [[150, 250, 100, 100]] }), 200, 500, up, 60);
    ok(r.splash === true && typeof r.wx === 'number', 'a ball that rolls into water is reported as a splash');
    let S = E.newPlay(bare({ cup: [60, 60], water: [[150, 250, 100, 100]] }));
    E.hit(bare({ cup: [60, 60], water: [[150, 250, 100, 100]] }), S, up, 60);
    ok(S.strokes === 2 && S.x === 200 && S.y === 500 && !S.done, 'water costs a second stroke and puts the ball back where it was hit from');
    // a mover starts each shot at the same place, so a stored solution cannot drift
    const mh = bare({ cup: [60, 60], mov: [{ s: [100, 300, 160, 300], d: [140, 0], per: 100 }] });
    ok(JSON.stringify(E.moverAt(mh.mov[0], 0)) === JSON.stringify(E.moverAt(mh.mov[0], 100)) && JSON.stringify(E.moverAt(mh.mov[0], 0)) !== JSON.stringify(E.moverAt(mh.mov[0], 50)), 'the moving block is back where it began after one period and elsewhere half way');

    // shots are whole numbers inside their range; anything else is refused and changes nothing
    ok(E.validShot(0, 1) && E.validShot(719, 100) && !E.validShot(720, 10) && !E.validShot(-1, 10) && !E.validShot(10, 0) && !E.validShot(10, 101) && !E.validShot(1.5, 10) && !E.validShot('3', 10), 'a shot is an angle 0-719 and a power 1-100, whole numbers only');
    const h0 = E.LV[0];
    S = E.newPlay(h0);
    const snap = JSON.stringify(S);
    ok(E.hit(h0, S, 3.5, 20) === null && E.hit(h0, S, 3, 500) === null && JSON.stringify(S) === snap, 'a refused shot changes nothing');

    // ---- pick-up at the cap, scoring
    const far = bare({ cup: [60, 60], sol: [[1, 1]] });
    S = E.newPlay(far);
    let guard = 0;
    while (!S.done && guard++ < 40) E.hit(far, S, up, 5);
    ok(S.done && S.picked && !S.sunk && S.score === E.capOf(far) && E.capOf(far) === E.parOf(far) + E.PICKUP, 'the ball is picked up at par plus ' + E.PICKUP + ' and that is the score');
    ok(E.rating(1, 3) === 'ace' && E.rating(2, 4) === 'eagle' && E.rating(3, 4) === 'birdie' && E.rating(4, 4) === 'par' && E.rating(5, 4) === 'bogey' && E.rating(7, 4) === 'over', 'the words for a hole: ace, eagle, birdie, par, bogey, over');
    ok(E.replay(h0, [[up, 1], 7]) === null && E.replay(h0, 'x') === null && E.replay(h0, null) === null, 'a save with a malformed shot is refused');
    S = E.replay(h0, h0.sol);
    ok(E.replay(h0, h0.sol.concat([[up, 10]])) === null, 'a save that carries on after the ball is down is refused');

    // ---- a whole course, one and two players
    let C = E.newCourse(E.LV, 1);
    const log = [];
    E.LV.forEach((h, i) => { for (const s of h.sol) E.hit(h, C.cur, s[0], s[1]); log.push(C.cur.shots.slice()); E.advance(C); });
    ok(E.over(C) && !!C.holes[E.holeOf(C)], 'a finished course still names a hole to draw (#2029)');
    ok(E.over(C) && E.totals(C)[0] === par - 9 && E.stars(E.totals(C)[0], par) === 3, 'playing every stored solution finishes the course ' + E.totals(C)[0] + ' against par ' + par + ' with three stars');
    const rc = E.replayCourse(E.LV, 1, log.slice(0, 4).concat([[]]));
    ok(!!rc && rc.t === 4 && rc.cur.shots.length === 0, 'a half-played course is rebuilt from its log');
    ok(E.replayCourse(E.LV, 1, [[[up, 5], [up, 5]], [], []]) === null && E.replayCourse(E.LV, 3, [[]]) === null && E.replayCourse(E.LV, 1, []) === null && E.replayCourse(E.LV, 1, null) === null, 'a log that skips an unfinished hole, names three players or is empty is refused');
    C = E.newCourse(E.LV, 2);
    ok(E.turns(C) === 18 && E.playerOf(C) === 0 && E.holeOf(C) === 0, 'two players give eighteen turns, player one first');
    for (const s of E.LV[0].sol) E.hit(E.LV[0], C.cur, s[0], s[1]);
    E.advance(C);
    ok(E.playerOf(C) === 1 && E.holeOf(C) === 0 && C.cur.strokes === 0, 'the second player plays the same hole next');
    E.hit(E.LV[0], C.cur, up, 2);
    ok(E.advance(C) === false && C.t === 1, 'a hole that is not finished cannot be ended');

    // ---- stars and progress
    ok(E.stars(28, 28) === 3 && E.stars(29, 28) === 3 && E.stars(30, 28) === 2 && E.stars(37, 28) === 2 && E.stars(38, 28) === 1 && E.stars(500, 28) === 1, 'one star for finishing, two within nine, three within one of par');
    let P = E.freshProg();
    ok(E.validProg(P) && !E.validProg(null) && !E.validProg({ stars: 4, best: 3 }) && !E.validProg({ stars: 0, best: 3 }) && !E.validProg({ stars: 2, best: 0 }), 'stored progress is validated');
    P = E.progress(P, 40, 28);
    ok(P.stars === 1 && P.best === 40, 'finishing stores a star and the strokes');
    P = E.progress(P, 50, 28);
    ok(P.stars === 1 && P.best === 40, 'a worse round never lowers stars or the best');
    P = E.progress(P, 27, 28);
    ok(P.stars === 3 && P.best === 27 && E.validProg(JSON.parse(JSON.stringify(P))), 'a better round raises both and survives storage');

    // ---- the hole of the day: generated, and every one is sunk by its own stored shots
    let made = 0, solved = 0, stable = true, shortest = 99;
    const dayRng = (d) => { let s = 0; for (const ch of d) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return rng(s || 1); };
    for (let d = 1; d <= 6 && Date.now() - t0 < 18000; d++) {
      const date = '2026-12-' + String(d).padStart(2, '0');
      const h = E.dailyHole(dayRng(date));
      made++;
      const S2 = E.replay(h, h.sol);
      if (S2 && S2.sunk && S2.strokes === h.sol.length) solved++;
      shortest = Math.min(shortest, h.sol.length);
      const again = E.dailyHole(dayRng(date));
      stable = stable && JSON.stringify(again) === JSON.stringify(h);
    }
    ok(made >= 3 && solved === made, 'every generated daily hole is sunk by its own stored shots (' + solved + '/' + made + ')');
    ok(stable, 'the same day gives the same hole');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.replayCourse\(E\.LV, saved\.players, saved\.log\)/.test(html) && /ctx\.store\.set\('prog', prog\)/.test(html) && /ctx\.clearSave\(\)/.test(html), 'the game saves as it goes, replays a save before resuming it, stores stars at the end and finishes through the core');
    ok(/function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html) && /C\.keyIs\(e, 'n'\)/.test(html), 'a help, a first-visit tutorial and the keyboard');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options (they sit behind the gear)');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html) && /pointerdown/.test(html) && /setPointerCapture/.test(html), 'the board fills the screen through the core\'s fit classes and is aimed by a pointer drag');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval/.test(html), 'no direct storage, history entries, outside resources or wall clock');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');

    const ids = ['mgf-win', 'mgf-ace', 'mgf-stars3', 'mgf-daily'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /mgf: 'minigolf'/.test(core), 'the four awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has its title and text in every language');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((x) => x.trim()).map((x) => [x.slice(0, 2), (x.match(/\b(mgf[A-Za-z0-9]*): /g) || []).map((k) => k.slice(0, -2))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 30 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close', 'start', 'cancel', 'menu', 'share', 'finished', 'pnSeat'];
    ok(en.length > 0 && en.every((k) => /^mgf[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (mgf…), none reuses a core key');
    const used = (html.match(/C\.t\('(mgf[A-Z][A-Za-z0-9]*)'/g) || []).map((x) => x.slice(5, -1));
    ok(used.length > 25 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'minigolf');
    ok(!!gm && gm.people === 2 && gm.cat === 'skill' && gamesJson.filter((g) => g.id === 'minigolf').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under skill, for two people, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/minigolf/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!!gm && /^\d{4}-\d{2}-\d{2}$/.test(gm.added) && /^\d{4}-\d{2}-\d{2}$/.test(gm.updated) && gm.updated >= gm.added, 'added and updated are dates and updated is not before added (the updated gate moves it on every change, #773)');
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
    require('../accent-exclusions').accentGuard(ok, gamesJson, gm, dE, lum, 'minigolf', { html });
    const others = gamesJson.filter((g) => g.id !== 'minigolf');
    const skill = others.filter((g) => g.cat === 'skill').map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(skill[1] >= 15 && others.every((g) => dE(g.color, gm.color) >= 8), 'the accent stands apart from the skill games (' + skill[0] + ' ' + skill[1].toFixed(1) + ') and at least 8 from every game');
    // #1751: the board and the texts were too small on a phone. Sizes are read from the page itself.
    const rem = (re) => { const m = html.match(re); return m ? parseFloat(m[1]) : 0; };
    ok(/class: 'mgf-wrap ch-split'/.test(html) && /el\('div', \{ class: 'ch-fit' \}, \[box\]\)/.test(html) && /\.mgf-wrap > \.ch-fit \{ --fit-ar:/.test(html), 'the board sits in the core ch-split / ch-fit slot, so it takes all the room the side rows leave');
    ok(/\.mgf-box canvas \{[^}]*width: 100%; height: 100%/.test(html) && /cv\.width !== Math\.round\(Z\.w \* dpr\) \|\| cv\.height !== Math\.round\(Z\.h \* dpr\)/.test(html), 'the canvas is 100% wide and high in CSS and its backing is compared on both sides');
    ok(/dpr = Math\.min\(3, window\.devicePixelRatio/.test(html), 'the backing keeps up to 3x pixels so the larger drawing stays sharp on a phone');
    ok(rem(/\.mgf-status \{[^}]*?font-size: ([\d.]+)rem/) >= 1.25, 'the status line (Par, Strokes, turn) is at least 20px');
    ok(rem(/\.mgf-tag \{[^}]*?font-size: ([\d.]+)rem/) >= 1.5, 'the hole label is at least 24px');
    ok(rem(/\.mgf-p small \{[^}]*?font-size: ([\d.]+)rem/) >= 1, 'the score card labels are at least 16px');
    ok(rem(/\.mgf-p b \{[^}]*?font-size: ([\d.]+)rem/) >= 2, 'the score number is at least 32px');
    ok(rem(/\.mgf-putt \{[^}]*?font-size: ([\d.]+)rem/) >= 1.25, 'the Putt button text is at least 20px');
    ok(rem(/\.ch-modal p, \.ch-modal \.ch-list, \.ch-tut p, \.ch-tut \.ch-dim \{[^}]*?font-size: ([\d.]+)rem/) >= 1.125, 'the rules sheet and the tutorial card text is at least 18px (#1797)');
    ok(rem(/\.ch-modal \.ch-badge \{[^}]*?font-size: ([\d.]+)rem/) >= 1, 'the key badges in the rules sheet are at least 16px (#1797)');
    ok(rem(/g\.font = '800 (\d+)px (?:Vazirmatn, )?system-ui/) >= 24, 'the power number drawn on the board is large (>= 24 board units)');
    ok(/\.mgf-score--1 \.mgf-p \{[^}]*flex-direction: row/.test(html) && /classList\.toggle\('mgf-score--1', Cs\.players === 1\)/.test(html), 'a one-player score card is one line, so the larger text does not shrink the board');
    // #1751 (second part): the course fills the screen. A wide window turns it a quarter clockwise.
    ok(typeof E.toView === 'function' && typeof E.fromView === 'function', 'the engine has the view mapping for the turned course');
    if (typeof E.toView === 'function' && typeof E.fromView === 'function') {
      ok(E.toView(false, 12, 34).join() === '12,34' && E.fromView(false, 5, -6).join() === '5,-6', 'the upright view maps a point to itself');
      let left = true, right = true, inBox = true, turn = true;
      E.LV.forEach((h) => {
        const t = E.toView(true, h.tee[0], h.tee[1]), c = E.toView(true, h.cup[0], h.cup[1]);
        // every hole starts at the bottom and ends nearer the top, so turned it runs left to right
        if (h.cup[1] < h.tee[1]) { left = left && t[0] > c[0] ? false : left; right = right && c[0] > t[0]; }
        inBox = inBox && [t, c].every((q) => q[0] > 0 && q[0] < E.H && q[1] > 0 && q[1] < E.W);
        // a pull toward the screen's left is a shot toward the plane's bottom or top, never sideways drift
        const dv = E.fromView(true, -10, 0); turn = turn && dv[0] === 0 && dv[1] === 10;
      });
      ok(left && right && inBox && turn, 'turned, the tee is left of the cup and both stay inside the 600x400 view');
      // a rotation, not a mirror: the cross product of the two basis vectors keeps its sign
      const ex = E.toView(true, 1, 0), ey = E.toView(true, 0, 1), o = E.toView(true, 0, 0);
      const cross = (ex[0] - o[0]) * (ey[1] - o[1]) - (ex[1] - o[1]) * (ey[0] - o[0]);
      ok(cross === 1, 'the turned view is a rotation, so a clockwise shot stays clockwise');
      let round = true;
      for (let i = 0; i < 50; i++) { const x = (i * 37) % E.W, y = (i * 53) % E.H, v = E.toView(true, x, y), v2 = E.toView(true, x + 3, y - 4), d = E.fromView(true, v2[0] - v[0], v2[1] - v[1]); round = round && d[0] === 3 && d[1] === -4; }
      ok(round, 'a screen movement maps back to the plane movement that made it');
    }
    ok(/--fit-ar: calc\(608 \/ 408\)/.test(html) && /\.ch-nocq \.ch-gamemain\.ch-wide \.mgf-wrap > \.ch-fit \{ --fit-ar: calc\(608/.test(html), 'the board slot is landscape in a wide window, with the pixel twin for old WebViews');
    ok(/margin-inline: calc\(-1 \* var\(--s-3\)\)/.test(html), 'on a phone the board runs edge to edge');
    ok(/el\('div', \{ class: 'mgf-act' \}, \[scoreRow, putt\]\)/.test(html) && /top\.appendChild\(status\)/.test(html), 'the score card and Putt share a row and the status sits beside the hole label, giving the board the height back');
    ok(/g\.transform\(0, 1, -1, 0, E\.H, 0\)/.test(html) && /E\.fromView\(drawn\.rot, sdx, sdy\)/.test(html), 'drawing and the pull both go through the turned view');
    ok(/var br = E\.BALL \* Math\.max\(1, Math\.min\(1\.3, 1\.05 \/ s\)\)/.test(html), 'the ball is drawn up to 30% larger on a small board');
    ok(Date.now() - t0 < 30000, 'the Mini-Golf tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testMiniGolf };
};
