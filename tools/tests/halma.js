// Chinese Checkers (#1928): the star, step and hop moves, the win with a rival's peg left
// in the goal, saves as move lists, and bots that always get home.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES, awardCore } = T;
  const E = loadEngine('halma', 'HalmaEngineFactory');
  const at = (x, z) => E.cells.findIndex((c) => c.x === x && c.z === z);
  const empty = (s) => { for (let i = 0; i < E.N; i++) s.board[i] = -1; return s; };

  function testBoard() {
    head('Chinese Checkers: the star and the seats (#1928)');
    ok(E.N === 121, '121 holes (' + E.N + ')');
    ok([0, 1, 2, 3, 4, 5].every((a) => E.camp(a, 10).length === 10) && E.cells.filter((c) => c.arm < 0).length === 61, 'six points of ten round a middle of 61');
    ok([0, 1, 2, 3, 4, 5].every((a) => E.camp(a, 6).every((j) => E.camp(a, 10).indexOf(j) >= 0)), 'the six-peg camp is the tip of the point');
    ok(E.ARMS[2].join() === '0,3' && E.ARMS[3].join() === '0,2,4' && E.ARMS[4].join() === '0,1,3,4', 'two opposite, three alternate, four as two opposite pairs');
    for (const n of [2, 3, 4]) for (const pegs of [10, 6]) {
      const s = E.newGame(n, pegs);
      ok(s.board.filter((v) => v >= 0).length === n * pegs && s.turn === 0 && s.arms.every((a, seat) => E.camp(a, pegs).every((j) => s.board[j] === seat)),
        n + ' players with ' + pegs + ' pegs start in their points');
    }
  }

  function testMoves() {
    head('Chinese Checkers: steps and chains of jumps');
    const s = empty(E.newGame(2, 10));
    const a = at(0, 0), b = at(1, 0), c = at(3, 0);
    s.board[a] = 0;
    let r = E.reach(s.board, a);
    ok(Object.keys(r).length === 6 && r[b].length === 2, 'a lone peg steps to six neighbours and jumps nowhere');
    s.board[b] = 1;
    r = E.reach(s.board, a);
    const d = at(2, 0);
    ok(!r[b] && r[d] && r[d].join() === [a, d].join(), 'it jumps a neighbouring peg of any colour into the hole behind');
    s.board[c] = 0;
    r = E.reach(s.board, a);
    const e = at(4, 0);
    ok(r[e] && r[e].join() === [a, d, e].join(), 'jumps chain, and the path lists every landing');
    s.board[e] = 1;
    ok(!E.reach(s.board, a)[e] && E.reach(s.board, a)[d], 'no jump ends on a taken hole');
    s.board[e] = -1;
    s.board[d] = 1;
    ok(!E.reach(s.board, a)[d] && !E.reach(s.board, a)[e], 'two pegs in a row cannot be jumped');
    ok(!E.reach(s.board, a)[a], 'a turn never ends where it began');
    ok(s.board[a] === 0, 'looking leaves the board as it was');
    ok(E.play(E.newGame(2, 10), E.camp(3, 10)[0], at(0, 0)) === false, 'a player cannot move a rival peg');
    ok(E.play(E.newGame(2, 10), E.camp(0, 10)[0], at(0, 0)) === false, 'nor make an impossible move');
  }

  function testWin() {
    head('Chinese Checkers: filling the point across, blocked or not');
    const set = (rivals) => {
      const s = empty(E.newGame(2, 10));
      s.targets[0].forEach((j, i) => { s.board[j] = i < rivals ? 1 : 0; });
      return s;
    };
    ok(E.won(set(0), 0), 'ten of your pegs in the point win');
    ok(E.won(set(3), 0), 'three rival pegs left there, every other hole yours: still won');
    ok(!E.won(set(10), 0), 'a point full of rivals alone is not yours');
    const hole = set(3);
    hole.board[hole.targets[0][9]] = -1;
    ok(!E.won(hole, 0), 'an empty hole means not yet');
    // the real move that fills the last hole ends the game
    const s = set(2);
    const last = s.targets[0][9];
    s.board[last] = -1;
    const nb = E.near[last].find((j) => j >= 0 && s.board[j] < 0);
    s.board[nb] = 0;
    ok(E.play(s, nb, last) && s.winner === 0 && s.turn === 0, 'the filling move wins and the turn stays with the winner');
    ok(!E.play(s, s.targets[0][5], nb), 'nothing moves after the win');
  }

  function testSave() {
    head('Chinese Checkers: a save is its moves');
    const r = rng(5), s = E.newGame(3, 6);
    for (let i = 0; i < 30; i++) { const m = E.botMove(s, 'easy', r); E.play(s, m.from, m.to); }
    const t = E.replay(3, 6, JSON.parse(JSON.stringify(s.moves)));
    ok(t && t.board.join() === s.board.join() && t.turn === s.turn && t.moves.length === 30, 'replaying the moves gives the same position and turn');
    ok(E.replay(3, 6, [[0, 1]]) === null, 'a move the rules never allowed refuses the save');
    ok(E.replay(3, 6, [null]) === null && E.replay(5, 6, []) === null && E.replay(3, 7, []) === null && E.replay(3, 6, 'x') === null, 'so does a damaged one');
  }

  function testBots() {
    head('Chinese Checkers: bots get every peg home');
    const t0 = process.hrtime.bigint();
    const run = (players, pegs, levels, seed) => {
      const s = E.newGame(players, pegs), r = rng(seed);
      while (s.winner < 0 && s.moves.length < 120 * players) {
        const m = E.botMove(s, levels[s.turn % levels.length], r);
        if (!m || !E.play(s, m.from, m.to)) break;
      }
      return s;
    };
    let games = 0;
    [[2, 10, ['easy']], [2, 6, ['medium']], [3, 6, ['easy', 'medium']], [4, 6, ['easy']], [3, 10, ['easy']], [4, 10, ['medium', 'easy']]].forEach(([n, pegs, lv], i) => {
      const s = run(n, pegs, lv, 11 + i);
      games++;
      ok(s.winner >= 0, n + ' players, ' + pegs + ' pegs, ' + lv.join('/') + ': finished (' + Math.ceil(s.moves.length / n) + ' turns each)');
    });
    ok(games === 6, 'all six bot games ran');
    // a person who never leaves home cannot stop the bot: rival pegs in its goal are filled round
    const s = E.newGame(2, 10), r = rng(3);
    const stay = E.camp(3, 10);
    let turns = 0;
    while (s.winner < 0 && turns < 200) {
      if (s.turn === 1) { const m = E.botMove(s, 'easy', r); E.play(s, m.from, m.to); turns++; continue; }
      // shuffle one peg back and forth away from the bot's goal
      const list = E.moves(s, 0);
      const last = s.moves[s.moves.length - 2];
      const back = last && list.find((m) => m.from === last[1] && m.to === last[0]);
      const m = back || list[0];
      E.play(s, m.from, m.to);
    }
    ok(stay.length === 10 && s.winner >= 0, 'against an idle rival somebody still wins (seat ' + s.winner + ', ' + turns + ' bot turns)');
    const h = E.newGame(2, 10);
    h.turn = 1;
    empty(h);
    h.targets[1].forEach((j, i) => { h.board[j] = i < 3 ? 0 : 1; });
    const lastHole = h.targets[1][9];
    h.board[lastHole] = -1;
    const nb = E.near[lastHole].find((j) => j >= 0 && h.board[j] < 0);
    h.board[nb] = 1;
    const m = E.botMove(h, 'easy', rng(1));
    ok(m && m.to === lastHole, 'a winning move is never passed over, rivals in the goal or not');
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    ok(ms < 8000, 'the bot games run in under eight seconds (' + Math.round(ms) + 'ms)');
  }

  function testPage() {
    head('Chinese Checkers: page and listing');
    const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
    const html = read('www/games/halma/index.html');
    const gm = JSON.parse(read('www/games.json')).games.find((g) => g.id === 'halma');
    ok(!!gm && gm.cat === 'board' && gm.people === 4 && gm.path === 'games/halma/index.html', 'listed as a board game for up to four');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'named in every language, the page agrees');
    ok(!!gm && html.indexOf("var ACCENT = '" + gm.color + "'") > 0, 'the page draws the listed accent');
    ok(!!gm && read('www/games/halma/icon.svg').indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon starts on the soft tint');
    const used = [...new Set((html.match(/C\.t\('(hl\w+)'/g) || []).map((m) => m.slice(5, -1)))];
    ok(used.length >= 20 && used.every((k) => (html.match(new RegExp('\\n        ' + k + ': ', 'g')) || []).length === LOCALE_CODES.length), 'every game string is in every language (' + used.length + ' keys)');
    ok(/ctx\.autosave\(/.test(html) && /ctx\.loadSave\(\)/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.undoKey\(e\)/.test(html), 'it saves, resumes, teaches once and takes the undo key');
    ok(/C\.faceToFace\.apply\(rivalRow, ctx\.store, two\)/.test(html) && /C\.faceToFace\.row\(ctx\.store/.test(html), 'two people can sit face to face');
    ok(/C\.onPause\(/.test(html) && /C\.onResume\(/.test(html), 'the bot waits while the app is away');
    const ids = ['hl-win', 'hl-table', 'hl-leap'];
    const core = awardCore();
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0), 'the three awards exist and are unlocked');
    ok(/hl: 'halma'/.test(core), 'the award prefix points at this game');
    ok(ids.every((id) => { const row = (core.match(new RegExp("\\{ id: '" + id + "'[^\\n]*\\}")) || [''])[0]; return LOCALE_CODES.every((l) => new RegExp('\\b' + l + ": '").test(row) && new RegExp('\\bd' + l + ": '").test(row)); }), 'their names are in every language');
  }

  return { testHalmaBoard: testBoard, testHalmaMoves: testMoves, testHalmaWin: testWin, testHalmaSave: testSave, testHalmaBots: testBots, testHalmaPage: testPage };
};
