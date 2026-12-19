'use strict';
// #1732: Cricket. The engine is cut out of the page. A bot written here (not part of the game) plays
// every level with exact timing and has to win it with three stars, so no level asks for more than
// a perfectly timed tap; bots that tap at a fixed moment, or never, have to fall short of the first
// star, so no level plays itself.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testCricket() {
    head('Cricket (#1732)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('cricket', 'CricketEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/cricket/index.html'), 'utf8');
    const core = T.awardCore();

    const mk = (l) => E.create(l, E.schedule(l, E.levelRng(l)));
    // plays an innings. plan(S, ball, field) -> { sector, loft, at } (at: the ball's own clock) or null to leave it
    const play = (l, plan) => {
      const S = mk(l);
      let guard = 0, cur = null;
      while (!S.done && guard++ < 60 * 400) {
        const b = E.ballOf(S), f = E.fieldOf(S);
        if (S.ph === 0 && !cur) cur = plan(S, b, f);
        if (S.ph === 1 && cur && S.bt >= cur.at - 1e-9) { E.swing(S, cur.sector, cur.loft); cur = null; }
        const i = S.idx; E.step(S, E.DT);
        if (S.idx !== i) cur = null;
      }
      return S;
    };
    // exact timing, sector chosen by the rules: nearest open side, lifted when it is open
    const ace = (S, b, f) => {
      const c = []; for (let s = 0; s < E.SECTORS; s++) c.push([Math.abs(s - b.nat) + (f[s] ? 3 : 0), s]);
      c.sort((x, y) => x[0] - y[0]);
      const sector = c[0][1];
      return { sector, loft: !f[sector], at: E.RUN + b.flight };
    };

    // ---- the levels
    ok(E.LEVELS === 12 && E.BALLS === 36 && E.WICKETS === 3, 'twelve levels of six overs, thirty-six balls and three wickets');
    let ramp = true;
    for (let l = 1; l < E.LEVELS; l++) {
      const a = E.params(l - 1), b = E.params(l);
      ramp = ramp && b.target > a.target && b.flight < a.flight && b.tricky > a.tricky && b.cover >= a.cover && b.swing >= a.swing;
    }
    ok(ramp, 'each level has a higher target, a quicker ball, more awkward balls and no fewer fielders than the one before');
    ok(E.params(-3).target === E.params(0).target && E.params(99).target === E.params(11).target, 'a level out of range is clamped, not invented');
    let stars = true;
    for (let l = 0; l < E.LEVELS; l++) {
      const s = E.starRuns(l);
      stars = stars && s[0] === E.params(l).target && s[1] > s[0] && s[2] > s[1] && E.starsFor(l, s[0] - 1) === 0 && E.starsFor(l, s[0]) === 1
        && E.starsFor(l, s[1]) === 2 && E.starsFor(l, s[1] - 1) === 1 && E.starsFor(l, s[2]) === 3 && E.starsFor(l, s[2] - 1) === 2;
    }
    ok(stars, 'one star for the target, two for a quarter more, three for half more');

    // ---- the schedule
    const a0 = E.schedule(4, E.levelRng(4)), a1 = E.schedule(4, E.levelRng(4)), b0 = E.schedule(5, E.levelRng(5));
    ok(JSON.stringify(a0) === JSON.stringify(a1) && JSON.stringify(a0) !== JSON.stringify(b0), 'a level is the same innings every time and differs from its neighbours');
    let shape = true, kinds = {};
    for (let l = 0; l < E.LEVELS; l++) {
      const s = E.schedule(l, E.levelRng(l)), p = E.params(l);
      shape = shape && s.balls.length === 36 && s.fields.length === 6 && s.fields.every((f) => f.length === E.SECTORS && f.filter(Boolean).length === p.cover);
      s.balls.forEach((b) => {
        kinds[b.kind] = (kinds[b.kind] || 0) + 1;
        shape = shape && b.flight > 0.3 && b.flight < 1.5 && b.line >= -1 && b.line <= 1 && b.nat >= 0 && b.nat < E.SECTORS && b.stumps === (b.kind !== 'wide');
      });
    }
    ok(shape, 'every level has 36 balls and six fields with the level\'s number of fielders, each ball in range');
    ok(['wide', 'short', 'yorker', 'full', 'good'].every((k) => kinds[k] > 5), 'all five kinds of ball are bowled (' + JSON.stringify(kinds) + ')');

    // ---- the rules of one ball
    const ball = (kind) => ({ kind, flight: 1, line: 0, swing: 0, bounce: 0.65, stumps: kind !== 'wide', nat: 2 });
    const open = [false, false, false, false, false], shut = [true, true, true, true, true];
    const R = (kind, off, sector, loft, field) => E.resolve(ball(kind), { off, sector, loft }, field).ch;
    ok(R('good', 0, 2, false, open) === '4' && R('good', 0, 2, true, open) === '6' && R('good', 0, 2, false, shut) === '2' && R('good', 0, 2, true, shut) === '4',
      'a perfect shot on a good ball: four along the ground, six in the air, two and four against a covered side');
    ok(R('good', 0.07, 2, false, open) === '2' && R('good', 0.07, 2, true, open) === '4' && R('good', 0.07, 2, false, shut) === '1' && R('good', 0.07, 2, true, shut) === 'C',
      'a good shot: two or four on an open side, one on the ground and a catch in the air against a covered one');
    ok(R('good', 0.12, 2, false, open) === '1' && R('good', 0.12, 2, false, shut) === '.' && R('good', 0.12, 2, true, open) === '2' && R('good', 0.12, 2, true, shut) === 'C',
      'a late edge: a single, nothing, or a catch if lifted');
    ok(R('good', 0.3, 2, false, open) === 'W' && R('wide', 0.3, 2, false, open) === '.' && E.resolve(ball('good'), null, open).ch === 'W' && E.resolve(ball('wide'), null, open).ch === '.',
      'a badly timed or missed ball bowls the batter on the stumps and is only a dot when it is wide');
    ok(R('wide', 0.1, 2, false, open) === 'C' && R('wide', 0.1, 2, true, open) === 'C', 'an edge at a wide is always caught');
    ok(E.resolve(ball('good'), { off: 0, sector: 2, loft: true }, open).runs === 6 && E.resolve(ball('good'), { off: 0.07, sector: 2, loft: true }, shut).out === true
      && E.resolve(ball('good'), { off: 0.07, sector: 2, loft: true }, shut).runs === 0, 'a catch scores nothing and is out');
    ok(E.power(E.PERFECT) === 3 && E.power(E.PERFECT + 0.001) === 2 && E.power(E.GOOD) === 2 && E.power(E.GOOD + 0.001) === 1 && E.power(E.EDGE) === 1 && E.power(E.EDGE + 0.001) === 0,
      'the timing windows are exactly perfect, good, edge, miss');

    // ---- winnable by exact timing, and not by luck
    let allThree = true, notes = [], sixes = 0;
    for (let l = 0; l < E.LEVELS; l++) {
      const S = play(l, ace);
      const good = S.done && E.starsFor(l, S.runs) === 3 && S.wkts < E.WICKETS && S.res.length === 36;
      if (!good) notes.push(l + ':' + S.runs + '/' + S.wkts);
      allThree = allThree && good; sixes = Math.max(sixes, S.sixes);
    }
    ok(allThree, 'a bot with exact timing earns three stars and keeps its wickets on every level' + (notes.length ? ' (' + notes.join(' ') + ')' : ''));
    ok(sixes >= 3, 'three sixes in one innings are reachable (the best has ' + sixes + ')');
    let nothing = true;
    for (let l = 0; l < E.LEVELS; l++) { const S = play(l, () => null); nothing = nothing && S.done && S.runs === 0 && E.starsFor(l, S.runs) === 0 && S.wkts === E.WICKETS && S.res.length <= 36; }
    ok(nothing, 'a player who never taps scores nothing and is out in three balls on the stumps, on every level');
    // a tap at a fixed moment of the ball's clock, whatever the ball does: scanned in 0.05 s steps
    let blindMax = 0, blindOver = [], runs = 0;
    for (const loft of [false, true]) {
      for (let l = 0; l < E.LEVELS; l++) {
        const need = E.starRuns(l)[0];
        for (let at = 0.4; at <= 1.4 + 1e-9; at += 0.05) {
          const S = play(l, (St, b, f) => ({ sector: loft ? ace(St, b, f).sector : b.nat, loft: loft && !f[ace(St, b, f).sector], at: E.RUN + at }));
          runs++; blindMax = Math.max(blindMax, S.runs / need);
          if (S.runs >= need) blindOver.push(l + '@' + at.toFixed(2) + ':' + S.runs + '/' + need);
        }
      }
    }
    ok(runs === 2 * 12 * 21 && blindOver.length === 0, 'a tap at a fixed moment never reaches the first star on any level (' + runs + ' innings, the closest is ' + Math.round(blindMax * 100) + '% of the target)' + (blindOver.length ? ' ' + blindOver.join(' ') : ''));
    // an average player: timing off by up to 0.09 s either way, sensible aim. On the last level it
    // averages well short of the first star and clears it in fewer than half of its innings.
    const avgRnd = rng(11), avgRuns = [];
    for (let i = 0; i < 40; i++) avgRuns.push(play(11, (S, b, f) => { const a = ace(S, b, f); return Object.assign(a, { at: a.at + (avgRnd() * 2 - 1) * 0.09 }); }).runs);
    const avgMean = avgRuns.reduce((x, y) => x + y, 0) / avgRuns.length, need12 = E.starRuns(11)[0];
    ok(avgMean < need12 && avgRuns.filter((r) => r >= need12).length < 20, 'a player 0.09 s out either way averages ' + Math.round(avgMean) + ' of ' + need12 + ' on the last level and clears it in ' + avgRuns.filter((r) => r >= need12).length + ' of 40 innings');

    // ---- the innings
    const S1 = play(3, ace);
    ok(S1.res.length === 36 && S1.runs === [...S1.res].reduce((a, c) => a + (/[1246]/.test(c) ? +c : 0), 0), 'the runs are the sum of the log');
    ok(S1.sixes === [...S1.res].filter((c) => c === '6').length && S1.fours === [...S1.res].filter((c) => c === '4').length, 'sixes and fours are counted from the log');
    const bestRun = (() => { let r = 0, b = 0; for (const c of S1.res) { r = (c === 'W' || c === 'C') ? 0 : r + (c === '.' ? 0 : +c); b = Math.max(b, r); } return b; })();
    ok(S1.best === bestRun, 'the best partnership counts runs between wickets');
    const out3 = play(2, (S, b) => (S.idx < 3 ? null : ace(S, b, E.fieldOf(S))));
    ok(out3.done && out3.wkts === 3 && out3.res.length < 36 && out3.finishing === true, 'the third wicket ends the innings early');
    ok(E.overOf(mk(0)) === 1 && E.ballsLeft(mk(0)) === 36 && E.ballsLeft(S1) === 0, 'over and balls left follow the log');
    // the same innings on a slow frame and a fast one
    const run2 = (dt) => { const S = mk(3); let acc = 0, g = 0, cur = null; while (!S.done && g++ < 200000) { const b = E.ballOf(S); if (S.ph === 0 && !cur) cur = ace(S, b, E.fieldOf(S)); if (S.ph === 1 && cur && S.bt >= cur.at) { E.swing(S, cur.sector, cur.loft, cur.at); cur = null; } const i = S.idx; acc = E.advance(S, acc, dt); if (S.idx !== i) cur = null; } return S; };
    const sl = run2(0.1), fa = run2(1 / 144);
    ok(sl.done && fa.done && sl.runs === fa.runs && sl.res === fa.res, 'a slow frame rate and a fast one play the same innings');
    // a swipe in progress keeps the ball open a little longer
    const H = mk(0); while (H.ph !== 1) E.step(H, E.DT);
    const reach = E.RUN + E.ballOf(H).flight; H.hold = true;
    while (H.bt < reach + E.GRACE + 0.1) E.step(H, E.DT);
    ok(H.ph === 1 && E.swing(H, 2, true, reach) !== null, 'a ball with a finger still down is not settled yet, and the tap counts from when it landed');

    // ---- the daily
    const dr = rng(5);
    const dl = Array.from({ length: 200 }, () => E.dailyLevel(dr));
    ok(Math.min.apply(null, dl) >= 3 && Math.max.apply(null, dl) <= 8 && new Set(dl).size === 6, 'the daily innings is a middle level, four to nine');

    // ---- saving
    const mid = mk(4); let n = 0, cur = null;
    while (!mid.done && mid.res.length < 14 && n++ < 100000) { const b = E.ballOf(mid); if (mid.ph === 0 && !cur) cur = ace(mid, b, E.fieldOf(mid)); if (mid.ph === 1 && cur && mid.bt >= cur.at) { E.swing(mid, cur.sector, cur.loft); cur = null; } const i = mid.idx; E.step(mid, E.DT); if (mid.idx !== i) cur = null; }
    const sched = E.schedule(4, E.levelRng(4));
    const save = JSON.parse(JSON.stringify(E.serialize(mid)));
    const back = E.restore(save, 4, sched);
    ok(!!back && back.res === mid.res && back.runs === mid.runs && back.wkts === mid.wkts && back.sixes === mid.sixes && back.best === mid.best && back.idx === mid.res.length && back.ph === 0,
      'a save brings back the log, the score, the wickets and the next ball');
    const bad = (mut) => { const s = JSON.parse(JSON.stringify(save)); mut(s); return E.restore(s, 4, sched) === null; };
    const wideAt = sched.balls.findIndex((b, k) => !b.stumps && k < 30);
    ok(bad((s) => { s.v = 2; }) && bad((s) => { s.res += 'x'; }) && bad((s) => { s.res = 5; }) && bad((s) => { s.res = '.'.repeat(36); }) && bad((s) => { s.res = 'WWW.'; })
      && bad((s) => { s.res = '.'.repeat(wideAt) + 'W'; }) && bad((s) => { s.level = 3; }) && E.restore(null, 4, sched) === null && E.restore('x', 4, sched) === null,
      'a save with a bad log, a wicket on a wide, play after the third wicket, a full innings or a foreign version is refused');

    // ---- progress
    let P = E.freshProg();
    ok(E.validProg(P) && !E.validProg({ best: [1] }) && !E.validProg(null) && !E.validProg({ best: new Array(12).fill(4) }) && !E.validProg({ best: new Array(12).fill(0.5) }) && E.unlocked(P) === 0 && !E.allCleared(P), 'a fresh record is valid, opens level one and is not complete');
    P = E.progress(P, 0, 2);
    ok(P.best[0] === 2 && E.unlocked(P) === 1, 'finishing a level stores its stars and opens the next');
    P = E.progress(P, 0, 1);
    ok(P.best[0] === 2, 'stars never go down');
    let Q = P;
    for (let l = 0; l < E.LEVELS; l++) Q = E.progress(Q, l, 1);
    ok(E.allCleared(Q) && E.unlocked(Q) === E.LEVELS - 1 && P.best[1] === 0 && E.validProg(JSON.parse(JSON.stringify(Q))), 'all twelve cleared completes the journey; the earlier value is untouched and survives storage');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.restore\(/.test(html) && /ctx\.store\.set\('progress', prog\)/.test(html) && /ctx\.clearSave\(\)/.test(html), 'the game saves as it goes, checks a save before using it, keeps progress and clears the save at the end');
    ok(/function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html) && /ArrowLeft/.test(html) && /ArrowUp/.test(html), 'a help, a first-visit tutorial and the arrow keys');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 100 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    const gear = (html.match(/function showSettings\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(/C\.icon\('gear', 20\)/.test(html) && /segmented/.test(gear) && /crkDuo/.test(gear), 'the two-player mode lives behind the gear');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html) && /min-aspect-ratio: 5 \/ 4/.test(html) && /ch-nocq/.test(html), 'the ground fills the screen through the core layout, with its fallback');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval/.test(html), 'no direct storage, history entries, outside resources or own clock');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html) && /document\.querySelector\('\.ch-scrim'\)/.test(html), 'the innings pauses with the app and behind any dialog');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');
    ok(/touch-action: none/.test(html) && /pointerdown/.test(html) && /pointerup/.test(html) && /pointercancel/.test(html), 'a tap or swipe is not taken for a scroll');
    ok(/C\.ui\.reduceMotion\(\)/.test(html), 'the sparks respect reduced motion');

    const ids = ['crk-win', 'crk-stars3', 'crk-sixes', 'crk-journey'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /crk: 'cricket'/.test(core),
      'the four awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has a title and a description in every language');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((x) => x.trim()).map((x) => [x.slice(0, 2), (x.match(/^ {8}([A-Za-z0-9]+): /gm) || []).map((k) => k.trim().slice(0, -1))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 25 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close', 'cancel', 'ok', 'level', 'levels', 'stars'];
    ok(en.length > 0 && en.every((k) => /^crk[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (crk…), none reuses a core key');
    const used = (html.match(/C\.t\('(crk[A-Z][A-Za-z0-9]*)'/g) || []).map((x) => x.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');
    const coreText = fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8');
    const coreUsed = [...new Set((html.match(/C\.t\('([a-zA-Z0-9]+)'/g) || []).map((x) => x.slice(5, -1)).filter((k) => !/^crk[A-Z]/.test(k)))];
    ok(coreUsed.length > 3 && coreUsed.every((k) => new RegExp('\\b' + k + ': \'').test(coreText)), 'the core keys the page uses exist in the core (' + coreUsed.join(' ') + ')');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'cricket');
    ok(!!gm && gm.people === 1 && gm.cat === 'skill' && gamesJson.filter((g) => g.id === 'cricket').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under skill games, for one person, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && ['fa', 'en', 'zh', 'ru'].every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/cricket/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill)/i.test(JSON.stringify(gm) + (html.match(/\n {6}en: \{[\s\S]*?\n {6}\}/) || [''])[0]), 'the English texts carry no military wording');
    const store = fs.readFileSync(path.join(T.ROOT, 'fastlane/metadata/android/en-US/full_description.txt'), 'utf8');
    ok(/^\* Cricket — /m.test(store) && /\| Cricket \|/.test(fs.readFileSync(path.join(T.ROOT, 'GAMES.md'), 'utf8')), 'the store text and GAMES.md list the game');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (p, q) => { const P1 = lab(p), Q1 = lab(q); return Math.hypot(P1[0] - Q1[0], P1[1] - Q1[1], P1[2] - Q1[2]); };
    const others = gamesJson.filter((g) => g.id !== 'cricket');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'skill')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (skill: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Cricket tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testCricket };
};
