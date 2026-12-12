'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;

  // #1562: the Royal Game of Ur, against a bot at three levels or two on one phone
  function testUr() {
    head('Ur (#1562)');
    const t0 = Date.now();
    const file = path.join(ROOT, 'www/games/ur/index.html');
    ok(fs.existsSync(file), 'the game page exists');
    if (!fs.existsSync(file)) return;
    const E = loadEngine('ur', 'UrEngineFactory');
    const html = fs.readFileSync(file, 'utf8');
    const core = T.awardCore();
    // a position: progress squares (1 to 14) for each side; the rest of the seven wait,
    // except `offA` / `offB` borne off
    const pos = (a, b, turn, roll, offA, offB) => {
      const S = E.newGame();
      [[0, a, offA || 0], [1, b, offB || 0]].forEach(([s, list, off]) => {
        S.b[s] = S.b[s].map(() => 0);
        list.forEach((k) => { S.b[s][k] = 1; });
        S.b[s][E.OFF] = off;
        S.b[s][0] = E.PIECES - list.length - off;
      });
      S.turn = turn || 0; S.roll = roll || 0; S.plies = 10; S.throws = 10;
      return S;
    };
    const kind = (S, k, r) => { const d = E.dest(S, k, r); return d ? d.kind + ':' + d.to : 'none'; };

    // the start and the dice
    const S0 = E.newGame();
    ok(E.PIECES === 7 && E.OFF === 15 && S0.b.every((r) => r[0] === 7 && r.slice(1).every((x) => x === 0)) && S0.turn === 0 && S0.roll === 0 && E.valid(S0),
      'each side starts with seven pieces waiting and the first player throws');
    const counts = [0, 0, 0, 0, 0];
    for (let m = 0; m < 16; m++) counts[E.count([0, 1, 2, 3].map((b) => (m >> b) & 1))]++;
    ok(counts.join() === '1,4,6,4,1' && counts.every((c, r) => Math.abs(E.PROB[r] - c / 16) < 1e-12), 'four dice give 0 to 4 with odds 1, 4, 6, 4, 1 in 16, and the bot uses those odds');
    const R = rng(1562), seen = [0, 0, 0, 0, 0];
    for (let k = 0; k < 16000; k++) seen[E.count(E.dice(R))]++;
    ok(seen.every((c, r) => Math.abs(c / 16000 - E.PROB[r]) < 0.015), 'thrown dice follow those odds (' + seen.join('/') + ' of 16000)');

    // moving, rosettes, passing
    const A = E.newGame();
    ok(E.setRoll(A, 2).passed === false && E.moves(A).join() === '0' && E.play(A, 0) && A.b[0][2] === 1 && A.b[0][0] === 6 && A.turn === 1 && A.roll === 0,
      'a 2 enters one piece on the second square and the turn passes');
    const A4 = E.newGame(); E.setRoll(A4, 4); const i4 = E.play(A4, 0);
    ok(i4.extra === true && A4.turn === 0 && A4.b[0][4] === 1, 'landing on the first rosette gives another throw');
    const z = E.newGame();
    ok(E.setRoll(z, 0).passed === true && z.turn === 1 && z.roll === 0 && E.valid(z), 'a throw of 0 passes the turn');
    ok(!E.play(E.newGame(), 0), 'nothing moves before the dice are thrown');
    const own = pos([2, 4], [], 0, 2);
    ok(kind(own, 2, 2) === 'none' && kind(own, 4, 2) === 'step:6' && kind(own, 0, 2) === 'none', 'a piece cannot land on a piece of its own side');
    const stuck = pos([14], [], 0, 0, 6);
    ok(E.setRoll(stuck, 2).passed === true && stuck.turn === 1 && E.valid(stuck), 'with no legal move the turn passes');

    // the shared lane: capture, and the safe central rosette
    const cap = pos([6], [9], 0, 3);
    ok(kind(cap, 6, 3) === 'capture:9', 'landing on an enemy piece in the shared lane captures it');
    E.play(cap, 6);
    ok(cap.b[1][9] === 0 && cap.b[1][0] === 7 && cap.b[0][9] === 1 && cap.turn === 1 && cap.sent[0] === 1 && E.valid(cap), 'a captured piece goes back to waiting, and the turn passes');
    const safe = pos([6], [8], 0, 2);
    ok(kind(safe, 6, 2) === 'none', 'a piece on the central rosette cannot be captured');
    const rose = pos([4], [], 0, 4); E.play(rose, 4);
    ok(rose.b[0][8] === 1 && rose.turn === 0, 'landing on the central rosette gives another throw');
    const priv = pos([3], [3], 0, 1);
    ok(kind(priv, 3, 1) === 'step:4' && E.valid(priv), 'the first four squares are private: both sides can stand on the same progress there');
    const r14 = pos([12], [], 0, 2); E.play(r14, 12);
    ok(r14.b[0][14] === 1 && r14.turn === 0, 'the last rosette gives another throw too');

    // bearing off needs the exact throw
    const off1 = pos([13], [], 0, 2);
    ok(kind(off1, 13, 2) === 'off:15' && kind(off1, 13, 3) === 'none' && kind(off1, 13, 1) === 'step:14', 'a piece leaves with the exact throw, and a throw that is too big is no move');
    E.play(off1, 13);
    ok(off1.b[0][E.OFF] === 1 && off1.turn === 1 && E.valid(off1), 'a borne-off piece is counted and the turn passes');
    const last = pos([14], [3], 0, 1, 6, 0);
    E.play(last, 14);
    ok(last.winner === 0 && last.b[0][E.OFF] === 7 && E.valid(last) && E.moves(last, 1).length === 0, 'the seventh piece off ends the game, and it does not give another throw');

    // the bot
    ok(E.think(pos([6], [9], 0, 3), 'hard', rng(1), 200) === 6 && E.think(pos([6], [9], 0, 3), 'medium', rng(1)) === 6, 'with one legal move every level takes it');
    const two = pos([6, 11], [9], 0, 3, 5);
    ok(E.moves(two).join() === '6,11' && E.think(two, 'medium', rng(3)) === 6 && E.think(two, 'hard', rng(3), 250) === 6, 'medium and hard capture an enemy piece when they can');
    const cen = pos([4, 1], [], 0, 4);
    ok(E.think(cen, 'medium', rng(4)) === 4 && E.think(cen, 'hard', rng(4), 250) === 4, 'medium and hard take the central rosette');
    ok(E.think(pos([14], [], 0, 2, 6), 'easy') === -1, 'no move is answered with -1');

    // bot against bot: every game ends, every state stays valid, and hard beats easy
    let ended = 0, sane = 0, wins = 0, longest = 0;
    const games = 10;
    for (let g = 0; g < games; g++) {
      const G = E.newGame(), Rg = rng(15620 + g), strong = g % 2;
      let n = 0, good = true;
      while (G.winner < 0 && n < 4000) {
        E.setRoll(G, E.count(E.dice(Rg)));
        if (G.roll) { const lv = G.turn === strong ? 'medium' : 'easy'; if (!E.play(G, E.think(G, lv, Rg))) good = false; }
        if (!E.valid(G)) good = false;
        n++;
      }
      longest = Math.max(longest, n);
      if (G.winner >= 0) ended++;
      if (good) sane++;
      if (G.winner === strong) wins++;
    }
    ok(ended === games && sane === games, 'all ' + games + ' seeded bot games end with a winner, and every state stays valid (longest ' + longest + ' throws)');
    ok(wins >= games * 0.7, 'medium beats easy in at least seven games of ten (' + wins + ' of ' + games + ')');
    const mid = pos([2, 6, 9, 13], [3, 7, 10, 14], 1, 2);
    const th = Date.now(), hm = E.think(mid, 'hard', rng(6), 350), took = Date.now() - th;
    ok(E.moves(mid).indexOf(hm) >= 0 && took < 700, 'hard answers a busy middle game with a legal move inside its budget (' + took + ' ms)');

    // saves
    const V = pos([5, 12], [8], 1, 0);
    const bad = (f) => { const c = E.clone(V); f(c); return !E.valid(c); };
    ok(E.valid(V) && bad((c) => { c.turn = 2; }) && bad((c) => { c.b[0][0] = 4; }) && bad((c) => { c.b = c.b.slice(1); }) && bad((c) => { c.winner = 0; }) &&
      bad((c) => { c.roll = 7; }) && bad((c) => { c.b[1][5] = 1; c.b[1][0] = 5; }) && bad((c) => { c.b[0][3] = 2; c.b[0][0] = 4; }) && !E.valid(pos([14], [], 0, 2, 6)) && !E.valid(null),
      'a save is checked before it is restored (turn, piece count, size, winner, throw, a shared square held twice, a throw with no move left)');

    // the page
    ok(/C\.daily\('ur', G\.daily \+ '\|' \+ G\.S\.throws\)\.rng/.test(html) && /daily \? 'medium'/.test(html) && /C\.stats\.daily\('ur'/.test(html) && /dailyDone\('ur'/.test(html),
      'the daily game throws the day\'s dice, the same for everyone, against the medium bot, and is recorded');
    ok(/ctx\.autosave\(/.test(html) && /ctx\.loadSave\(\)/.test(html) && /ctx\.tutorialIfNew\(/.test(html) && /ctx\.store\.set\('prefs'/.test(html) && /ctx\.firstLevel\('medium'\)/.test(html),
      'the game saves mid-game, restores, shows a tutorial once and remembers its options');
    const ids = ['ur-win', 'ur-hard', 'ur-shutout'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2), 'the three awards exist once in the core and are unlocked by the page');
    ok(/\bur: 'ur'/.test(core), 'the award prefix maps to the game');
    const ach = core.split('\n').filter((l) => /^\s*\{ id: '[a-z0-9-]+',\s+icon:/.test(l));
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8').split('\n').filter((l) => /^\s*\{ id: '[a-z0-9-]+', fa:/.test(l));
    const mine = awards.filter((l) => /id: 'ur-/.test(l));
    ok(mine.length === 3 && LOCALE_CODES.every((lang) => mine.every((l) => new RegExp('[{,]\\s+' + lang + ": '[^']+'").test(l) && new RegExp('[{,]\\s+d' + lang + ": '[^']+'").test(l))),
      'each award has a title and a description in every language');
    const dupes = [];
    LOCALE_CODES.forEach((lang) => {
      const re = new RegExp('[{,]\\s+' + lang + ": '([^']*)'");
      const titles = awards.map((l) => (l.match(re) || [])[1]);
      awards.forEach((l, k) => {
        if (!/id: 'ur-/.test(l)) return;
        if (titles.filter((x) => x === titles[k]).length > 1) dupes.push(lang + ':' + titles[k]);
      });
    });
    ok(ach.length > 100 && awards.length > 100 && dupes.length === 0, 'no other award uses these titles (' + (dupes.join(', ') || 'none') + ')');
    ok(/ArrowRight/.test(html) && /C\.keyIs\(e, 't'\)/.test(html) && /direction: ltr/.test(html), 'the arrows pick a piece, T throws through the core key helper, and the board is laid out the same way in every language');
    ok(/ch-fit/.test(html) && /--fit-ar/.test(html) && /ch-split/.test(html) && /min-aspect-ratio: 5 \/ 4/.test(html) && /\.ch-nocq \.ch-gamemain\.ch-wide/.test(html),
      'the board uses the core layout and lies on its side in a wide window');
    ok(/\.ur-status \{[^}]*min-height: 48px/.test(html) && /\.ur-throw \{[^}]*min-height: 48px/.test(html), 'the status row keeps its height, so the board never moves between taps, and the throw button is big enough to tap');
    ok(/C\.ui\.reduceMotion\(\)/.test(html) && /C\.ui\.fly\(/.test(html), 'pieces fly to their squares, and stay still when the system asks for less motion');
    ok(!/localStorage|history\.(push|replace)State|setInterval|fetch\(|Date\.now\(\)/.test(html.replace(/\/\* ==== ENGINE START[\s\S]*ENGINE END ==== \*\//, '')), 'the page uses no storage, history, interval, network or clock of its own');
    const sm = html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/);
    const langs = {};
    if (sm) sm[1].split(/\n {6}(?=[a-z]{2}: \{)/).forEach((blk) => { const m = blk.match(/^\s*([a-z]{2}): \{/); if (m) langs[m[1]] = (blk.match(/\b([A-Za-z0-9]+): '/g) || []).map((k) => k.slice(0, -3)).sort().join(); });
    const codes = Object.keys(langs);
    ok(LOCALE_CODES.length >= 7 && LOCALE_CODES.every((l) => langs[l]) && codes.length === LOCALE_CODES.length && codes.every((l) => langs[l] === langs.fa),
      'the strings exist in every language (' + codes.join(' ') + ') with the same keys');
    const coreKeys = ['again', 'best', 'score', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    const ownKeys = (langs.fa || '').split(',');
    ok(ownKeys.length > 30 && ownKeys.every((k) => coreKeys.indexOf(k) < 0), 'no game string is named like a core string');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const coreSrc = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const missing = used.filter((k) => ownKeys.indexOf(k) < 0 && coreSrc.indexOf(k + ': ') < 0 && coreSrc.indexOf("'" + k + "'") < 0);
    ok(used.length > 20 && missing.length === 0, 'every string the page asks for is defined (' + (missing.join(', ') || used.length + ' keys') + ')');
    // the list and the colours
    const list = T.games();
    const gm = list.find((g) => g.id === 'ur');
    ok(!!gm && gm.cat === 'board' && gm.people === 2 && list.filter((g) => g.id === 'ur').length === 1 && gm.added === '2026-12-12', 'Ur is listed once, as a board game for up to two players');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'its name and summary exist in every language, and the page uses the same names');
    const others = list.filter((g) => g.id !== 'ur');
    ok(!!gm && LOCALE_CODES.every((l) => others.every((g) => g.name[l].toLowerCase() !== gm.name[l].toLowerCase())), 'no other game has the same name in any language');
    const icon = fs.existsSync(path.join(ROOT, 'www/games/ur/icon.svg')) ? fs.readFileSync(path.join(ROOT, 'www/games/ur/icon.svg'), 'utf8') : '';
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') >= 0, 'the icon sits on the game\'s soft tint');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lumC = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const P2 = lab(a), Q2 = lab(b); return Math.hypot(P2[0] - Q2[0], P2[1] - Q2[1], P2[2] - Q2[2]); };
    const same = others.filter((g) => g.cat === 'board'), rest = others.filter((g) => g.cat !== 'board');
    const nearSame = gm ? same.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0] : ['none', 0];
    const nearRest = gm ? rest.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0] : ['none', 0];
    ok(!!gm && nearSame[1] >= 15 && nearRest[1] >= 8 && 1.05 / (lumC(gm.color) + 0.05) >= 4.5 && /ACCENT = '#0064E6'/.test(html) && /accent: ACCENT/.test(html) && gm.color === '#0064E6',
      'the accent differs by ΔE ≥ 15 from board games (' + nearSame[0] + ' ' + (nearSame[1] || 0).toFixed(1) + ') and ≥ 8 from the rest (' + nearRest[0] + ' ' + (nearRest[1] || 0).toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    // each side's pieces must read on a square in both themes: an edge that reaches 3:1
    const ratio = (a, b) => { const x = lumC(a), y = lumC(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const tok = (k) => [...html.matchAll(new RegExp('--ur-' + k + ': (#[0-9A-Fa-f]{6})', 'g'))].map((m) => m[1]);
    const cell = tok('sq'), e0 = tok('p0-edge'), e1 = tok('p1-edge');
    ok(cell.length === 3 && e0.length === 3 && e1.length === 3 && [0, 1, 2].every((k) => ratio(e0[k], cell[k]) >= 3 && ratio(e1[k], cell[k]) >= 3),
      'both sides\' piece edges reach 3:1 on a square in the light and both dark rules');
    ok(Date.now() - t0 < 4000, 'the Ur tests finish in under 4 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testUr };
};
