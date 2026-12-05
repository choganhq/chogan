'use strict';
// #1487: Ludus Latrunculorum, a modern reconstruction of the Roman capture game
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testLatrunculi() {
    head('Latrunculi (#1487)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('latrunculi', 'LatrunculiEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/latrunculi/index.html'), 'utf8');
    const core = T.awardCore();

    // a bare position: white (1) and black (2) stones on named squares, 'a8' is square 0
    const sq = (s) => (8 - Number(s[1])) * 8 + 'abcdefgh'.indexOf(s[0]);
    const pos = (ones, twos, turn) => {
      const S = E.newState('2p', 'medium');
      S.board = new Array(64).fill(0);
      ones.split(' ').forEach((s) => { S.board[sq(s)] = 1; });
      twos.split(' ').forEach((s) => { S.board[sq(s)] = 2; });
      S.turn = turn || 1;
      return S;
    };
    const mv = (S, a, b) => E.apply(S, { from: sq(a), to: sq(b) });
    const names = (list) => list.map((i) => 'abcdefgh'[i & 7] + (8 - (i >> 3))).sort().join(' ');

    // found by the check before release: an undone loss still earned the clean-win award
    ok(/if \(h\.t === 2 && h\.caps\.length\) S\.lost = true/.test(html) && html.includes("if (!S.lost) C.achievements.unlock('lt-clean')") && html.includes('lost: !!S.lost') && html.includes('S.lost = !!v.lost'),
      'taking a move back does not bring back the clean-win award, also after a reload');
    ok(!html.includes("C.t('seatOne')") && html.includes("C.t('playerN', { n: C.num(1) })"), 'both seats are named the same way');
    ok(html.includes('value: C.num(Math.ceil(S.history.length / 2))'), 'the result counts moves per side, not half-moves');

    const start = E.newState();
    ok(E.countOf(start.board, 1) === 8 && E.countOf(start.board, 2) === 8 && start.turn === 1 &&
      start.board.slice(0, 8).every((v) => v === 2) && start.board.slice(56).every((v) => v === 1), 'eight stones a side on its own back row, the first player moves first');
    ok(E.movesOf(start.board, 1).length === 48, 'every stone starts with six squares ahead (' + E.movesOf(start.board, 1).length + ' moves)');

    // movement: like a rook, never through or onto a stone, never diagonally
    const R = pos('d4 d6', 'f4 a1');
    ok(names(E.targets(R.board, sq('d4'))) === 'a4 b4 c4 d1 d2 d3 d5 e4', 'a stone runs along rows and columns until something stands in the way');
    ok(!E.isLegal(R, { from: sq('d4'), to: sq('e5') }) && !E.isLegal(R, { from: sq('d4'), to: sq('g4') }) && !E.isLegal(R, { from: sq('f4'), to: sq('f5') }),
      'no diagonal move, no jump and no moving out of turn');

    // capture by flanking
    const C1 = pos('b4 f1 h1', 'c4 h8 g8');
    ok(names(E.wouldTake(C1.board, sq('f1'), sq('d1'))) === '', 'standing near is not enough');
    const C2 = pos('b4 d1 h1', 'c4 h8 g8');
    const c2 = mv(C2, 'd1', 'd4');
    ok(c2 && names(c2.caps) === 'c4' && C2.board[sq('c4')] === 0, 'closing a stone in from two opposite sides takes it');
    const C3 = pos('b4 f4 d8', 'c4 e4 d1 h8', 1);
    ok(names(mv(C3, 'd8', 'd4').caps) === 'c4 e4', 'one move can take on two sides at once');
    const C4 = pos('a1 h1', 'c4 e4 h8', 1);
    C4.board[sq('d1')] = 1;
    const c4 = mv(C4, 'd1', 'd4');
    ok(c4 && c4.caps.length === 0 && C4.board[sq('d4')] === 1, 'moving between two enemy stones is safe');
    ok(!mv(C4, 'h8', 'h7').caps.length && C4.board[sq('d4')] === 1, 'and they do not take it by waiting there');
    const C5 = pos('a1 h1', 'b4 c4 h8', 1);
    C5.board[sq('d1')] = 1; C5.board[sq('a4')] = 1;
    ok(mv(C5, 'd1', 'd4').caps.length === 0, 'two stones in a row are not taken together');
    const K = pos('b8 a1 h1', 'a8 h5 g5', 1);
    const k = mv(K, 'a1', 'a7');
    ok(k && names(k.caps) === 'a8', 'a corner stone is taken by holding both squares beside it');

    // the end
    const W = pos('b4 d1', 'c4 h8');
    ok(mv(W, 'd1', 'd4').result.winner === 1 && W.result.why === 'stones', 'a side left with one stone has lost');
    const B = pos('a7 c8 b1', 'a8 b8', 1);
    const b = mv(B, 'b1', 'b7');
    ok(b && !b.caps.length && b.result && b.result.winner === 1 && b.result.why === 'blocked', 'a side with no move has lost, with nothing taken (' + (b && b.result && b.result.why) + ')');
    const N1 = pos('a1 b1', 'g8 h8 e8', 1);
    N1.quiet = E.QUIET - 1;
    const n1 = mv(N1, 'a1', 'a2');
    ok(n1.result && n1.result.why === 'quiet' && n1.result.winner === 2, 'after 30 quiet moves each the side with more stones wins');
    const P = pos('a1 b1', 'g8 h8', 1);
    const dance = [['a1', 'a2'], ['h8', 'h7'], ['a2', 'a1'], ['h7', 'h8']];
    let plies = 0;
    while (!P.result && plies < 20) { const m = dance[plies % 4]; mv(P, m[0], m[1]); plies++; }
    ok(P.result && P.result.why === 'repeat' && P.result.winner === 0 && plies === 8, 'a position standing for the third time ends the game, level counts being a draw (' + plies + ' plies)');

    // undo
    const U = pos('b4 d1 h1', 'c4 h8 g8');
    const before = JSON.stringify([U.board, U.turn, U.quiet]);
    mv(U, 'd1', 'd4');
    E.undoOne(U);
    ok(JSON.stringify([U.board, U.turn, U.quiet]) === before && !U.result && !U.history.length, 'undo puts back the move and the stone it took');
    const V = E.newState('ai', 'easy');
    mv(V, 'a1', 'a4'); mv(V, 'h8', 'h5');
    ok(E.takeBack(V) && V.turn === 1 && !V.history.length, 'against the computer one undo takes back its reply and your move');

    // the bot, and whole games by the real rules
    const play = (one, two, seed, check) => {
      const S = E.newState('2p', 'medium'), r = rng(seed);
      while (!S.result && S.history.length < 400) {
        const level = S.turn === 1 ? one : two;
        let m;
        if (level === 'random') { const all = E.movesOf(S.board, S.turn); const x = all[Math.floor(r() * all.length)]; m = { from: x >> 6, to: x & 63 }; }
        else m = E.aiMove(S, level, r);
        if (check && !E.isLegal(S, m)) return null;
        if (!E.apply(S, m)) return null;
      }
      return S;
    };
    const tally = (one, two, n) => {
      const out = { won: 0, ended: 0, stones: 0, longest: 0 };
      for (let g = 0; g < n; g++) {
        const S = play(one, two, 1487 + g, true);
        if (!S || !S.result) continue;
        out.ended++;
        if (S.result.winner === 1) out.won++;
        if (S.result.why === 'stones') out.stones++;
        out.longest = Math.max(out.longest, S.history.length);
      }
      return out;
    };
    const mr = tally('medium', 'random', 8);
    ok(mr.ended === 8 && mr.won === 8 && mr.stones >= 5, 'a medium bot beats random moves by legal play alone, mostly by taking the stones (' + mr.won + '/8, ' + mr.stones + ' by stones)');
    const me = tally('medium', 'easy', 8);
    ok(me.ended === 8 && me.won >= 6, 'medium beats easy (' + me.won + ' of 8)');
    ok(Math.max(mr.longest, me.longest) <= 250, 'every game ends well inside a session (longest ' + Math.max(mr.longest, me.longest) + ' plies)');
    // hard is timed on one move only: whole games of it are too slow for CI
    const H = E.newState('2p', 'hard');
    const th = Date.now(), hm = E.aiMove(H, 'hard', rng(4));
    ok(!!hm && E.isLegal(H, hm) && Date.now() - th < 3000, 'hard answers with a legal move within its position budget (' + (Date.now() - th) + ' ms)');

    const A = pos('b4 d1 h1 g1', 'c4 h8 g8 a8', 1);
    A.mode = 'ai';
    ok(['medium', 'hard'].every((l) => { const m = E.aiMove(A, l, rng(5)); return E.wouldTake(A.board, m.from, m.to).length > 0; }), 'medium and hard take a stone that is there to take');
    const snapshot = JSON.stringify(A);
    E.aiMove(A, 'hard', rng(2));
    ok(JSON.stringify(A) === snapshot, 'thinking leaves the position as it was');

    // the daily game
    const d = (seed) => JSON.stringify(E.dailyStart(rng(seed)).board);
    const days = new Set();
    for (let s = 1; s <= 30; s++) days.add(d(s));
    ok(d(9) === d(9) && days.size >= 25, 'the day fixes the opening, and days differ (' + days.size + ' of 30)');
    let safe = true;
    for (let s = 1; s <= 30; s++) {
      const D = E.dailyStart(rng(s));
      safe = safe && D.turn === 1 && !D.history.length && E.countOf(D.board, 1) === 8 && E.countOf(D.board, 2) === 8 &&
        E.movesOf(D.board, 1).every((m) => !E.wouldTake(D.board, m >> 6, m & 63).length);
    }
    ok(safe, 'no daily opening hands the first move a capture');

    // the page
    ok(/E\.apply\(T, \{ from: m\[0\], to: m\[1\] \}\)/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html),
      'a save is replayed through the rules, the game saves as it goes and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /reduceMotion\(\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.daily\('latrunculi'/.test(html),
      'options behind a gear, a first-visit tutorial, reduced motion, the undo key and the daily seed');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['lt-win', 'lt-double', 'lt-clean', 'lt-hard'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /lt: 'latrunculi'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the four awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'latrunculi');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && list.filter((g) => g.id === 'latrunculi').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/latrunculi/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    // neutral theme: the historical name aside, nothing military reaches the screen
    ok(!/\b(soldier|army|armies|legion|war|battle|enemy|brigand|mercenar)/i.test(JSON.stringify(gm) + (html.match(/\n      en: \{[\s\S]*?\n      \}/) || [''])[0]),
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
    const others = list.filter((g) => g.id !== 'latrunculi');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 20000, 'the Latrunculi tests finish in under 20 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testLatrunculi };
};
