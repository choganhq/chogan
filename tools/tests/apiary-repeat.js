'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT } = T;

  // #1367: the medium bot slid one piece back and forth and the game stalled. A position
  // that comes up for the third time is now a draw, the bot avoids going back, the page
  // warns before a draw and says why one happened, and saves keep the history.
  function testApiaryRepeat() {
    head('Apiary: repetition draw (#1367)');
    const t0 = Date.now();
    const E = loadEngine('apiary', 'ApiaryEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/apiary/index.html'), 'utf8');
    const { QUEEN: Q, ANT: A } = E;
    const k = (q, r) => E.key(q, r);
    const hash = typeof E.posHash === 'function' ? E.posHash : () => 0;
    const warn = typeof E.drawWarn === 'function' ? E.drawWarn : () => ({ repeats: 0, left: 0 });
    const mk = (cells, turn) => {
      const P = E.newGame();
      cells.forEach((c) => { P.st[k(c[0], c[1])] = c.slice(2); c.slice(2).forEach((x) => { P.hand[x >> 3][x & 7]--; }); });
      P.turn = turn || 0;
      P.plies = E.cells(P).length + 4;
      // what the page does with a game it resumes: the history starts where it stands
      P.seen = [hash(P)];
      return P;
    };

    // two ants slide out and back, both sides: the start comes back after every four plies
    const P = mk([[-1, 0, A], [0, 0, Q], [1, 0, 8 + Q], [2, 0, 8 + A]], 0);
    const loop = [[1, k(-1, 0), k(0, -1)], [1, k(2, 0), k(2, -1)], [1, k(0, -1), k(-1, 0)], [1, k(2, -1), k(2, 0)]];
    let legal = true;
    for (let i = 0; i < 4; i++) legal = E.play(P, loop[i]) && legal;
    ok(legal && P.winner === -1 && warn(P).repeats === 2, 'the same position a second time is not a draw yet, and the engine counts it (' + warn(P).repeats + ')');
    for (let i = 0; i < 3; i++) legal = E.play(P, loop[i]) && legal;
    ok(legal && P.winner === -1, 'positions in between that came up only twice do not end the game');
    legal = E.play(P, loop[3]) && legal;
    ok(legal && P.winner === 2 && P.end === 'repeat' && E.moves(P).length === 0, 'the same position a third time is a draw by repetition, and the game stops');
    ok(E.REPEAT === 3, 'repetition is threefold');

    // a placement can never be undone, so it forgets the positions before it
    const R0 = mk([[-1, 0, A], [0, 0, Q], [1, 0, 8 + Q], [2, 0, 8 + A]], 0);
    const two = E.play(R0, loop[0]) && E.play(R0, loop[1]);
    const before = (R0.seen || []).length;
    const pl = E.moves(R0).find((m) => m[0] === 0);
    ok(two && !!pl && E.play(R0, pl) && before === 3 && Array.isArray(R0.seen) && R0.seen.length === 1, 'a placement starts the history afresh (' + before + ' then ' + (R0.seen || []).length + ')');

    // the other draws say why, the length cap has a name, and the turns left are known
    const capP = mk([[0, 0, Q], [1, 0, 8 + Q]], 0);
    capP.plies = E.CAP - 1;
    E.play(capP, [1, k(0, 0), k(1, -1)]);
    ok(capP.winner === 2 && capP.end === 'cap', 'a game that reaches the length cap is drawn and marked as such');
    const left = mk([[0, 0, Q], [1, 0, 8 + Q]], 0);
    left.plies = E.CAP - 7;
    ok(warn(left).left === 7, 'the plies left before the cap are reported (' + warn(left).left + ')');

    // the bot: against a player who shuttles one piece, it does not walk back into old positions
    const keyOf = (S) => S.turn + '|' + Object.keys(S.st).sort().map((c) => c + ':' + S.st[c].join('.')).join(',');
    let botMoves = 0, botBack = 0, bad = 0, slow = 0;
    for (let g = 0; g < 3; g++) {
      const R = rng(900 + g), S = E.newGame();
      for (let i = 0; i < 16 && S.winner < 0; i++) if (!E.play(S, E.think(S, 'medium', R))) bad++;
      let seen = [], shuttle = null;
      for (let i = 0; i < 120 && S.winner < 0; i++) {
        let m;
        if (S.turn === 0) {
          const ms = E.moves(S);
          m = shuttle && ms.some((x) => x[0] === 1 && x[1] === shuttle[2] && x[2] === shuttle[1]) ? [1, shuttle[2], shuttle[1]] : (ms.find((x) => x[0] === 1) || ms[0]);
          shuttle = m[0] === 1 ? m : null;
        } else {
          const t1 = Date.now();
          m = E.think(S, 'medium', R);
          if (Date.now() - t1 > 400) slow++;
        }
        if (m[0] === 0) seen = [];
        const who = S.turn;
        if (!E.play(S, m)) { bad++; break; }
        const key = keyOf(S);
        if (who === 1) { botMoves++; if (seen.indexOf(key) >= 0) botBack++; }
        seen.push(key);
      }
    }
    ok(bad === 0 && slow === 0 && botMoves > 30 && botBack <= botMoves / 20,
      'the medium bot rarely moves back into a position already seen (' + botBack + ' of ' + botMoves + ' moves)');

    // saves: the history survives a save and a reload, an old save without one still loads
    const V = mk([[-1, 0, A], [0, 0, Q], [1, 0, 8 + Q], [2, 0, 8 + A]], 0);
    for (let i = 0; i < 4; i++) E.play(V, loop[i]);
    const back = JSON.parse(JSON.stringify(V));
    ok(E.valid(back) && warn(back).repeats === 2 && E.clone(back).seen.join() === V.seen.join(), 'a saved game keeps its position history (and an undo copy too)');
    for (let i = 0; i < 4; i++) E.play(back, loop[i]);
    ok(back.winner === 2 && back.end === 'repeat', 'a game reloaded from a save still ends by repetition at the third time');
    const old = JSON.parse(JSON.stringify(V)); delete old.seen;
    ok(E.valid(old), 'a save from before the change, without a history, is still valid');
    const badSeen = (f) => { const x = JSON.parse(JSON.stringify(V)); f(x); return !E.valid(x); };
    ok(badSeen((x) => { x.seen = 'no'; }) && badSeen((x) => { x.seen = [-1]; }) && badSeen((x) => { x.seen = [1.5]; }) &&
      badSeen((x) => { x.seen = [7, 7, 7]; }), 'a history that is not a list of hashes, or already holds a third repetition, is refused');
    ok(/if \(!g\.S\.seen\) g\.S\.seen = \[E\.posHash\(g\.S\)\]/.test(html), 'a resumed old save starts its history from the position saved');

    // the page: why the game was drawn, and a warning before it
    ok(/C\.t\('drawRep'\)/.test(html) && /C\.t\('drawCap'/.test(html) && /C\.t\('drawQueens'\)/.test(html) && /note: why/.test(html),
      'a draw names its reason on the result screen');
    ok(/C\.t\('repWarn'\)/.test(html) && /C\.t\('capWarn'/.test(html) && /drawWarnText\(S\)/.test(html), 'the status row warns of a repetition and counts down the last turns');
    ok(Date.now() - t0 < 4000, 'the Apiary repetition tests finish in under 4 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testApiaryRepeat };
};
