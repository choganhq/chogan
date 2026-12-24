'use strict';
// #1703: Yut Nori. The engine is cut out of the page and played by its real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testYut() {
    head('Yut Nori (#1703)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('yut', 'YutEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/yut/index.html'), 'utf8');
    const core = T.awardCore();
    const H = E.HOME;

    // ---- the board: 29 points, a ring and two diagonals
    ok(E.XY.length === 29 && new Set(E.XY.map((c) => c.map((q) => Math.round(q * 600)).join())).size === 29, 'the board has 29 distinct points');
    ok(E.PATH.every((p, n) => p.length === 0 ? n === 0 : p[p.length - 1] === 0), 'every point leads on to the start station 0 and only 0 ends the path');
    ok(E.PATH.every((p, n) => p.every((q) => q !== n)) && E.PATH.every((p) => new Set(p).size === p.length), 'no path loops back on itself');
    ok(E.PATH[0].length === 0 && E.PATH[1].length === 19 && E.PATH[19].length === 1, 'the ring is 20 points: from 1 it is 19 steps to the station, from 19 one');
    ok(E.PATH[5].join() === '20,21,24,25,26,15,16,17,18,19,0', 'from the corner 5 the shortcut crosses the centre to the corner 15 and on round');
    ok(E.PATH[10].join() === '22,23,24,27,28,0', 'from the corner 10 the shortcut crosses the centre to the start');
    ok(E.PATH[24].join() === '27,28,0', 'from the centre the short way home');
    ok(E.PATH[20].join() === '21,24,25,26,15,16,17,18,19,0' && E.PATH[23].join() === '24,27,28,0', 'a piece inside a shortcut keeps to it');
    ok(E.PATH[3].join() === '4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,0', 'passing a corner on the ring does not turn the piece');
    ok(E.REM[0] === 1 && E.REM[28] === 2 && E.REM[24] === 4 && E.REM[5] === 12 && E.REM[10] === 7 && E.rem(-1) === 21 && E.rem(E.HOME) === 0, 'the distance home counts the steps, the shortcut being shorter');
    // geometry: neighbouring points on a path are close, and the shortcuts are straight diagonals
    const dist = (a, b) => Math.hypot(E.XY[a][0] - E.XY[b][0], E.XY[a][1] - E.XY[b][1]);
    let far = 0;
    E.PATH.forEach((p, n) => { let prev = n; p.forEach((q) => { if (dist(prev, q) > 0.25) far++; prev = q; }); });
    ok(far === 0, 'every step on the board is a short hop');
    ok(Math.abs(E.XY[24][0] - 0.5) < 1e-9 && Math.abs(E.XY[24][1] - 0.5) < 1e-9 && E.XY[0].join() === '1,1' && E.XY[5].join() === '1,0', 'the centre is in the middle and the start in the bottom right');

    // ---- landing
    ok(E.land(-1, 3) === 3 && E.land(-1, 5) === 5, 'a piece in hand enters on the point as far as the throw');
    ok(E.land(0, 1) === H && E.land(19, 1) === 0 && E.land(19, 2) === H, 'the station is not yet home: the next step takes the piece home');
    ok(E.land(3, 2) === 5 && E.land(4, 1) === 5 && E.land(5, 1) === 20 && E.land(5, 3) === 24 && E.land(10, 5) === 28, 'landing on a corner stops there; the next throw takes the shortcut');
    ok(E.land(28, 1) === 0 && E.land(28, 2) === H && E.land(24, 3) === 0 && E.land(24, 4) === H, 'throws beyond the start station go home');
    ok(E.stepsOf(-1, 3).join() === '1,2,3' && E.stepsOf(18, 3).join() === '19,0,' + H && E.stepsOf(5, 2).join() === '20,21', 'the steps a piece passes are listed in order, home last');

    // ---- the sticks
    ok([0, 1, 2, 3, 4].map(E.value).join() === '5,1,2,3,4', 'no flat side up is a mo (5), the rest count the flats');
    ok(E.CHANCE.join() === '4,6,4,1,1' && E.CHANCE.reduce((a, b) => a + b, 0) === 16, 'four fair sticks give do 4, gae 6, geol 4, yut 1, mo 1 (out of 16)');
    ok([4, 5].every(E.isExtra) && [1, 2, 3].every((v) => !E.isExtra(v)), 'yut and mo throw again');
    const r1 = rng(11), tally = [0, 0, 0, 0, 0, 0], NN = 64000;
    for (let i = 0; i < NN; i++) tally[E.value(E.throwSticks(r1))]++;
    ok([1, 2, 3, 4, 5].every((v) => Math.abs(tally[v] / NN - E.CHANCE[v - 1] / 16) < 0.01), 'thrown sticks follow those odds (' + tally.slice(1).map((n) => (n / NN * 16).toFixed(1)).join(' ') + ' out of 16)');
    ok(E.throwSticks(() => 0.1) === 4 && E.throwSticks(() => 0.9) === 0, 'a stick lands flat when the draw is under one half');

    // ---- the start and the turn
    const G0 = E.newGame(4);
    ok(G0.pos.every((t) => t.join() === '-1,-1,-1,-1') && G0.turn === 0 && G0.cast === 1 && G0.pend.length === 0 && G0.winner === -1 && E.validState(G0, 4), 'four pieces each, all in hand, the first seat owes one throw');
    ok(E.newGame(2).pos[1].length === 2, 'the quick game has two pieces');
    const mk = (a, b, turn) => { const S = E.newGame(a.length); S.pos = [a.slice(), b.slice()]; S.turn = turn || 0; S.cast = 0; return S; };
    let S = mk([-1, -1], [-1, -1]);
    S.pend = [2]; S.cast = 0;
    ok(E.movers(S).join() === '-1', 'pieces in hand are one place to move from');
    let r = E.play(S, -1, 2);
    ok(r.state.pos[0].join() === '2,-1' && r.entered && r.state.turn === 1 && r.state.cast === 1 && r.state.pend.length === 0, 'a plain throw enters one piece and passes the turn');
    ok(E.play(S, -1, 3) === null && E.play(S, 7, 2) === null, 'a throw that is not waiting, or a place with no piece, is refused');
    const owed = E.newGame(2);
    ok(E.play(owed, -1, 2) === null && E.movers(owed).length === 1, 'nothing is played while a throw is owed');
    let T1 = E.applyThrow(owed, 2);
    ok(T1.cast === 0 && T1.pend.join() === '2' && T1.rolls === 1 && owed.cast === 1 && E.applyThrow(T1, 2) === null, 'a throw is spent from the owed ones, added to the waiting ones, and the old state is left alone');
    T1 = E.applyThrow(owed, 4);
    ok(T1.cast === 1 && T1.pend.join() === '4', 'a yut owes another throw');
    T1 = E.applyThrow(E.applyThrow(owed, 5), 1);
    ok(T1.cast === 0 && T1.pend.join() === '5,1', 'throws pile up');
    // spend two throws in either order on different pieces
    S = mk([3, 8], [-1, -1]); S.pend = [2, 1];
    let a = E.play(S, 3, 1), b = E.play(a.state, 8, 2);
    ok(a.state.turn === 0 && a.state.pend.join() === '2' && b.state.turn === 1 && b.state.pos[0].join() === '4,10', 'waiting throws are spent in any order on any piece; the turn passes after the last');

    // ---- stacks and captures
    S = mk([3, 3], [-1, -1]); S.pend = [2];
    ok(E.movers(S).join() === '3' && E.groupAt(S, 0, 3).join() === '0,1', 'pieces on one point are one place to move from');
    r = E.play(S, 3, 2);
    ok(r.count === 2 && r.state.pos[0].join() === '5,5', 'a stack moves together');
    S = mk([3, 12], [6, -1]); S.pend = [3];
    r = E.play(S, 3, 3);
    ok(r.captured.length === 1 && r.state.pos[1].join() === '-1,-1' && r.state.cast === 1 && r.state.turn === 0, 'landing on a rival sends it to hand and throws again');
    S = mk([3, 12], [6, 6]); S.pend = [3];
    r = E.play(S, 3, 3);
    ok(r.captured.length === 2 && r.state.pos[1].join() === '-1,-1' && r.state.cast === 1, 'a stack of rivals is taken whole, for one more throw');
    S = mk([3, 6], [12, -1]); S.pend = [3];
    r = E.play(S, 3, 3);
    ok(r.captured.length === 0 && r.state.pos[0].join() === '6,6', 'own pieces join and are never taken');
    S = mk([3, 12], [-1, -1]); S.pend = [3];
    S.pos[1][0] = 6;
    r = E.play(S, -1, 3);
    ok(r === null || r.captured.length === 0, 'the hand is not a place on the board');
    S = mk([-1, 12], [3, -1]); S.pend = [3];
    r = E.play(S, -1, 3);
    ok(r.entered && r.captured.length === 1 && r.state.pos[1].join() === '-1,-1', 'a piece entering takes a rival standing where it lands');
    // the shortcut by landing exactly on a corner
    S = mk([3, 12], [-1, -1]); S.pend = [2, 1, 2];
    r = E.play(S, 3, 2);
    ok(r.state.pos[0][0] === 5 && E.land(5, 1) === 20, 'landing on corner 5 leaves the shortcut open for the next throw');
    // going home and winning
    S = mk([19, H], [-1, -1]); S.pend = [2];
    r = E.play(S, 19, 2);
    ok(r.home && r.state.winner === 0 && r.steps.join() === '0,' + H, 'the last piece home wins');
    ok(E.play(r.state, 19, 2) === null, 'nothing is played after the game is won');
    S = mk([19, 3], [-1, -1]); S.pend = [2];
    r = E.play(S, 19, 2);
    ok(r.home && r.state.winner === -1 && r.state.pos[0].join() === H + ',3', 'a piece home does not end the game while another is out');
    S = mk([H, H], [-1, -1]);
    ok(E.movers(S).length === 0, 'a piece home never moves again');

    // ---- risk
    S = mk([8, -1], [6, -1]);
    ok(Math.abs(E.risk(S, 0, 8) - (E.CHANCE[1] / 16)) < 1e-9, 'a rival two behind takes with a 2 (6 in 16), by the rules only');
    ok(Math.abs(E.risk(S, 0, 7) - E.CHANCE[0] / 16) < 1e-9 && E.risk(S, 0, 20) === 0, 'risk is a chance and zero beyond reach');
    S = mk([1, -1], [-1, -1]);
    ok(Math.abs(E.risk(S, 0, 1) - E.CHANCE[0] / 16) < 1e-9 && E.risk(S, 0, 29) === 0, 'rivals in hand threaten the points one to five');

    // ---- saves
    const good = E.newGame(4); good.cast = 0; good.pend = [3];
    ok(E.validState(good, 4) && !E.validState(good, 2) && !E.validState(null, 4) && !E.validState({}, 4), 'a saved state is checked before it is trusted');
    const bad = E.copy(good); bad.pos[0][1] = 40;
    const bad2 = E.copy(good); bad2.pos[1].pop();
    const bad3 = E.copy(good); bad3.turn = 7;
    const bad4 = E.copy(good); bad4.winner = 1;
    const bad5 = E.copy(good); bad5.pos[0][0] = 1.5;
    const bad6 = E.copy(good); bad6.pend = [9];
    const bad7 = E.copy(good); bad7.pend = []; bad7.cast = 0;
    const bad8 = E.copy(good); bad8.pos[0] = [H, H, H, H];
    ok([bad, bad2, bad3, bad4, bad5, bad6, bad7, bad8].every((x) => !E.validState(x, 4)), 'out-of-range, short, wrong-turn, already-won, fractional, impossible-throw, stuck and finished states are refused');
    const cp = E.copy(good); cp.pos[0][0] = 9; cp.pend.push(1);
    ok(good.pos[0][0] === -1 && good.pend.length === 1, 'a copy is its own');

    // ---- bots play whole games by the real rules
    function game(tokens, levels, seed) {
      const R = rng(seed);
      let G = E.newGame(tokens), steps = 0, illegal = 0, captures = 0, homes = 0, extra = 0;
      const cap = 20000;
      while (G.winner < 0 && steps < cap) {
        steps++;
        if (G.cast > 0) { const v = E.value(E.throwSticks(R)); if (E.isExtra(v)) extra++; G = E.applyThrow(G, v); if (!G) { illegal++; break; } continue; }
        const d = E.think(G, levels[G.turn % levels.length], R);
        if (!d || E.movers(G).indexOf(d.from) < 0 || G.pend.indexOf(d.v) < 0) { illegal++; break; }
        const rr = E.play(G, d.from, d.v);
        if (!rr) { illegal++; break; }
        captures += rr.captured.length;
        if (rr.home) homes++;
        G = rr.state;
        if (!G.pos.every((t) => t.every((p) => p === -1 || p === H || (p >= 0 && p < 29)))) { illegal++; break; }
      }
      return { G, steps, illegal, captures, homes, extra };
    }
    let allOver = true, totalCaps = 0, totalIll = 0, winners = new Set(), longest = 0, runs = 0, totalExtra = 0;
    [2, 4].forEach((tk, i) => {
      [['easy'], ['medium'], ['hard'], ['easy', 'hard'], ['hard', 'medium']].forEach((lv, j) => {
        for (let s = 0; s < 4; s++) {
          const g = game(tk, lv, 100 + i * 100 + j * 10 + s);
          runs++;
          allOver = allOver && g.G.winner >= 0 && g.G.pos[g.G.winner].every((p) => p === H);
          totalCaps += g.captures; totalIll += g.illegal; totalExtra += g.extra; winners.add(g.G.winner); longest = Math.max(longest, g.steps);
        }
      });
    });
    ok(runs === 40 && totalIll === 0, 'every bot move in ' + runs + ' whole games is one the rules allow');
    ok(allOver, 'all ' + runs + ' games (both piece counts, every level) end with a winner whose pieces are all home');
    ok(totalCaps > 40 && totalExtra > 40 && winners.size === 2, 'captures and extra throws happen and both seats win (' + totalCaps + ' captures, ' + totalExtra + ' extra throws)');
    ok(longest < 3000, 'a game takes under 3000 actions (longest ' + longest + ')');
    let hardWins = 0; const ng = 60;
    for (let i = 0; i < ng; i++) {
      const g = game(4, i % 2 ? ['hard', 'easy'] : ['easy', 'hard'], 5000 + i);
      if (g.G.winner === (i % 2 ? 0 : 1)) hardWins++;
    }
    ok(hardWins > ng * 0.55, 'hard beats easy in most of ' + ng + ' games (' + hardWins + ')');
    const R2 = rng(5), W = E.newGame(4); W.cast = 0; W.pend = [2, 3]; W.pos[0] = [3, 5, -1, -1];
    const snap = JSON.stringify(W);
    ['easy', 'medium', 'hard'].forEach((lv) => E.think(W, lv, R2));
    ok(JSON.stringify(W) === snap, 'thinking leaves the state as it was');
    // a bot always takes a capture or a piece home when it can
    S = mk([3, 12], [6, -1]); S.pend = [3];
    ok(['easy', 'medium', 'hard'].every((lv) => { const d = E.think(S, lv, lv === 'easy' ? () => 0.1 : rng(1)); return d.from === 3 && d.v === 3; }), 'every level takes a capture on offer (Easy when its coin comes up, #1904)');
    S = mk([19, 3], [-1, -1]); S.pend = [2];
    ok(['easy', 'medium', 'hard'].every((lv) => { const d = E.think(S, lv, lv === 'easy' ? () => 0.1 : rng(1)); return d.from === 19; }), 'every level takes a piece home on offer (Easy when its coin comes up, #1904)');
    S = E.newGame(2);
    ok(E.think(S, 'hard', rng(1)) === null, 'nothing to play while a throw is owed');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.validState\(g\.s, g\.tokens\)/.test(html), 'the game saves as it goes, checks a save before resuming and ends through the core');
    ok(/C\.icon\('gear', 20\)/.test(html) && /function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html), 'options behind a gear, a first-visit tutorial and the arrows');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html), 'the board fills the screen through the core\'s fit classes');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\//.test(html), 'no direct storage, no history entries and no outside resources');
    ok(/Math\.random/.test(html) && /doThrow/.test(html) && /save\(\);\s*\n\s*afterThrow/.test(html), 'the throw is saved the moment the sticks land, so a reload cannot swap it');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');

    const ids = ['yu-win', 'yu-hard', 'yu-hunter'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /yu: 'yut'/.test(core),
      'the three awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has its title and text in every language');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((b) => b.trim()).map((b) => [b.slice(0, 2), (b.match(/^ {8}([A-Za-z0-9]+): /gm) || []).map((k) => k.trim().slice(0, -1))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 30 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^yu[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (yu…), none reuses a core key');
    const used = (html.match(/C\.t\('(yu[A-Z][A-Za-z0-9]*)'/g) || []).map((s) => s.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'yut');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && gamesJson.filter((g) => g.id === 'yut').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1),
      'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/yut/icon.svg'), 'utf8');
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
    const dE = (a, c) => { const P1 = lab(a), Q = lab(c); return Math.hypot(P1[0] - Q[0], P1[1] - Q[1], P1[2] - Q[2]); };
    const others = gamesJson.filter((g) => g.id !== 'yut');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Yut tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testYut };
};
