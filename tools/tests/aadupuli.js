'use strict';
// #1696: Aadu Puli Aatam, goats and tigers on a 21-point triangle-over-lines board
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testAaduPuli() {
    head('Aadu Puli Aatam (#1696)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('aadupuli', 'AaduPuliEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/aadupuli/index.html'), 'utf8');
    const core = T.awardCore();

    // points: 0 is the apex, row r (1 to 4) column c (0 to 4) is 1 + (r - 1) * 5 + c
    const P = (r, c) => 1 + (r - 1) * 5 + c;
    // a bare position: lists of goat and tiger points, goats still in hand, goats taken
    const pos = (goats, tigers, turn, unplaced, captured) => {
      const S = E.newState('2p', 'medium');
      S.board = new Array(21).fill(0);
      goats.forEach((i) => { S.board[i] = 1; });
      tigers.forEach((i) => { S.board[i] = 2; });
      S.turn = turn || 1; S.unplaced = unplaced || 0; S.captured = captured || 0;
      return S;
    };
    const mv = (S, a, b) => E.apply(S, { from: a, to: b });

    // the board: 21 points, five lines down and four across, every point has its neighbours
    ok(E.N === 21 && E.LINES.length === 9 && E.LINES.slice(0, 5).every((L) => L.length === 5 && L[0] === 0) && E.LINES.slice(5).every((L) => L.length === 5),
      'the board has 21 points, five lines from the apex and four across');
    ok(E.ADJ.every((a, i) => a.length >= 2 && a.every((j) => E.ADJ[j].indexOf(i) >= 0)) && E.ADJ[0].length === 5 && E.ADJ[P(2, 2)].length === 4,
      'neighbours are mutual, the apex has five and an inner point four');

    // the start
    const start = E.newState();
    ok(E.countGoats(start) === 0 && start.unplaced === 15 && start.turn === 1 && start.captured === 0 && start.board.filter((v) => v === 2).join() === '2,2,2' &&
      [0, P(1, 1), P(1, 3)].every((i) => start.board[i] === 2), 'three tigers (the apex and two row-one points), fifteen goats in hand, goats move first');
    ok(E.movesOf(start, 1).length === 18, 'the goats may put a piece on any of the 18 empty points (' + E.movesOf(start, 1).length + ')');

    // placing: one goat per turn on an empty point, nothing moves yet
    const p1 = mv(start, -1, P(2, 2));
    ok(p1 && start.board[P(2, 2)] === 1 && start.unplaced === 14 && start.turn === 2 && start.history[0].irr === true, 'a goat is put on an empty point and the turn passes');
    const bad = E.newState();
    ok(!E.isLegal(bad, { from: -1, to: 0 }) && !E.isLegal(bad, { from: 3, to: 4 }) && !E.isLegal(bad, { from: -1, to: 21 }), 'no placing on a tiger, no moving a goat before all fifteen are down, no point off the board');
    const mid = pos([P(2, 2)], [0, 2, 4], 1, 3);
    ok(!E.isLegal(mid, { from: P(2, 2), to: P(2, 3) }) && E.isLegal(mid, { from: -1, to: P(2, 3) }), 'while goats are in hand a goat turn is only a placing');

    // goats step along a line to an empty neighbour once all are down, never jump or take
    const G = pos([P(2, 2), P(3, 2)], [0], 1, 0);
    ok(E.isLegal(G, { from: P(2, 2), to: P(2, 3) }) && !E.isLegal(G, { from: P(2, 2), to: P(3, 2) }) && !E.isLegal(G, { from: P(2, 2), to: P(4, 2) }) &&
      !E.isLegal(G, { from: P(2, 2), to: P(1, 1) }) && !E.isLegal(G, { from: 0, to: 1 }),
      'a goat steps one point along a line to an empty point: not onto a piece, not two points, not off the lines, not a tiger');

    // tigers step and jump
    const J = pos([P(1, 2)], [0], 2, 0);
    ok(E.isLegal(J, { from: 0, to: P(1, 0) }) && E.isLegal(J, { from: 0, to: P(2, 2) }) && E.targets(J, 0).indexOf(P(2, 2)) >= 0 && !E.isLegal(J, { from: 0, to: P(1, 2) }),
      'a tiger steps to an empty neighbour or jumps the goat beside it to the empty point behind');
    const J1 = pos([P(1, 2)], [0], 2, 0);
    const r1 = mv(J1, 0, P(2, 2));
    ok(r1 && r1.over === P(1, 2) && J1.board[P(1, 2)] === 0 && J1.board[P(2, 2)] === 2 && J1.captured === 1 && J1.turn === 1 && J1.history[0].irr === true,
      'a jump takes the goat, counts it and passes the turn (one jump per turn, no chain)');
    const J2 = pos([P(1, 2), P(2, 2)], [0], 2, 0);
    ok(!E.isLegal(J2, { from: 0, to: P(2, 2) }) && !E.isLegal(J2, { from: 0, to: P(3, 2) }) && !E.isLegal(J2, { from: 0, to: P(3, 2) }), 'no jump onto an occupied point, no jump over two goats in a row');
    const J3 = pos([], [0], 2, 0);
    ok(!E.isLegal(J3, { from: 0, to: P(2, 2) }), 'no jump over an empty point');
    const J4 = pos([P(1, 1)], [P(1, 0)], 2, 0);
    ok(E.isLegal(J4, { from: P(1, 0), to: P(1, 2) }) && !E.isLegal(J4, { from: P(1, 0), to: P(2, 1) }), 'a jump runs along a line only, across the row here but not off it');
    const J5 = pos([P(1, 2), P(2, 3)], [0], 2, 0);
    mv(J5, 0, P(2, 2));
    ok(J5.turn === 1 && J5.captured === 1 && J5.board[P(2, 3)] === 1, 'a tiger that could jump again must wait for its next turn');
    const J6 = pos([P(1, 2)], [0], 1, 0);
    ok(!E.isLegal(J6, { from: 0, to: P(2, 2) }), 'the goat side cannot move a tiger');

    // how a game ends
    const W5 = pos([P(1, 2)], [0], 2, 0, 4);
    const w5 = mv(W5, 0, P(2, 2));
    ok(w5.result && w5.result.winner === 2 && w5.result.why === 'captured' && W5.result.winner === 2, 'the fifth goat taken wins for the tigers');
    const goatsIn = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, P(3, 0)];
    const TR = pos(goatsIn, [0], 1, 0);
    const tr = mv(TR, P(3, 0), P(4, 0));
    ok(tr.result && tr.result.winner === 1 && tr.result.why === 'trapped', 'a tiger with no step and no jump left loses the game for the tigers: the goats win');
    const BL = pos([P(4, 4)], [P(4, 3), P(3, 3)], 2, 0);
    const bl = mv(BL, P(3, 3), P(3, 4));
    ok(bl.result && bl.result.winner === 2 && bl.result.why === 'blocked', 'goats with no step left lose');
    const RP = pos([P(4, 0)], [0], 1, 0);
    let ply = 0;
    const loop = [[P(4, 0), P(4, 1)], [0, 1], [P(4, 1), P(4, 0)], [1, 0]];
    while (!RP.result && ply < 30) { const m = loop[ply % 4]; if (!mv(RP, m[0], m[1])) break; ply++; }
    ok(RP.result && RP.result.winner === 0 && RP.result.why === 'repeat' && ply === 9, 'the third time the same position comes up it is a draw (after ply ' + ply + ')');
    ok(!E.isLegal(RP, { from: P(4, 0), to: P(4, 1) }) && !E.apply(RP, { from: P(4, 0), to: P(4, 1) }), 'nothing moves after the game is over');
    // a placement or a capture can never be undone, so it resets the count
    const RS = pos([P(4, 0)], [0, P(1, 1)], 1, 1);
    mv(RS, -1, 20);
    ok(E.seen(RS) === 1, 'a placing starts the repetition count again');

    // undo and take back
    const U = pos([P(1, 2), P(3, 3)], [0], 2, 0);
    const before = JSON.stringify([U.board, U.turn, U.captured]);
    mv(U, 0, P(2, 2));
    E.undoOne(U);
    ok(JSON.stringify([U.board, U.turn, U.captured]) === before && !U.history.length && !U.result, 'undo puts back the goat a jump took and the count');
    const UP = E.newState();
    mv(UP, -1, 6);
    E.undoOne(UP);
    ok(UP.unplaced === 15 && E.countGoats(UP) === 0 && UP.turn === 1 && !E.undoOne(UP), 'undo takes a placed goat back into the hand, and stops at the start');
    const V = E.newState('ai', 'easy', 2);
    ok(V.you === 2 && !E.takeBack(V), 'as the tigers there is nothing to take back before your first move');
    E.apply(V, E.aiMove(V, 'easy', rng(3)));
    ok(!E.takeBack(V) && V.history.length === 1, 'the computer\'s opening stays');
    const first = E.movesOf(V, 2)[0];
    E.apply(V, { from: (first >> 5) - 1, to: first & 31 });
    E.apply(V, E.aiMove(V, 'easy', rng(4)));
    ok(E.takeBack(V) && V.history.length === 1 && V.turn === 2, 'one undo takes back its reply and your move');

    // a save is only the move list: replaying it through the rules gives the same position
    const R = E.newState('2p', 'medium'), rr = rng(11);
    while (R.history.length < 60 && !R.result) { const m = E.aiMove(R, 'easy', rr); E.apply(R, m); }
    const again = E.newState('2p', 'medium');
    R.history.forEach((h) => E.apply(again, { from: h.from, to: h.to }));
    ok(R.history.length >= 20 && JSON.stringify(again.board) === JSON.stringify(R.board) && again.captured === R.captured && again.unplaced === R.unplaced,
      'replaying the moves of a game rebuilds its position');

    // the bot, and whole games by the real rules (the test bot picks any legal move)
    const play = (one, two, seed) => {
      const S = E.newState('2p', 'medium'), r = rng(seed);
      while (!S.result && S.history.length < 400) {
        const level = S.turn === 1 ? one : two;
        let m;
        if (level === 'random') {
          const all = E.movesOf(S, S.turn), x = all[Math.floor(r() * all.length)];
          m = S.turn === 1 && S.unplaced > 0 ? { from: -1, to: x } : { from: (x >> 5) - 1, to: x & 31 };
        } else m = E.aiMove(S, level, r);
        if (!m || !E.isLegal(S, m) || !E.apply(S, m)) return null;
      }
      return S;
    };
    const tally = (one, two, n, side) => {
      const out = { won: 0, drawn: 0, ended: 0, longest: 0 };
      for (let g = 0; g < n; g++) {
        const S = play(one, two, 1696 + g);
        if (!S || !S.result) continue;
        out.ended++;
        if (S.result.winner === side) out.won++;
        else if (S.result.winner === 0) out.drawn++;
        out.longest = Math.max(out.longest, S.history.length);
      }
      return out;
    };
    const rr0 = tally('random', 'random', 20, 2);
    ok(rr0.ended === 20, 'twenty games of random legal moves all reach a result (longest ' + rr0.longest + ' plies)');
    const gr = tally('medium', 'random', 4, 1), tr2 = tally('random', 'medium', 4, 2);
    // random tigers shuffle about, so the goats may run into a third repetition: that is a draw, never a loss
    ok(gr.ended === 4 && gr.won + gr.drawn === 4 && gr.won >= 2 && tr2.ended === 4 && tr2.won === 4,
      'medium never loses to random moves and the tigers beat random goats every time (goats ' + gr.won + ' won, ' + gr.drawn + ' drawn of 4; tigers ' + tr2.won + '/4)');
    const ge = tally('medium', 'easy', 3, 1), te = tally('easy', 'medium', 3, 2);
    ok(ge.ended === 3 && te.ended === 3 && ge.won + te.won >= 5, 'medium beats easy from either side (' + (ge.won + te.won) + ' of 6)');
    const longest = Math.max(rr0.longest, gr.longest, tr2.longest, ge.longest, te.longest);
    ok(longest <= 300, 'every game ends well inside a session (longest ' + longest + ' plies)');
    // hard is timed on single moves only: whole games of it are too slow for CI
    const H = E.newState('2p', 'hard');
    let th = Date.now(), hm = E.aiMove(H, 'hard', rng(4));
    const tOpen = Date.now() - th;
    E.apply(H, hm);
    th = Date.now(); hm = E.aiMove(H, 'hard', rng(5));
    const tReply = Date.now() - th;
    ok(!!hm && E.isLegal(H, hm) && tOpen < 3000 && tReply < 3000, 'hard answers with legal moves within its position budget (' + tOpen + ' and ' + tReply + ' ms)');

    // tactics every level must see
    const TK = pos([P(1, 2)], [0, P(4, 0)], 2, 0, 4);
    ok(['easy', 'medium', 'hard'].every((l) => { const m = E.aiMove(TK, l, rng(7)); return m.from === 0 && m.to === P(2, 2); }), 'every level takes the fifth goat when it can');
    const TG = pos([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, P(3, 0)], [0], 1, 0);
    ok(['easy', 'medium', 'hard'].every((l) => { const m = E.aiMove(TG, l, rng(8)); return m.from === P(3, 0) && m.to === P(4, 0); }), 'every level closes the last tiger in when it can');
    const SAFE = pos([P(1, 2), P(3, 1)], [0, P(4, 4)], 1, 0);
    const takes = (S) => E.movesOf(S, 2).some((x) => {
      const C2 = E.newState('2p', 'medium');
      C2.board = S.board.slice(); C2.turn = 2; C2.unplaced = 0;
      E.apply(C2, { from: (x >> 5) - 1, to: x & 31 });
      return C2.captured > 0;
    });
    const T0 = E.newState('2p', 'medium'); T0.board = SAFE.board.slice(); T0.unplaced = 0; T0.turn = 2;
    ok(takes(T0), 'in the test position the apex tiger can take the goat beside it');
    ok(['medium', 'hard'].every((l) => {
      const m = E.aiMove(SAFE, l, rng(9)), T2 = E.newState('2p', 'medium');
      T2.board = SAFE.board.slice(); T2.unplaced = 0; T2.turn = 1;
      E.apply(T2, m);
      return !takes(T2);
    }), 'medium and hard never leave a goat open to a jump when one move avoids it');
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
    ok(/21 points/.test(enBlock) && /fifteen goats/.test(enBlock) && /three tigers/i.test(enBlock) && /no chain jumps/.test(enBlock) && /five goats/.test(enBlock),
      'the help names the rule set it follows: the 21-point board, the pieces, the jump and the win');
    const ids = ['adp-win', 'adp-hard', 'adp-goats', 'adp-tigers'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /adp: 'aadupuli'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the four awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'aadupuli');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && list.filter((g) => g.id === 'aadupuli').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/aadupuli/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('fill="' + gm.soft + '"') > 0, 'the icon sits on the game\'s soft tint');
    // neutral theme: goats and tigers, nothing military reaches the screen
    ok(!/\b(soldier|army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill)/i.test(JSON.stringify(gm) + enBlock),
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
    const others = list.filter((g) => g.id !== 'aadupuli');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 20000, 'the Aadu Puli Aatam tests finish in under 20 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testAaduPuli };
};
