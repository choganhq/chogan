'use strict';
// #1696: Lantern Maze. The engine is cut out of the page; a bot that sees only what the
// lantern lights plays every level by the real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testLantern() {
    head('Lantern Maze (#1696)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('lantern', 'LanternEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/lantern/index.html'), 'utf8');
    const core = T.awardCore();
    const cells = (M) => M.n * M.n;
    const open = (M, i, d) => (M.m[i] & d) !== 0;

    // ---- the levels
    ok(E.LEVELS === 15 && E.GEMS === 3, 'fifteen levels, three gems');
    let sizeOk = true;
    for (let l = 0; l < E.LEVELS; l++) sizeOk = sizeOk && E.sizeOf(l) >= (l ? E.sizeOf(l - 1) : 5) && E.sizeOf(l) - (l ? E.sizeOf(l - 1) : E.sizeOf(0)) <= 1;
    ok(sizeOk && E.sizeOf(0) === 5 && E.sizeOf(E.LEVELS - 1) === 12, 'levels grow slowly, never by more than one, from 5×5 to 12×12');

    function sound(M) {
      const n = M.n, NN = n * n;
      let sym = true;
      for (let i = 0; i < NN; i++) E.DIRS.forEach((d) => {
        const j = E.nb(n, i, d);
        if (j < 0) { if (open(M, i, d)) sym = false; return; }
        const back = d === E.N ? E.S : d === E.S ? E.N : d === E.E ? E.W : E.E;
        if (open(M, i, d) !== open(M, j, back)) sym = false;
      });
      const d0 = E.bfs(M.m, n, 0);
      const spots = [0, M.exit, M.key].concat(M.gems);
      return {
        sym,
        connected: d0.every((v) => v >= 0),
        distinct: new Set(spots).size === 6 && M.gems.length === 3,
        inside: spots.every((c) => c >= 0 && c < NN),
        par: Number.isFinite(M.par) && M.par >= d0[M.exit],
        loops: (() => { let edges = 0; for (let i = 0; i < NN; i++) E.DIRS.forEach((d) => { if (open(M, i, d)) edges++; }); return edges / 2 - (NN - 1); })()
      };
    }
    let all = true, allLoops = true, count = 0;
    for (let l = 0; l < E.LEVELS; l++) {
      const M = E.level(l, rng), s = sound(M);
      count++;
      all = all && s.sym && s.connected && s.distinct && s.inside && s.par;
      allLoops = allLoops && s.loops >= 1;
    }
    ok(count === 15 && all, 'every one of the 15 levels is closed, joined up, with a start, exit, key and three gems on different cells');
    ok(allLoops, 'every level has at least one loop, unlike a tree maze');
    let seeds = 0, seedsOk = true;
    [5, 6, 7, 8, 9, 10, 11, 12].forEach((n) => { for (let s = 1; s <= 25; s++) { const M = E.generate(n, rng(s * 31 + n)); seeds++; const r = sound(M); seedsOk = seedsOk && r.sym && r.connected && r.distinct && r.inside && r.par; } });
    ok(seeds === 200 && seedsOk, '200 other mazes of every size are just as sound');
    const a = E.level(7, rng), b = E.level(7, rng);
    ok(JSON.stringify(a) === JSON.stringify(b), 'a level is rebuilt from its number alone');
    const kLeft = E.level(3, rng);
    ok(E.bfs(kLeft.m, kLeft.n, 0)[kLeft.exit] > 0 && kLeft.exit !== kLeft.key, 'the exit is away from the start');

    // ---- the rules
    let M = E.level(2, rng), S = E.start(M, 1);
    const lit0 = S.seen.reduce((x, v) => x + v, 0);
    ok(S.pos === 0 && S.steps === 0 && !S.key && S.got.length === 0 && lit0 >= 2 && lit0 < cells(M), 'the start lights the cells next to the lantern and no more (' + lit0 + ' of ' + cells(M) + ')');
    const lit3 = E.start(M, 3).seen.reduce((x, v) => x + v, 0);
    ok(lit3 > lit0, 'a wider light shows more');
    // light does not pass a wall: every lit cell is reached through open sides within the radius
    const dd = E.bfs(M.m, M.n, 0, 1);
    ok(S.seen.every((v, i) => v === (dd[i] >= 0 ? 1 : 0)), 'light travels along passages, not through walls');
    // walking through a wall is refused and changes nothing
    let wallFrom = -1, wallTo = -1;
    for (let i = 0; i < cells(M) && wallFrom < 0; i++) E.DIRS.forEach((d) => { const j = E.nb(M.n, i, d); if (wallFrom < 0 && j >= 0 && !open(M, i, d)) { wallFrom = i; wallTo = j; } });
    const probe = E.start(M, 1); probe.pos = wallFrom;
    const before = JSON.stringify(probe);
    ok(wallFrom >= 0 && E.walk(M, probe, wallTo, 1).ok === false && JSON.stringify(probe) === before, 'a step through a wall is refused and leaves the state alone');
    ok(E.walk(M, S, M.n * M.n - 1, 1).ok === false || M.n * M.n - 1 === 0, 'a far cell cannot be stepped to');
    // the door
    S = E.start(M, 1);
    let nbr = -1;
    E.DIRS.forEach((d) => { const j = E.nb(M.n, M.exit, d); if (nbr < 0 && j >= 0 && open(M, M.exit, d)) nbr = j; });
    S.pos = nbr; S.seen[nbr] = 1;
    let r = E.walk(M, S, M.exit, 1);
    ok(r.ok && r.locked && !r.win && S.pos === M.exit, 'the exit does not open without the key');
    S = E.start(M, 1); S.pos = nbr; S.key = true;
    r = E.walk(M, S, M.exit, 1);
    ok(r.ok && r.win && !r.locked, 'the exit opens for a player with the key');
    // key and gems are collected once
    S = E.start(M, 1); S.pos = M.n * M.n; // park off-board: only the pickup rules are under test
    const pick = (c) => { const from = E.DIRS.map((d) => ({ d, j: E.nb(M.n, c, d) })).find((x) => x.j >= 0 && open(M, c, x.d)).j; S.pos = from; return E.walk(M, S, c, 1); };
    S = E.start(M, 1);
    r = pick(M.key);
    ok(r.key && S.key, 'the key is picked up by stepping on it');
    r = pick(M.gems[0]);
    const r2 = pick(M.gems[0]);
    ok(r.gem === M.gems[0] && r2.gem === -1 && S.got.length === 1, 'a gem counts once');

    // route
    const known = new Array(cells(M)).fill(true);
    const path1 = E.route(M, known, 0, M.exit);
    ok(path1 && path1.length === E.bfs(M.m, M.n, 0)[M.exit] && E.route(M, known, 3, 3).length === 0, 'a tap walks the shortest known way');
    const none = new Array(cells(M)).fill(false); none[0] = true;
    ok(E.route(M, none, 0, M.exit) === null, 'a way through places never seen is not offered');

    // ---- the bot: it sees only what the lantern lights
    function play(lvl, L, wantGems, cap) {
      const Mx = E.level(lvl, rng), St = E.start(Mx, L);
      let moves = 0, illegal = 0, won = false;
      while (!won && moves < cap) {
        const known = St.seen.map((v) => v === 1);
        let goal = -1;
        if (!St.key && known[Mx.key]) goal = Mx.key;
        else if (wantGems && St.key !== undefined) {
          const g = Mx.gems.filter((x) => known[x] && St.got.indexOf(x) < 0);
          if (g.length) goal = g[0];
        }
        if (goal < 0 && St.key && known[Mx.exit] && (!wantGems || St.got.length === 3)) goal = Mx.exit;
        let route = goal >= 0 ? E.route(Mx, known, St.pos, goal) : null;
        if (!route) {
          // nearest known cell that has an open side onto a cell never lit
          let best = null;
          for (let i = 0; i < known.length; i++) {
            if (!known[i]) continue;
            const front = E.DIRS.some((d) => { const j = E.nb(Mx.n, i, d); return j >= 0 && (Mx.m[i] & d) && !known[j]; });
            if (!front) continue;
            const p = E.route(Mx, known, St.pos, i);
            if (p && (!best || p.length < best.length)) best = p;
          }
          if (!best && St.key && known[Mx.exit]) best = E.route(Mx, known, St.pos, Mx.exit);
          route = best;
        }
        if (!route || !route.length) break;
        for (const c of route) {
          const ev = E.walk(Mx, St, c, L);
          moves++;
          if (!ev.ok) { illegal++; break; }
          if (ev.win) { won = true; break; }
          // new light may change the plan; walk on only while the plan still holds
          if (ev.key || ev.gem >= 0) break;
          if (St.seen.some((v, i) => v === 1 && !known[i] && (Mx.gems.indexOf(i) >= 0 || i === Mx.key))) break;
        }
        if (illegal) break;
      }
      return { won, illegal, St, Mx };
    }
    let wins = 0, ill = 0, twoPlus = 0, threeStars = 0, runs = 0, gemWins = 0;
    for (let l = 0; l < E.LEVELS; l++) E.LIGHT.forEach((L) => {
      const a1 = play(l, L, false, 6000), a2 = play(l, L, true, 6000);
      runs += 2; ill += a1.illegal + a2.illegal;
      if (a1.won) wins++;
      if (a2.won) { wins++; gemWins++; if (a2.St.got.length === 3) { const s = E.stars(a2.St.got.length, a2.St.steps, a2.Mx.par); if (s >= 2) twoPlus++; if (s === 3) threeStars++; } }
    });
    ok(runs === 90 && ill === 0, 'the bot makes no move the rules refuse (' + runs + ' runs)');
    ok(wins === runs, 'a bot that sees only the lantern\'s light solves every level at every light size, with or without the gems (' + wins + '/' + runs + ')');
    ok(twoPlus === gemWins && threeStars >= gemWins * 0.5, 'collecting every gem gives two stars and a sensible route three (' + threeStars + ' of ' + gemWins + ' with three)');

    // stars never come from an unfinished tour
    ok(E.stars(0, 5, 20) === 1 && E.stars(2, 5, 20) === 1 && E.stars(3, 999, 20) === 2 && E.stars(3, 20, 20) === 3 && E.stars(3, Math.ceil(20 * E.PAR_K), 20) === 3 && E.stars(3, Math.ceil(20 * E.PAR_K) + 1, 20) === 2, 'one star for the way out, two with all gems, three with a short route');

    // ---- saves
    M = E.level(4, rng); S = E.start(M, 2);
    const good = JSON.parse(JSON.stringify(S)); good.lvl = 4;
    ok(E.validState(good, M, 4) && !E.validState(good, M, 5) && !E.validState(null, M, 4) && !E.validState({}, M, 4), 'a saved state is checked before it is trusted');
    const mut = (f) => { const c = JSON.parse(JSON.stringify(good)); f(c); return c; };
    ok([mut((c) => { c.pos = 9999; }), mut((c) => { c.pos = 1.5; }), mut((c) => { c.steps = -1; }), mut((c) => { c.seen.pop(); }),
      mut((c) => { c.seen[0] = 0; }), mut((c) => { c.got = [M.gems[0]]; c.seen[M.gems[0]] = 0; }), mut((c) => { c.got = [1, 1]; }),
      mut((c) => { c.key = true; c.seen[M.key] = 0; }), mut((c) => { c.key = 'yes'; }), mut((c) => { c.pos = M.exit; c.key = true; c.seen[M.exit] = 1; c.seen[M.key] = 1; })].every((x) => !E.validState(x, M, 4)),
      'out-of-range, fractional, short, unlit and finished states are refused');

    // ---- progress: reaching the exit is what saves it
    let P = E.freshProg();
    ok(E.validProg(P) && !E.validProg({ best: [1] }) && !E.validProg(null) && E.unlocked(P) === 0 && !E.allCleared(P), 'a new journey opens the first level');
    P = E.progress(P, 0, 2);
    ok(P.best[0] === 2 && E.unlocked(P) === 1, 'finishing a level stores its stars and opens the next');
    P = E.progress(P, 0, 1);
    ok(P.best[0] === 2, 'stars never go down');
    let Q = P;
    for (let l = 0; l < E.LEVELS; l++) Q = E.progress(Q, l, 1);
    ok(E.allCleared(Q) && E.unlocked(Q) === E.LEVELS - 1 && P.best[1] === 0, 'all fifteen cleared completes the journey; the earlier value is untouched');
    ok(E.validProg(JSON.parse(JSON.stringify(Q))) && !E.validProg({ best: new Array(15).fill(4) }), 'progress survives storage and a tampered one is refused');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.validState\(saved, E\.level\(first, C\.rng\), first\)/.test(html) && /ctx\.store\.set\('prog', prog\)/.test(html), 'the game saves as it goes, checks a save before resuming, stores stars when the exit is reached and ends through the core');
    ok(/C\.icon\('gear', 20\)/.test(html) && /function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html), 'options behind a gear, a first-visit tutorial and the arrows');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html), 'the board fills the screen through the core\'s fit classes');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval|performance\.now/.test(html), 'no direct storage, history entries, outside resources or own clock');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');

    const ids = ['lm-win', 'lm-gems', 'lm-stars3', 'lm-journey'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /lm: 'lantern'/.test(core),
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
    ok(blocks.length === LOCALE_CODES.length && en.length >= 30 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^lm[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (lm…), none reuses a core key');
    const used = (html.match(/C\.t\('(lm[A-Z][A-Za-z0-9]*)'/g) || []).map((s) => s.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'lantern');
    ok(!!gm && gm.people === 1 && gm.cat === 'puzzle' && gamesJson.filter((g) => g.id === 'lantern').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under puzzles, for one person, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/lantern/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill)/i.test(JSON.stringify(gm) + (html.match(/\n {6}en: \{[\s\S]*?\n {6}\}/) || [''])[0]), 'the English texts carry no military wording');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (p, q) => { const P1 = lab(p), Q1 = lab(q); return Math.hypot(P1[0] - Q1[0], P1[1] - Q1[1], P1[2] - Q1[2]); };
    const others = gamesJson.filter((g) => g.id !== 'lantern');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'puzzle')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (puzzles: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Lantern Maze tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testLantern };
};
