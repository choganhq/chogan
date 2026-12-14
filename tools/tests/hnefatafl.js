'use strict';
// #1630: Hnefatafl on the Fetlar Hnefatafl Panel's rules
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testHnefatafl() {
    head('Hnefatafl (#1630)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('hnefatafl', 'HnefataflEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/hnefatafl/index.html'), 'utf8');
    const core = T.awardCore();

    // squares named like a chess board grown to 11: 'a11' is the top left corner, 'f6' the throne
    const FILES = 'abcdefghijk';
    const sq = (s) => (11 - Number(s.slice(1))) * 11 + FILES.indexOf(s[0]);
    const names = (list) => list.map((i) => FILES[i % 11] + (11 - Math.floor(i / 11))).sort().join(' ');
    const put = (S, list, v) => { if (list) list.split(' ').forEach((s) => { S.board[sq(s)] = v; }); };
    // a bare position: dark (1) and light (2) pieces and the king (3)
    const pos = (dark, light, king, turn) => {
      const S = E.newState('2p', 'medium');
      S.board = new Array(121).fill(0);
      put(S, dark, 1); put(S, light, 2); put(S, king, 3);
      S.turn = turn || 1;
      return S;
    };
    const mv = (S, a, b) => E.apply(S, { from: sq(a), to: sq(b) });

    // the start
    const start = E.newState();
    ok(E.countOf(start.board, 1) === 24 && E.countOf(start.board, 2) === 13 && start.board[sq('f6')] === 3 && start.turn === 1 &&
      ['d11', 'h11', 'f10', 'a8', 'b6', 'k4', 'j6', 'f2'].every((s) => start.board[sq(s)] === 1) &&
      ['f8', 'f4', 'd6', 'h6', 'e7', 'g5', 'e6', 'g6'].every((s) => start.board[sq(s)] === 2),
    '24 dark pieces on the edges, 12 light ones and the king on the throne, dark moves first');
    ok(E.movesOf(start.board, 1).length === 116, 'dark has its 116 opening moves (' + E.movesOf(start.board, 1).length + ')');

    // movement: like a rook; throne and corners are the king's alone, the empty throne may be crossed
    const M = pos('f9', 'b11 b10', 'a9', 1);
    ok(names(E.targets(M.board, sq('f9'))).split(' ').indexOf('f6') < 0 && names(E.targets(M.board, sq('f9'))).split(' ').indexOf('f5') >= 0,
      'a piece passes over the empty throne but may not stop on it');
    ok(names(E.targets(M.board, sq('b11'))) === 'c11 d11 e11 f11 g11 h11 i11 j11', 'only the king may stop on a corner (' + names(E.targets(M.board, sq('b11'))) + ')');
    ok(E.targets(M.board, sq('a9')).indexOf(sq('a1')) >= 0 && E.targets(M.board, sq('a9')).indexOf(sq('a10')) >= 0, 'the king may');
    ok(!E.isLegal(M, { from: sq('f9'), to: sq('g8') }) && !E.isLegal(M, { from: sq('b11'), to: sq('c11') }) && !E.isLegal(M, { from: sq('b10'), to: sq('b8') }),
      'no diagonal move, no moving out of turn, no jumping');

    // capture
    const C1 = pos('c5 e8', 'd5', 'k8', 1);
    const c1 = mv(C1, 'e8', 'e5');
    ok(c1 && names(c1.caps) === 'd5' && !C1.board[sq('d5')], 'closing a piece in from two opposite sides takes it');
    const C2 = pos('c5 e5 k8', 'h7', 'k3', 2);
    ok(mv(C2, 'h7', 'd7').caps.length === 0 && mv(C2, 'k8', 'k9') && C2.board[sq('d7')] === 2, 'nothing is taken without a partner on the far side');
    const S1 = pos('d5 d7 k9', 'j6', 'k3', 2);
    ok(mv(S1, 'j6', 'd6').caps.length === 0 && S1.board[sq('d6')] === 2, 'moving in between two enemies is safe');
    const K1 = pos('d11', 'b11', 'k5', 1);
    ok(names(mv(K1, 'd11', 'c11').caps) === 'b11', 'a corner closes a trap like a piece');
    const T1 = pos('e6 k9', 'd3', 'k3', 2);
    ok(names(mv(T1, 'd3', 'd6').caps) === 'e6', 'the empty throne is hostile to dark');
    const T2 = pos('d3 k9', 'e6', 'k3', 1);
    ok(names(mv(T2, 'd3', 'd6').caps) === 'e6', 'and the empty throne is hostile to light');
    const T3 = pos('d3 k9', 'e6', 'f6', 1);
    ok(mv(T3, 'd3', 'd6').caps.length === 0 && T3.board[sq('e6')] === 2, 'but a throne the king sits on does not trap a light piece');
    const A1 = pos('d7 a2', 'd8', 'h6', 2);
    ok(names(mv(A1, 'h6', 'd6').caps) === 'd7', 'the king takes part in a capture');
    const D1 = pos('c7 c11 a9', 'c8 c10', 'k2', 1);
    ok(names(mv(D1, 'a9', 'c9').caps) === 'c10 c8', 'one move can take on two sides at once');

    // the king
    const K4 = pos('b3 d3 c4 h2', '', 'c3', 1);
    const k4 = mv(K4, 'h2', 'c2');
    ok(k4 && k4.result && k4.result.winner === 1 && k4.result.why === 'king', 'dark on all four sides catches the king');
    const K3 = pos('e5 g5 h4', '', 'f5', 1);
    const k3 = mv(K3, 'h4', 'f4');
    ok(k3 && k3.result && k3.result.why === 'king', 'beside the throne three sides are enough');
    const KN = pos('b3 d3 h2 k10', '', 'c3', 1);
    ok(!mv(KN, 'h2', 'c2').result && KN.board[sq('c3')] === 3, 'elsewhere two sides do not catch him');
    const KE = pos('a6 b5 h4 k10', 'j2', 'a5', 1);
    ok(!mv(KE, 'h4', 'a4').result && KE.board[sq('a5')] === 3, 'on the edge of the board he cannot be caught');
    const ES = pos('k9', '', 'a3', 2);
    const es = mv(ES, 'a3', 'a1');
    ok(es && es.result && es.result.winner === 2 && es.result.why === 'escape', 'the king reaching a corner wins for light');

    // the other ends
    const RG = pos('c10 d10 b9 e9 d8 c7 k2', 'd9', 'c9', 1);
    const rg = mv(RG, 'c7', 'c8');
    ok(rg && !rg.caps.length && rg.result && rg.result.winner === 1 && rg.result.why === 'ring', 'a closed ring round every light piece wins for dark (' + (rg && rg.result && rg.result.why) + ')');
    const RO = pos('c10 d10 b9 e9 d8 c7 k2', 'd9 k5', 'c9', 1);
    ok(!mv(RO, 'c7', 'c8').result, 'not while a light piece stands outside it');
    const BL = pos('a10', 'a9 b10', 'f3', 2);
    const bl = mv(BL, 'f3', 'g3');
    ok(bl && bl.result && bl.result.winner === 2 && bl.result.why === 'blocked', 'a side with no move has lost');
    const P = pos('a9 k9', '', 'f3', 1);
    const dance = [['a9', 'a8'], ['f3', 'g3'], ['a8', 'a9'], ['g3', 'f3']];
    let plies = 0;
    while (!P.result && plies < 20) { const m = dance[plies % 4]; mv(P, m[0], m[1]); plies++; }
    ok(P.result && P.result.why === 'repeat' && P.result.winner === 0 && plies === 8, 'a position standing for the third time is a draw (' + plies + ' plies)');

    // undo
    const U = pos('b3 d3 c4 h2', '', 'c3', 1);
    const before = JSON.stringify([U.board, U.turn]);
    mv(U, 'h2', 'c2');
    E.undoOne(U);
    ok(JSON.stringify([U.board, U.turn]) === before && !U.result && !U.history.length, 'undo puts back the move and the king it caught');
    const V = E.newState('ai', 'easy', 2);
    ok(V.you === 2 && !E.takeBack(V), 'playing light against the computer, there is nothing to take back before your first move');
    E.apply(V, E.aiMove(V, 'easy', rng(3)));
    ok(!E.takeBack(V) && V.history.length === 1, 'the computer\'s opening stays');
    const first = E.movesOf(V.board, 2)[0];
    E.apply(V, { from: first >> 7, to: first & 127 });
    E.apply(V, E.aiMove(V, 'easy', rng(4)));
    ok(E.takeBack(V) && V.history.length === 1 && V.turn === 2, 'one undo takes back its reply and your move');

    // the bot, and whole games by the real rules
    const play = (one, two, seed) => {
      const S = E.newState('2p', 'medium'), r = rng(seed);
      while (!S.result && S.history.length < 400) {
        const level = S.turn === 1 ? one : two;
        let m;
        if (level === 'random') { const all = E.movesOf(S.board, S.turn); const x = all[Math.floor(r() * all.length)]; m = { from: x >> 7, to: x & 127 }; }
        else m = E.aiMove(S, level, r);
        if (!m || !E.isLegal(S, m) || !E.apply(S, m)) return null;
      }
      return S;
    };
    const tally = (one, two, n, side) => {
      const out = { won: 0, ended: 0, longest: 0 };
      for (let g = 0; g < n; g++) {
        const S = play(one, two, 1630 + g);
        if (!S || !S.result) continue;
        out.ended++;
        if (S.result.winner === side) out.won++;
        out.longest = Math.max(out.longest, S.history.length);
      }
      return out;
    };
    const dr = tally('medium', 'random', 4, 1), lr = tally('random', 'medium', 4, 2);
    ok(dr.ended === 4 && dr.won === 4 && lr.ended === 4 && lr.won === 4, 'medium beats random moves from either side by legal play alone (dark ' + dr.won + '/4, light ' + lr.won + '/4)');
    const de = tally('medium', 'easy', 3, 1), le = tally('easy', 'medium', 3, 2);
    ok(de.ended === 3 && le.ended === 3 && de.won + le.won >= 5, 'medium beats easy from either side (' + (de.won + le.won) + ' of 6)');
    const longest = Math.max(dr.longest, lr.longest, de.longest, le.longest);
    ok(longest <= 250, 'every game ends well inside a session (longest ' + longest + ' plies)');
    // hard is timed on single moves only: whole games of it are too slow for CI
    const H = E.newState('2p', 'hard');
    let th = Date.now(), hm = E.aiMove(H, 'hard', rng(4));
    const tOpen = Date.now() - th;
    E.apply(H, hm);
    th = Date.now(); hm = E.aiMove(H, 'hard', rng(5));
    const tReply = Date.now() - th;
    ok(!!hm && E.isLegal(H, hm) && tOpen < 3000 && tReply < 3000, 'hard answers with legal moves within its position budget (' + tOpen + ' and ' + tReply + ' ms)');

    const W = pos('k9 j8', '', 'a3', 2);
    ok(['easy', 'medium', 'hard'].every((l) => { const m = E.aiMove(W, l, rng(7)); return m.from === sq('a3') && E.CORNERS.indexOf(m.to) >= 0; }), 'every level takes the king to an open corner');
    const KC = pos('b3 d3 c4 h2', '', 'c3', 1);
    ok(['medium', 'hard'].every((l) => { const m = E.aiMove(KC, l, rng(8)); return m.from === sq('h2') && m.to === sq('c2'); }), 'medium and hard close the last side of the king');
    const snapshot = JSON.stringify(start);
    E.aiMove(start, 'hard', rng(2));
    ok(JSON.stringify(start) === snapshot, 'thinking leaves the position as it was');

    // the page
    ok(/E\.apply\(T, \{ from: m\[0\], to: m\[1\] \}\)/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /you: S\.you/.test(html),
      'a save is replayed through the rules with the chosen side, the game saves as it goes and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /reduceMotion\(\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.t\('sideT'\)/.test(html),
      'options (with the side to play) behind a gear, a first-visit tutorial, reduced motion and the undo key');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const enBlock = (html.match(/\n      en: \{[\s\S]*?\n      \}/) || [''])[0];
    ok(/Fetlar Hnefatafl Panel/.test(enBlock) && /11×11/.test(enBlock) && /third time is a draw/.test(enBlock) && /cannot be captured/.test(enBlock),
      'the help names the rule set it follows: board, king, captures, escape and repetition');
    const ids = ['hnf-win', 'hnf-escape', 'hnf-king', 'hnf-hard'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /hnf: 'hnefatafl'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the four awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'hnefatafl');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && list.filter((g) => g.id === 'hnefatafl').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/hnefatafl/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    // neutral theme: the two sides are dark and light, nothing military reaches the screen
    ok(!/\b(soldier|army|armies|attacker|defender|warrior|viking|war|battle|enemy|siege|raid)/i.test(JSON.stringify(gm) + enBlock),
      'the English texts carry no military wording');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, c) => { const P1 = lab(a), Q = lab(c); return Math.hypot(P1[0] - Q[0], P1[1] - Q[1], P1[2] - Q[2]); };
    const others = list.filter((g) => g.id !== 'hnefatafl');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 20000, 'the Hnefatafl tests finish in under 20 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testHnefatafl };
};
