'use strict';
// #1789: Jungle Chess (Dou Shou Qi), the 7×9 animal capture game
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testJungleChess() {
    head('Jungle Chess (#1789)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('junglechess', 'JungleEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/junglechess/index.html'), 'utf8');
    const core = T.awardCore();

    const sq = (r, c) => r * 7 + c;
    // pieces: [side, rank, row, column]; rows count from the top, row 0 is the rival's back row
    const pos = (list, turn) => {
      const S = E.newState('2p', 'medium');
      S.board = new Array(63).fill(0);
      list.forEach((q) => { S.board[sq(q[2], q[3])] = q[1] + (q[0] === 2 ? 10 : 0); });
      S.turn = turn || 1;
      return S;
    };
    const go = (S, a, b) => E.apply(S, { from: sq(a[0], a[1]), to: sq(b[0], b[1]) });
    const can = (S, a, b) => E.isLegal(S, { from: sq(a[0], a[1]), to: sq(b[0], b[1]) });
    // two kings' worth of idle animals so a bare test position is never ended by "no pieces left"
    const idle = [[1, 2, 8, 0], [2, 2, 0, 6]];

    // the start
    const S0 = E.newState('2p', 'medium');
    ok(E.W === 7 && E.H === 9 && S0.board.length === 63 && E.countOf(S0.board, 1) === 8 && E.countOf(S0.board, 2) === 8 && S0.turn === 1,
      'a 7×9 board, eight animals each, the player moves first');
    const ranksOf = (p) => S0.board.filter((v) => v && E.own(v) === p).map(E.rk).sort((a, b) => a - b).join('');
    ok(ranksOf(1) === '12345678' && ranksOf(2) === '12345678', 'each side holds one animal of every rank from rat to elephant');
    ok(E.WATER.filter(Boolean).length === 12 && E.TRAPOF.filter((x) => x === 1).length === 3 && E.TRAPOF.filter((x) => x === 2).length === 3 && E.DEN[1] === 59 && E.DEN[2] === 3,
      'two lakes of six squares, three traps and one den for each side');
    ok(S0.board[E.DEN[1]] === 0 && S0.board[E.DEN[2]] === 0 && E.WATER.every((w, i) => !w || !S0.board[i]), 'dens and lakes start empty');

    // taking by rank
    const A = pos([[1, 5, 6, 3], [2, 5, 5, 3], [2, 4, 6, 4], [2, 6, 6, 2]].concat(idle));
    ok(can(A, [6, 3], [5, 3]) && can(A, [6, 3], [6, 4]) && !can(A, [6, 3], [6, 2]), 'an animal takes an equal or lower rank and cannot take a higher one');
    // rat and elephant
    const R = pos([[1, 1, 6, 3], [2, 8, 5, 3], [1, 8, 6, 5], [2, 1, 6, 6]].concat([[2, 2, 0, 6], [1, 2, 8, 0]]));
    ok(can(R, [6, 3], [5, 3]) && !can(R, [6, 5], [6, 6]), 'the rat takes the elephant and the elephant never takes the rat');
    const R2 = pos([[2, 1, 4, 0], [1, 8, 5, 0]].concat(idle), 2);
    ok(can(R2, [4, 0], [5, 0]), 'the rat takes the elephant from either side');
    const R3 = pos([[1, 1, 6, 3], [2, 2, 5, 3], [2, 1, 6, 4]].concat([[2, 3, 0, 6], [1, 2, 8, 0]]));
    ok(can(R3, [6, 3], [6, 4]) && !can(R3, [6, 3], [5, 3]), 'a rat takes another rat but not a cat');

    // water: only rats go in, and a rat in the water and a land piece cannot touch each other
    const W1 = pos([[1, 7, 2, 1], [1, 1, 2, 2], [2, 2, 0, 6]].concat([[1, 2, 8, 0]]));
    ok(!can(W1, [2, 1], [3, 1]) && can(W1, [2, 2], [3, 2]), 'only a rat can step into a lake');
    const W2 = pos([[1, 1, 3, 1], [2, 2, 2, 1], [2, 1, 3, 2]].concat([[1, 2, 8, 0]]));
    ok(!can(W2, [3, 1], [2, 1]) && can(W2, [3, 1], [3, 2]), 'a rat in the water cannot take a land piece but can take a rat in the water');
    const W3 = pos([[1, 2, 2, 1], [2, 1, 3, 1], [2, 2, 0, 6]], 1);
    ok(!can(W3, [2, 1], [3, 1]), 'a land piece cannot take a rat that is in the water');

    // jumps
    const J = pos([[1, 7, 2, 1], [2, 5, 2, 4]].concat([[2, 2, 0, 6], [1, 2, 8, 0]]));
    ok(can(J, [2, 1], [6, 1]) && E.targets(J.board, sq(2, 1)).includes(sq(6, 1)), 'a lion jumps down a lake column to the first land square');
    const J2 = pos([[1, 7, 2, 1], [2, 5, 6, 1], [2, 2, 0, 6], [1, 2, 8, 0]]);
    ok(can(J2, [2, 1], [6, 1]), 'the jump may end in a capture of an equal or lower rank');
    const J3 = pos([[1, 6, 3, 0], [2, 3, 3, 3], [2, 2, 0, 6], [1, 2, 8, 0]]);
    ok(can(J3, [3, 0], [3, 3]), 'a tiger jumps along a row over two lakes squares');
    const J4 = pos([[1, 7, 2, 1], [2, 1, 4, 1], [2, 2, 0, 6], [1, 2, 8, 0]]);
    ok(!E.targets(J4.board, sq(2, 1)).includes(sq(6, 1)), 'a rat in the water blocks the jump');
    const J5 = pos([[1, 5, 2, 1], [2, 2, 0, 6], [1, 2, 8, 0]]);
    ok(!E.targets(J5.board, sq(2, 1)).includes(sq(6, 1)), 'only a lion or a tiger can jump');
    const J6 = pos([[1, 7, 2, 1], [1, 3, 6, 1], [2, 2, 0, 6], [1, 2, 8, 0]]);
    ok(!E.targets(J6.board, sq(2, 1)).includes(sq(6, 1)), 'a jump cannot land on your own piece');

    // traps and dens
    const T1 = pos([[1, 8, 1, 3], [2, 1, 0, 2], [2, 2, 0, 6], [1, 2, 8, 0]]);
    ok(E.eff(T1.board[sq(1, 3)], sq(1, 3)) === 0 && E.TRAPOF[sq(1, 3)] === 2 && E.TRAPOF[sq(0, 2)] === 2 && E.TRAPOF[sq(0, 4)] === 2, 'the three squares around the rival den are traps that strip an intruder of its rank');
    // an elephant of side 1 standing on side 2's trap (row 0, column 2) has no strength
    const TP = pos([[1, 8, 0, 2], [2, 1, 0, 1], [2, 2, 5, 6], [1, 2, 8, 0]], 2);
    ok(E.eff(TP.board[sq(0, 2)], sq(0, 2)) === 0 && can(TP, [0, 1], [0, 2]), 'a piece on a trap beside the rival den has rank zero: even a rat takes an elephant there');
    const TQ = pos([[2, 1, 0, 2], [1, 8, 0, 1], [1, 2, 8, 0]], 1);
    ok(E.eff(TQ.board[sq(0, 2)], sq(0, 2)) === 1 && E.canTake(TQ.board, sq(0, 1), sq(0, 2)) === false, 'your own trap protects: the rival rat standing on the trap beside the den keeps its rank');
    const TR = pos([[1, 8, 0, 2], [2, 1, 1, 2]].concat([[1, 2, 8, 0], [2, 3, 0, 6]]));
    ok(E.eff(TR.board[sq(0, 2)], sq(0, 2)) === 0 && E.movesOf(TR.board, 1).length > 0, 'the elephant on the trap is weak even beside rivals');

    // den
    const D1 = pos([[1, 3, 1, 3], [2, 2, 8, 0]].concat([[1, 2, 7, 6]]));
    D1.board[sq(1, 3)] = 3;
    ok(can(D1, [1, 3], [0, 3]), 'a piece may step into the rival den');
    const r = go(D1, [1, 3], [0, 3]);
    ok(r && D1.result && D1.result.winner === 1 && D1.result.why === 'den', 'entering the rival den wins the game');
    const D2 = pos([[1, 3, 7, 3], [2, 2, 0, 6]].concat([[1, 2, 6, 0]]));
    ok(!can(D2, [7, 3], [8, 3]), 'a piece can never enter its own den');
    const D3 = pos([[2, 3, 1, 3], [1, 2, 8, 0]].concat([[2, 2, 7, 6]]), 2);
    ok(can(D3, [1, 3], [0, 3]) === false && E.DEN[2] === 3, 'the den of side two belongs to side two');

    // last piece, no move
    const L1 = pos([[1, 5, 2, 2], [2, 3, 2, 3]], 1);
    go(L1, [2, 2], [2, 3]);
    ok(L1.result && L1.result.winner === 1 && L1.result.why === 'all', 'taking the last rival piece wins');
    // a side whose last animals are boxed in by the board edge and its own pieces cannot move
    const B2 = pos([[2, 2, 0, 0], [1, 8, 0, 1], [1, 8, 1, 0], [1, 3, 8, 6]], 1);
    go(B2, [8, 6], [7, 6]);
    ok(B2.result && B2.result.winner === 1 && B2.result.why === 'blocked', 'a side with no legal move loses');

    // quiet and repeat
    const Q = pos([[1, 8, 8, 0], [2, 8, 0, 6]]);
    Q.quiet = E.QUIET - 1;
    go(Q, [8, 0], [7, 0]);
    ok(Q.result && Q.result.why === 'quiet' && Q.result.winner === 0, 'after the quiet limit equal sets are a draw');
    const Q2 = pos([[1, 8, 8, 0], [1, 1, 8, 1], [2, 8, 0, 6]]);
    Q2.quiet = E.QUIET - 1;
    go(Q2, [8, 0], [7, 0]);
    ok(Q2.result && Q2.result.why === 'quiet' && Q2.result.winner === 1, 'after the quiet limit the stronger remaining set wins');
    const RP = pos([[1, 8, 8, 0], [2, 8, 0, 6]]);
    const cyc = [[[8, 0], [7, 0]], [[0, 6], [1, 6]], [[7, 0], [8, 0]], [[1, 6], [0, 6]]];
    for (let k = 0; k < 8 && !RP.result; k++) go(RP, cyc[k % 4][0], cyc[k % 4][1]);
    ok(RP.result && RP.result.why === 'repeat', 'the same position a third time ends the game');

    // undo
    const U = E.newState('2p', 'medium');
    const before = U.board.join();
    const mv = E.movesOf(U.board, 1)[0];
    E.apply(U, { from: mv >> 6, to: mv & 63 });
    ok(U.turn === 2 && U.board.join() !== before && E.takeBack(U) && U.board.join() === before && U.turn === 1 && U.history.length === 0, 'taking a move back restores the board and the turn');
    const UA = E.newState('ai', 'easy');
    const m1 = E.movesOf(UA.board, 1)[0];
    E.apply(UA, { from: m1 >> 6, to: m1 & 63 });
    const m2 = E.aiMove(UA, 'easy', rng(3));
    E.apply(UA, m2);
    E.takeBack(UA);
    ok(UA.history.length === 0 && UA.turn === 1 && UA.board.join() === before, 'against the computer one undo takes back its reply and your move');
    const UC = pos([[1, 5, 6, 3], [2, 3, 5, 3], [2, 2, 0, 6], [1, 2, 8, 0]]);
    const bc = UC.board.join();
    go(UC, [6, 3], [5, 3]);
    E.undoOne(UC);
    ok(UC.board.join() === bc && UC.turn === 1, 'undoing a capture puts the animal back');

    // bots
    function play(a, b, seed, cap) {
      const S = E.newState('2p', 'medium'), r1 = rng(seed);
      let n = 0;
      while (!S.result && n < cap) {
        const mv2 = E.aiMove(S, S.turn === 1 ? a : b, r1);
        if (!mv2 || !E.apply(S, mv2)) return null;
        n++;
      }
      return { S, n };
    }
    const g1 = play('easy', 'easy', 1, 600), g2 = play('medium', 'easy', 2, 600);
    ok(g1 && g1.S.result && g2 && g2.S.result, 'two bots play a game to the end by the rules, easy against easy and medium against easy');
    const g3 = play('medium', 'medium', 5, 600);
    ok(g3 && g3.S.result && g3.n <= 400, 'a medium game ends in a sensible number of moves');
    const HS = E.newState('ai', 'hard');
    const th = Date.now();
    const hm = E.aiMove(HS, 'hard', rng(9));
    const hdt = Date.now() - th;
    ok(hm && E.isLegal(HS, hm) && hdt < 3000, 'the hard bot answers with a legal move in ' + hdt + ' ms');
    // a bot takes a den that is one step away, and takes a free elephant with a rat
    const NB = pos([[1, 3, 1, 3], [2, 2, 8, 6]], 1);
    const nb = E.aiMove(NB, 'medium', rng(1));
    ok(nb && nb.to === E.DEN[2], 'the bot walks into an open den when it can');
    const BC = pos([[2, 1, 4, 0], [1, 8, 5, 0], [1, 2, 8, 6], [2, 2, 0, 6]], 2);
    const bc2 = E.aiMove(BC, 'hard', rng(1));
    ok(bc2 && bc2.from === sq(4, 0) && bc2.to === sq(5, 0), 'the hard bot takes an elephant with its rat');

    // daily
    const d1 = E.dailyStart(rng(7)), d2 = E.dailyStart(rng(7)), d3 = E.dailyStart(rng(8));
    ok(d1.board.join() === d2.board.join() && d1.board.join() !== d3.board.join() && d1.turn === 1 && !d1.history.length && E.countOf(d1.board, 1) === 8 && E.countOf(d1.board, 2) === 8,
      'the daily opening depends only on its seed and keeps all sixteen animals');
    let safe = true;
    for (let s = 1; s <= 25; s++) {
      const D = E.dailyStart(rng(s));
      safe = safe && E.movesOf(D.board, 1).every((m) => !D.board[m & 63]);
    }
    ok(safe, 'no daily opening hands the first move a capture');

    // the page
    ok(/E\.apply\(T, \{ from:/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html), 'a save is replayed through the rules, the game saves as it goes and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.daily\('junglechess'/.test(html),
      'options behind a gear, a first-visit tutorial, the undo key and the daily seed');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['jc-win', 'jc-rat', 'jc-leap', 'jc-hard'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /jc: 'junglechess'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the four awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'junglechess');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && list.filter((g) => g.id === 'junglechess').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/junglechess/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(soldier|army|armies|war|battle|enemy|fight|kill)/i.test(JSON.stringify(gm) + (html.match(/\n      en: \{[\s\S]*?\n      \}/) || [''])[0]),
      'the English texts carry no military wording');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, c) => { const P1 = lab(a), Q3 = lab(c); return Math.hypot(P1[0] - Q3[0], P1[1] - Q3[1], P1[2] - Q3[2]); };
    const others = list.filter((g) => g.id !== 'junglechess');
    const nearestOf = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(!!gm && nearestOf(others.filter((g) => g.cat === 'board'))[1] >= 15 && nearestOf(others)[1] >= 8 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent differs from the board games by ΔE ≥ 15 and from all others by ≥ 8, and matches the page');
    require('../accent-exclusions').accentGuard(ok, others.concat([gm]), gm, dE, lum, 'junglechess');

    const dt = Date.now() - t0;
    ok(dt < 8000, 'the Jungle Chess group runs in under 8 seconds (' + dt + ' ms)');
  }

  return { testJungleChess };
};
