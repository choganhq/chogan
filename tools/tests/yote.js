'use strict';
// #1711: Yoté, the West African capture game on a 6×5 board
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testYote() {
    head('Yoté (#1711)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('yote', 'YoteEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/yote/index.html'), 'utf8');
    const core = T.awardCore();

    // a bare position: white (1) and black (2) pieces on named squares, 'a1' is square 0, 'f5' square 29
    const sq = (s) => (Number(s[1]) - 1) * 6 + 'abcdef'.indexOf(s[0]);
    const pos = (ones, twos, turn, h1, h2) => {
      const S = E.newState('2p', 'medium');
      S.board = new Array(30).fill(0);
      ones.split(' ').filter(Boolean).forEach((s) => { S.board[sq(s)] = 1; });
      twos.split(' ').filter(Boolean).forEach((s) => { S.board[sq(s)] = 2; });
      S.hand = [0, h1 || 0, h2 || 0];
      S.turn = turn || 1;
      return S;
    };
    const drop = (S, a) => E.apply(S, { t: 'd', to: sq(a) });
    const step = (S, a, b) => E.apply(S, { t: 's', from: sq(a), to: sq(b) });
    const jump = (S, a, b, take) => E.apply(S, { t: 'j', from: sq(a), to: sq(b), take: take ? sq(take) : -1 });
    const names = (list) => list.map((i) => 'abcdef'[i % 6] + (Math.floor(i / 6) + 1)).sort().join(' ');
    const total = (S, p) => E.totalOf(S.board, S.hand, p);

    // found by the check before release: an undone loss still earned the clean-win award
    ok(/if \(h\.t === 2 && h\.caps\.length\) S\.lost = true/.test(html) && html.includes("if (!S.lost) C.achievements.unlock('yo-clean')") && html.includes('lost: !!S.lost') && html.includes('S.lost = !!v.lost'),
      'taking a move back does not bring back the clean-win award, also after a reload');
    ok(!html.includes("C.t('seatOne')") && html.includes("C.t('playerN', { n: C.num(1) })"), 'both seats are named the same way');
    ok(html.includes('value: C.num(Math.ceil(S.history.length / 2))'), 'the result counts moves per side, not half-moves');

    // the start: six columns by five rows, everything in hand
    const start = E.newState();
    ok(E.COLS === 6 && E.ROWS === 5 && start.board.length === 30 && start.board.every((v) => v === 0) && start.hand[1] === 12 && start.hand[2] === 12 && start.turn === 1,
      'a 6×5 board that starts empty, twelve pieces in each hand, the first player moves first');
    const first = E.legal(start.board, start.hand, 1);
    ok(first.length === 30 && first.every((m) => m.t === 'd'), 'the first move can only be a placing, on any of the 30 squares');

    // placing
    const D = E.newState('2p', 'medium');
    drop(D, 'c3');
    ok(D.board[sq('c3')] === 1 && D.hand[1] === 11 && D.hand[2] === 12 && D.turn === 2 && total(D, 1) === 12, 'placing puts a piece from the hand on the board and passes the turn; the total stays twelve');
    ok(!drop(D, 'c3') && D.turn === 2, 'a square that is taken cannot be placed on');
    const NH = pos('c3', 'a1', 1, 0, 0);
    ok(!drop(NH, 'd4') && NH.turn === 1, 'with the hand empty nothing can be placed');

    // stepping: one square along a row or column, never diagonally, never onto a piece
    const R = pos('c3 d3', 'c4', 1, 0, 0);
    ok(names(E.stepsFrom(R.board, sq('c3'))) === 'b3 c2' && names(E.stepsFrom(R.board, sq('f5'))) === 'e5 f4', 'a piece steps to the free squares beside it, and a corner has two');
    ok(!step(R, 'c3', 'b2') && !step(R, 'c3', 'a3') && !step(R, 'c3', 'd3') && !step(R, 'a1', 'a2') && R.turn === 1, 'no diagonal step, no step of two, no step onto a piece, no step of a piece that is not yours');
    ok(step(R, 'c3', 'b3') && R.board[sq('b3')] === 1 && R.board[sq('c3')] === 0, 'a legal step moves the piece');

    // the board is not a cylinder: the end of a row does not continue on the next one
    const WR = pos('f2', 'a3', 1, 0, 0);
    ok(!E.stepsFrom(WR.board, sq('f2')).includes(sq('a3')) && E.jumpsFrom(WR.board, sq('f2')).length === 0, 'rows do not wrap round: the last square of a row is not next to the first of the next');
    const EDGE = pos('e2', 'f2', 1, 0, 0);
    ok(E.jumpsFrom(EDGE.board, sq('e2')).length === 0, 'a piece against the edge cannot be jumped');

    // capturing: jump over a neighbour onto the empty square behind it, and remove a second piece of your choice
    const J = pos('b2', 'c2 a5 e4', 1, 0, 0);
    const jm = E.legal(J.board, J.hand, 1).filter((m) => m.t === 'j');
    ok(jm.length === 2 && jm.every((m) => m.from === sq('b2') && m.to === sq('d2') && m.over === sq('c2')) && names(jm.map((m) => m.take)) === 'a5 e4',
      'a jump has one move for every other enemy piece that may go with it');
    ok(!jump(J, 'b2', 'd2') && !jump(J, 'b2', 'd2', 'c2') && !jump(J, 'b2', 'd2', 'b2') && !jump(J, 'b2', 'd2', 'd1') && J.turn === 1,
      'the second piece must be given, must be an enemy piece on the board and cannot be the one jumped');
    const j1 = jump(J, 'b2', 'd2', 'e4');
    ok(j1 && names(j1.caps) === 'c2 e4' && J.board[sq('d2')] === 1 && J.board[sq('b2')] === 0 && J.board[sq('c2')] === 0 && J.board[sq('e4')] === 0 && J.board[sq('a5')] === 2 && total(J, 2) === 1,
      'a capture takes the jumped piece and the chosen one, and leaves the rest');
    const L = pos('b2', 'c2', 1, 0, 4);
    const l1 = jump(L, 'b2', 'd2');
    ok(l1 && names(l1.caps) === 'c2' && L.hand[2] === 4 && total(L, 2) === 4 && !L.result, 'with no other piece on the board only the jumped one goes: a piece in the hand cannot be taken');
    const O = pos('b2', 'c2 d2 a5', 1, 0, 0);
    ok(E.jumpsFrom(O.board, sq('b2')).length === 0, 'no jump onto an occupied square, and two pieces in a row are not jumped');
    const OWN = pos('b2 c2', 'a5', 1, 0, 0);
    ok(E.jumpsFrom(OWN.board, sq('b2')).length === 0, 'a piece of your own is not jumped');
    const V = pos('b2', 'c2 a5', 1, 4, 4);
    const vm = E.legal(V.board, V.hand, 1);
    ok(vm.some((m) => m.t === 'j') && vm.some((m) => m.t === 's') && vm.some((m) => m.t === 'd'), 'capturing is never forced: the other moves stay open');
    ok(E.jumpsFrom(pos('c3', 'c4 a1', 1, 0, 0).board, sq('c3')).length === 1 && E.jumpsFrom(pos('c3', 'c2 c1', 2, 0, 0).board, sq('c3')).length === 0,
      'jumping works up and down as well, and needs the square behind to be free');

    // the end
    const A = pos('b2 e5 f5 a5', 'c2', 1, 0, 0);
    const a = jump(A, 'b2', 'd2');
    ok(a && a.result && a.result.winner === 1 && a.result.why === 'all', 'taking the last piece, in the hand too, wins');
    const FEW = pos('b2 f5 f4', 'c2 a5 b5 e5', 1, 0, 0);
    const few = jump(FEW, 'b2', 'd2', 'a5');
    ok(few && few.result && few.result.winner === 0 && few.result.why === 'few' && total(FEW, 1) === 3 && total(FEW, 2) === 2, 'both sides down to three pieces or fewer is a draw');
    const NOT = pos('b2 f5 f4 f3', 'c2 a5 b5 e5', 1, 0, 0);
    ok(!jump(NOT, 'b2', 'd2', 'a5').result, 'with four pieces left on one side the game goes on');
    const B = pos('b1 a2 c1 a4', 'a1', 1, 0, 0);
    const b = step(B, 'a4', 'a3');
    ok(b && b.result && b.result.winner === 1 && b.result.why === 'blocked', 'a side with no move has lost (' + (b && b.result && b.result.why) + ')');
    const BH = pos('b1 a2 c1 a4', 'a1', 1, 0, 2);
    ok(!step(BH, 'a4', 'a3').result, 'a piece still in the hand is a move: placing is always possible');
    const Q = pos('a1 b1 e5 f5', 'a5 b5 c5 d5 e1', 1, 0, 0);
    Q.quiet = E.QUIET - 1;
    const q = step(Q, 'a1', 'a2');
    ok(q && q.result && q.result.why === 'quiet' && q.result.winner === 2, 'after the quiet limit the side with more pieces wins');
    const Q2 = pos('a1 b1', 'a5 b5', 1, 0, 0);
    Q2.quiet = E.QUIET - 1;
    ok(step(Q2, 'a1', 'a2').result.winner === 0, 'level counts at the limit are a draw');
    const Q3 = pos('a1 b1 f5 e5', 'a5 b5 c5 d5', 1, 2, 0);
    Q3.quiet = 10;
    drop(Q3, 'c1');
    ok(Q3.quiet === 0, 'placing or capturing starts the count again');
    step(Q3, 'a5', 'a4');
    ok(Q3.quiet === 1, 'a plain step counts one');

    // undo
    const U = pos('b2', 'c2 a5 e4', 1, 2, 0);
    const before = JSON.stringify([U.board, U.hand, U.turn, U.quiet]);
    jump(U, 'b2', 'd2', 'a5');
    E.undoOne(U);
    ok(JSON.stringify([U.board, U.hand, U.turn, U.quiet]) === before && !U.result && !U.history.length, 'undo puts back the move and both pieces it took');
    const UD = E.newState('2p');
    drop(UD, 'a1');
    E.undoOne(UD);
    ok(UD.hand[1] === 12 && UD.board[0] === 0, 'undoing a placing gives the piece back to the hand');
    const T1 = E.newState('ai', 'easy');
    drop(T1, 'a1'); drop(T1, 'f5');
    ok(E.takeBack(T1) && T1.turn === 1 && !T1.history.length, 'against the computer one undo takes back its reply and your move');

    // the bot, and whole games by the real rules
    const play = (one, two, seed, check) => {
      const S = E.newState('2p', 'medium'), r = rng(seed);
      while (!S.result && S.history.length < 500) {
        const level = S.turn === 1 ? one : two;
        let m;
        if (level === 'random') { const all = E.legal(S.board, S.hand, S.turn); m = all[Math.floor(r() * all.length)]; }
        else m = E.aiMove(S, level, r);
        if (!m) return null;
        if (check && !E.isLegal(S, m)) return null;
        if (!E.apply(S, m)) return null;
      }
      return S;
    };
    const tally = (one, two, n) => {
      const out = { won: 0, ended: 0, all: 0, longest: 0 };
      for (let g = 0; g < n; g++) {
        const S = play(one, two, 1711 + g, true);
        if (!S || !S.result) continue;
        out.ended++;
        if (S.result.winner === 1) out.won++;
        if (S.result.why === 'all') out.all++;
        out.longest = Math.max(out.longest, S.history.length);
      }
      return out;
    };
    const mr = tally('medium', 'random', 8);
    ok(mr.ended === 8 && mr.won === 8 && mr.all >= 5, 'a medium bot beats random moves by legal play alone, mostly by taking every piece (' + mr.won + '/8, ' + mr.all + ' by taking all)');
    const me = tally('medium', 'easy', 8);
    ok(me.ended === 8 && me.won >= 6, 'medium beats easy (' + me.won + ' of 8)');
    const rr = tally('random', 'random', 6);
    ok(rr.ended === 6 && rr.longest <= 500, 'random play against random play also reaches an end by the rules (' + rr.ended + ' of 6)');
    ok(Math.max(mr.longest, me.longest) <= 250, 'every game ends well inside a session (longest ' + Math.max(mr.longest, me.longest) + ' plies)');
    // hard is timed on one move only: whole games of it are too slow for CI
    const H = E.newState('2p', 'hard');
    for (const m of [['d', 'c3'], ['d', 'd3'], ['d', 'b2'], ['d', 'e4']]) drop(H, m[1]);
    const th = Date.now(), hm = E.aiMove(H, 'hard', rng(4));
    ok(!!hm && E.isLegal(H, hm) && Date.now() - th < 3000, 'hard answers with a legal move within its position budget (' + (Date.now() - th) + ' ms)');

    const AI = pos('b2 f5', 'c2 a5 e4 f1', 1, 3, 3);
    ok(['medium', 'hard'].every((l) => { const m = E.aiMove(AI, l, rng(5)); return m.t === 'j'; }), 'medium and hard take a piece that is there to take');
    const AB = pos('b2 a5', 'c2 a4 e4', 2, 3, 3);
    ok(['medium', 'hard'].every((l) => { const m = E.aiMove(AB, l, rng(6)); return m.t === 'j' && m.to === sq('b3') || m.t === 'j'; }), 'the computer also takes as the second player');
    const snapshot = JSON.stringify(AI);
    E.aiMove(AI, 'hard', rng(2));
    ok(JSON.stringify(AI) === snapshot, 'thinking leaves the position as it was');

    // a save is only the moves, in the form the page writes them, replayed through the rules
    const SV = play('medium', 'easy', 77, true);
    const kindOf = { d: 0, s: 1, j: 2 };
    const moves = SV.history.map((h) => [kindOf[h.kind], h.from, h.to, h.take]);
    const RP = E.newState('2p', 'medium');
    let replayed = true;
    for (const m of moves) replayed = replayed && !!E.apply(RP, { t: ['d', 's', 'j'][m[0]], from: m[1], to: m[2], take: m[3] });
    ok(moves.length > 10 && replayed && JSON.stringify(RP.board) === JSON.stringify(SV.board) && JSON.stringify(RP.hand) === JSON.stringify(SV.hand) && RP.turn === SV.turn,
      'the moves a save holds replay to the same position (' + moves.length + ' moves)');
    const bogus = E.newState('2p');
    ok(!E.apply(bogus, { t: 'j', from: 0, to: 2, take: 5 }) && !E.apply(bogus, { t: 's', from: 0, to: 1 }) && !E.apply(bogus, { t: 'x', to: 0 }), 'a damaged save cannot put a piece where the rules never could');

    // the daily game
    const d = (seed) => JSON.stringify(E.dailyStart(rng(seed)).board);
    const days = new Set();
    for (let s = 1; s <= 30; s++) days.add(d(s));
    ok(d(9) === d(9) && days.size >= 25, 'the day fixes the opening, and days differ (' + days.size + ' of 30)');
    let safe = true;
    for (let s = 1; s <= 30; s++) {
      const X = E.dailyStart(rng(s));
      safe = safe && X.turn === 1 && !X.history.length && total(X, 1) === 12 && total(X, 2) === 12 && X.hand[1] === 10 && X.hand[2] === 10 &&
        !E.anyJump(X.board, 1) && !E.anyJump(X.board, 2);
    }
    ok(safe, 'no daily opening hands either side a capture');

    // the page
    ok(/E\.apply\(T, \{ t: \['d', 's', 'j'\]\[m\[0\]\]/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html),
      'a save is replayed through the rules, the game saves as it goes and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /reduceMotion\(\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.daily\('yote'/.test(html),
      'options behind a gear, a first-visit tutorial, reduced motion, the undo key and the daily seed');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['yo-win', 'yo-clean', 'yo-hard'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /yo: 'yote'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the three awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'yote');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && list.filter((g) => g.id === 'yote').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/yote/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    // neutral theme: nothing military reaches the screen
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
    const others = list.filter((g) => g.id !== 'yote');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 20000, 'the Yoté tests finish in under 20 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testYote };
};
