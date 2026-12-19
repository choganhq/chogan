'use strict';
// #1732: Tic-tac-toe on 3×3, 4×4 and 4×4 + 2×2
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testTicTacToe() {
    head('Tic-Tac-Toe (#1732)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('tictactoe', 'TicTacToeEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/tictactoe/index.html'), 'utf8');
    const core = T.awardCore();

    // a bare board from rows of '.', 'x' (player 1) and 'o' (player 2)
    const B = (rows) => rows.join('').split('').map((c) => (c === 'x' ? 1 : c === 'o' ? 2 : 0));
    const sizeOf = { 3: 9, 4: 16, '4s': 16 };

    // the rules
    ok(E.VARIANTS.join() === '3,4,4s' && E.ROUNDS === 5 && E.NEED === 3, 'three boards, a match of five rounds, three wins take it');
    ok(E.winSets('3').length === 8 && E.winSets('4').length === 10 && E.winSets('4s').length === 19,
      'win sets: 8 lines on 3×3, 10 on 4×4, and 10 lines plus 9 squares on 4×4 + 2×2');
    ok(E.judge(B(['xxx', 'oo.', '...']), '3').winner === 1 && E.judge(B(['xxx', 'oo.', '...']), '3').kind === 'line', 'three in a row wins on 3×3');
    ok(E.judge(B(['xo.', 'xo.', 'x..']), '3').winner === 1 && E.judge(B(['o.x', '.xo', 'xo.']), '3').winner === 1, 'a column and a diagonal win on 3×3');
    ok(!E.judge(B(['xxx.', 'oo..', '....', '....']), '4').over && E.judge(B(['xxxx', 'oo..', '....', '....']), '4').winner === 1,
      'three in a row is not a win on 4×4, four is');
    const sqb = B(['....', '.xx.', '.xx.', '....']);
    ok(!E.judge(sqb, '4').over && E.judge(sqb, '4s').winner === 1 && E.judge(sqb, '4s').kind === 'square' && E.judge(sqb, '4s').cells.length === 4,
      'a 2×2 block of four marks wins only on the 4×4 + 2×2 board');
    ok(E.judge(B(['xoxo', 'xoxo', 'oxox', 'oxox']), '4').winner === 0 && E.judge(B(['xoxo', 'xoxo', 'oxox', 'oxox']), '4').over, 'a full board without a set is a draw');
    ok(E.judge(B(['xox', 'oxo', 'oxo']), '3').winner === 0 && E.judge(B(['xox', 'oxo', 'oxo']), '3').over, 'a full 3×3 board without a line is a draw');
    const P = E.newBoard('3');
    ok(E.place(P, '3', 4, 1) && P[4] === 1 && !E.place(P, '3', 4, 2) && !E.place(P, '3', 9, 1) && !E.place(P, '3', -1, 1) && !E.place(P, '3', 0, 3) && !E.place(P, '3', 0.5, 1),
      'a mark goes on a free square only; taken squares, off the board and a stranger are refused');
    const G = B(['xxx', 'oo.', '...']);
    ok(!E.place(G, '3', 8, 2) && G[8] === 0, 'nothing is placed after the game is won');

    // the empty board is a draw for every board with perfect play, so hard can never be beaten by force
    ok(E.value(E.newBoard('3'), '3', 1) === 0, '3×3 is a draw with perfect play');
    ok(E.value(B(['x...', '....', '....', '....']), '4', 2) === 0 && E.value(B(['x...', '....', '....', '....']), '4s', 2) === 0, '4×4 and 4×4 + 2×2 hold at a draw after the first move');

    // alpha-beta with its table gives the same value as a plain minimax on small positions
    const naive = (b, v, p) => {
      const j = E.judge(b, v);
      if (j.over) return j.winner === 0 ? 0 : j.winner === p ? 1 : -1;
      let best = -2;
      for (let i = 0; i < b.length; i++) if (!b[i]) { b[i] = p; best = Math.max(best, -naive(b, v, 3 - p)); b[i] = 0; }
      return best;
    };
    const random = (v, empties, seed) => {
      const r = rng(seed), b = E.newBoard(v), n = sizeOf[v];
      let p = 1;
      for (let guard = 0; guard < 500; guard++) {
        const free = b.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
        if (free.length <= empties) break;
        const i = free[Math.floor(r() * free.length)];
        b[i] = p;
        if (E.judge(b, v).over) { b[i] = 0; continue; }
        p = 3 - p;
      }
      return { b, p };
    };
    let agree = 0, wrong = 0;
    for (const v of ['3', '4', '4s']) for (let s = 1; s <= 25; s++) {
      const X = random(v, v === '3' ? 8 : 9, s * 7 + v.length);
      if (E.judge(X.b, v).over) continue;
      agree++;
      if (naive(X.b.slice(), v, X.p) !== E.value(X.b, v, X.p)) wrong++;
    }
    ok(agree >= 60 && wrong === 0, 'alpha-beta gives the value plain minimax gives on ' + agree + ' positions of all three boards');

    // hard never gives up the value: from the same positions each move it picks keeps the exact value
    let worsened = 0, tested = 0;
    for (const v of ['3', '4', '4s']) for (let s = 1; s <= 12; s++) {
      const X = random(v, v === '3' ? 7 : 10, s * 13 + v.length);
      if (E.judge(X.b, v).over) continue;
      const mv = E.aiMove(X.b, v, X.p, 'hard', rng(s));
      ok(mv >= 0 && X.b[mv] === 0, 'hard plays on a free square (' + v + ' #' + s + ')');
      const before = E.value(X.b, v, X.p), Y = X.b.slice();
      Y[mv] = X.p;
      const after = E.judge(Y, v).over ? (E.judge(Y, v).winner === X.p ? 1 : 0) : -E.value(Y, v, 3 - X.p);
      tested++;
      if (after < before) worsened++;
    }
    ok(tested >= 25 && worsened === 0, 'hard never plays a move that worsens the exact result (' + tested + ' positions)');

    // hard takes a win when there is one and blocks when it must
    ok(E.aiMove(B(['xx.', 'oo.', '...']), '3', 1, 'hard', rng(1)) === 2, 'hard completes its own line');
    ok(E.aiMove(B(['oo.', 'x..', 'x..']), '3', 1, 'hard', rng(1)) === 2, 'hard blocks the other side\'s line when it cannot win itself');
    ok(E.aiMove(B(['.xx.', '.xx.', 'o.o.', 'o...']).map((c, i) => c), '4s', 2, 'hard', rng(1)) >= 0, 'hard moves in a crowded 4×4 + 2×2 position');
    // a square one move from done is blocked
    const sqThreat = B(['....', '.xx.', '.x..', '....']);
    ok(E.aiMove(sqThreat, '4s', 2, 'hard', rng(2)) === 10, 'hard blocks the fourth corner of a 2×2 block');

    // medium and easy can be beaten: over a seeded sweep the bot as player 2 loses to a perfect first player at least once
    const play = (level, v, seed) => {
      const r = rng(seed), b = E.newBoard(v);
      let p = 1;
      while (!E.judge(b, v).over) {
        const m = p === 1 ? E.aiMove(b, v, 1, 'hard', r) : E.aiMove(b, v, 2, level, r);
        E.place(b, v, m, p);
        p = 3 - p;
      }
      return E.judge(b, v).winner;
    };
    for (const level of ['easy', 'medium']) {
      let lost = 0;
      for (let s = 1; s <= 20; s++) if (play(level, '3', s) === 1) lost++;
      ok(lost >= 5, level + ' bot is beatable: a perfect first player wins ' + lost + ' of 20 games');
    }
    let hardLost = 0;
    for (const v of ['3', '4', '4s']) for (let s = 1; s <= 4; s++) {
      const r = rng(s + 50), b = E.newBoard(v);
      let p = 1;
      // a random first player against hard as second
      while (!E.judge(b, v).over) {
        const m = p === 1 ? E.aiMove(b, v, 1, 'easy', r) : E.aiMove(b, v, 2, 'hard', r);
        E.place(b, v, m, p);
        p = 3 - p;
      }
      if (E.judge(b, v).winner === 1) hardLost++;
    }
    ok(hardLost === 0, 'a random player never beats hard');

    // time: the worst first moves stay short enough for a phone (the limit is generous, CI is slower)
    const tm = Date.now();
    E.aiMove(E.newBoard('4'), '4', 1, 'hard', rng(3));
    E.aiMove(E.newBoard('4s'), '4s', 1, 'hard', rng(3));
    E.aiMove(B(['x...', '.o..', '....', '....']), '4', 1, 'hard', rng(3));
    ok(Date.now() - tm < 3000, 'hard\'s first moves on 4×4 take under 3 s together (' + (Date.now() - tm) + ' ms)');

    // the match
    const M = (s) => E.matchState(s.split('').map(Number));
    ok(!M('').over && M('').left === 5 && !M('11').over && M('111').over && M('111').winner === 1 && M('22').over === false && M('222').winner === 2,
      'three round wins end a match');
    ok(M('1212').over === false && M('12120').over && M('12120').winner === 0 && M('12121').winner === 1 && M('00000').winner === 0 && M('00000').over,
      'five rounds end a match too: more wins takes it, level is a drawn match, and a draw counts as played');
    ok(M('1100').wins.join() === '2,0' && M('1100').draws === 2 && M('1100').left === 1, 'wins, draws and rounds left are counted');

    // the daily opening: fixed by the day, valid, the first player to move
    const open = (seed) => JSON.stringify(E.dailyOpening(rng(seed), '4s'));
    const days = new Set();
    for (let s = 1; s <= 30; s++) days.add(open(s));
    ok(open(5) === open(5) && days.size >= 25, 'the day fixes the opening, and days differ (' + days.size + ' of 30)');
    let fair = true;
    for (let s = 1; s <= 40; s++) {
      const b = E.dailyOpening(rng(s), '4s');
      fair = fair && b.length === 16 && b.filter((x) => x === 1).length === 2 && b.filter((x) => x === 2).length === 2 && !E.judge(b, '4s').over;
    }
    ok(fair, 'every opening has two marks each and nobody has won');

    // a save replays through the rules
    const SV = E.newBoard('4s');
    const moves = [5, 0, 10, 15, 6, 9, 3];
    let turn = 1, replayed = true;
    for (const m of moves) { replayed = replayed && E.place(SV, '4s', m, turn); turn = 3 - turn; }
    ok(replayed && SV.filter(Boolean).length === moves.length, 'the moves a save holds replay on the board (' + moves.length + ' moves)');
    ok(!E.place(E.newBoard('4s'), '4s', 16, 1) && !E.place(E.newBoard('4s'), '4s', 'x', 1) && !E.place(E.newBoard('4s'), '4s', null, 1), 'a damaged save cannot put a mark off the board');

    // the page
    ok(/E\.place\(T\.board, T\.v, i, T\.turn\)/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html),
      'a save is replayed through the rules, the game saves as it goes and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /reduceMotion\(\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.daily\('tictactoe'/.test(html),
      'options behind a gear, a first-visit tutorial, reduced motion, the undo key and the daily seed');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['ttt-win', 'ttt-hard', 'ttt-block'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /ttt: 'tictactoe'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the three awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const used = [...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]);
    const coreKeys = new Set(['help', 'undo', 'cancel', 'done', 'settings', 'tutorial', 'easy', 'medium', 'hard', 'you', 'won', 'lost', 'score', 'dailyDone', 'keyboard']);
    ok(used.length > 20 && used.every((k) => en.includes(k) || coreKeys.has(k) || /^h$/.test(k)), 'every literal string key the page asks for exists');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'tictactoe');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && list.filter((g) => g.id === 'tictactoe').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/tictactoe/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, c) => { const P1 = lab(a), Q = lab(c); return Math.hypot(P1[0] - Q[0], P1[1] - Q[1], P1[2] - Q[2]); };
    require('../accent-exclusions').accentGuard(ok, list, gm, dE, lum, 'tictactoe', { html });
    const nearAll = list.filter((g) => g.id !== 'tictactoe').map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(nearAll[1] >= 8, 'no game has a colour within ΔE 8 (nearest ' + nearAll[0] + ' ' + nearAll[1].toFixed(1) + ')');
    ok(Date.now() - t0 < 20000, 'the Tic-Tac-Toe tests finish in under 20 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testTicTacToe };
};
