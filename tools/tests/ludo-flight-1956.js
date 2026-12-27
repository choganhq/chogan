'use strict';
// Flying chess rules as an option in Ludo (#1956). Our Chinese name for Ludo is 飞行棋, but the
// game had neither of that game's two moves: the jump on your own colour and the flight along
// the dashed line. The positions below are those of the Chinese board (52 squares, a flight of
// three jumps from the 18th step), written out by hand rather than read from the engine.
const crypto = require('crypto');
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/ludo/index.html'), 'utf8');

  // One token of seat 0 moved by the roll, against optional tokens of the other seats
  function go(E, from, roll, others, fly) {
    const S = E.newGame(others ? others.length + 1 : 2, 2, fly !== false);
    S.pos[0] = [from, -1];
    (others || []).forEach((t, i) => { S.pos[i + 1] = t; });
    const r = E.play(S, 0, roll);
    return { to: r.state.pos[0][0], steps: r.steps.join(), hit: r.captured.map((c) => c.seat + ':' + c.k).join(), again: r.again, home: r.home, S: r.state };
  }

  function testLudoFlightMoves() {
    head('Ludo, flying chess rules: jumps, the flight and captures (#1956)');
    const E = loadEngine('ludo', 'LudoEngineFactory');

    // every own-colour square, reached by a roll of two
    const want = { 2: 6, 6: 10, 10: 14, 14: 30, 18: 34, 22: 26, 26: 30, 30: 34, 34: 38, 38: 42, 42: 46, 46: 50, 50: 50 };
    const own = Object.keys(want).map(Number);
    ok(own.length === 13, 'a colour has thirteen squares on the loop');
    const wrong = own.filter((p) => go(E, p - 2, 2).to !== want[p]);
    ok(!wrong.length, 'each own-colour square sends the token where the Chinese board does' + (wrong.length ? ': wrong at ' + wrong : ''));
    ok(go(E, 15, 3).steps === '16,17,18,30,34', 'by a roll onto the dashed line: fly, then jump once more');
    ok(go(E, 11, 3).steps === '12,13,14,18,30', 'by a jump onto the dashed line: fly, then stop');
    ok(go(E, 1, 1).steps === '2,6', 'one jump only: the second own square does not start another');
    let plain = 0, moved = 0;
    for (let p = 0; p <= 55; p++) for (let d = 1; d <= 6 && p + d <= 56; d++) if (want[p + d] === undefined) { plain++; if (go(E, p, d).to !== p + d) moved++; }
    ok(plain > 200 && moved === 0, 'any other square, the home column and home take the plain roll (' + plain + ' moves)');
    ok(go(E, -1, 6).to === 0, 'coming out does not jump');

    // seat 1 of two players sits opposite: its position p is our p + 26
    const opp = (mine) => (mine + 26) % 52;
    ok(go(E, 1, 1, [[opp(2), -1]]).hit === '1:0', 'captures on the square the roll reached, before the jump');
    ok(go(E, 1, 1, [[opp(6), -1]]).hit === '1:0', 'captures where the jump lands');
    ok(go(E, 1, 1, [[opp(4), -1]]).hit === '', 'a token jumped over is left alone');
    const all = go(E, 16, 2, [[opp(18), opp(34)]]);
    ok(go(E, 16, 2, [[opp(30), -1]]).hit === '1:0', 'captures where the flight lands, though the token then jumps on');
    ok(all.hit === '1:0', 'the square after the flight is a star here (34), so that token is safe and only the first goes back: ' + all.hit);
    ok(all.again === true, 'a capture on the way gives the extra roll');
    ok(go(E, 16, 2, [[55, 54]]).hit === '1:0', 'the flight sends back the token under the line in the home column it crosses');
    ok(go(E, 12, 2, [[55, -1]]).hit === '1:0', 'also when a jump led to the flight');
    ok(go(E, 20, 2, [[55, -1]]).hit === '', 'an ordinary jump does not reach a home column');
    ok(go(E, 16, 2, [[55, -1], [-1, -1]]).hit === '', 'only the opposite colour\'s column is crossed, not the next one\'s');
    ok(go(E, 16, 2, [[-1, -1], [55, -1]]).hit === '2:0', 'with three players the opposite colour is the third seat');

    // the drawing: the four colours take turns round the loop and match the jump squares
    const has = typeof E.tileColour === 'function';
    ok(has, 'the engine names the colour of each square');
    if (has) {
      let off = 0;
      for (let c = 0; c < 4; c++) for (let p = 0; p < 51; p++) if ((E.tileColour(E.square(c, p)) === c) !== (want[p] !== undefined)) off++;
      ok(off === 0, 'the painted squares are exactly the jump squares, for all four colours');
      // the flight's straight line really passes over position 55 of the opposite colour
      let crossed = 0;
      for (let c = 0; c < 4; c++) {
        const a = E.cell(c, 18), b = E.cell(c, 30), x = E.cell((c + 2) % 4, 55);
        const straight = a[0] === b[0] || a[1] === b[1];
        if (straight && (x[0] - a[0]) * (b[1] - a[1]) === (x[1] - a[1]) * (b[0] - a[0]) && Math.min(a[0], b[0]) <= x[0] && x[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= x[1] && x[1] <= Math.max(a[1], b[1])) crossed++;
      }
      ok(crossed === 4, 'each dashed line is straight and crosses the opposite home column at the captured square');
    }
  }

  function testLudoFlightBots() {
    head('Ludo, flying chess rules: the computer players (#1956)');
    const E = loadEngine('ludo', 'LudoEngineFactory');
    const levels = ['easy', 'medium', 'hard'];
    let games = 0, done = 0, bad = 0, flights = 0, caught = 0, on = 0, longest = 0;
    for (let n = 2; n <= 4; n++) for (const tk of [2, 4]) for (let g = 0; g < 6; g++) {
      const r = rng(1956 + n * 100 + tk * 10 + g);
      let S = E.newGame(n, tk, true), i = 0;
      games++;
      while (S.winner < 0 && i < 6000) {
        i++;
        const d = E.roll(r);
        if (E.dead(S, d)) { S = E.pass(S, d); continue; }
        const q = E.play(S, E.think(S, d, levels[(g + S.turn) % 3], r), d);
        if (!q) { bad++; break; }
        for (let k = 1; k < q.steps.length; k++) if (q.steps[k] - q.steps[k - 1] === 12) flights++;
        caught += q.captured.length;
        S = q.state;
        if (S.pos.some((t) => t.some((p) => p < -1 || p > 56))) bad++;
      }
      if (S.winner >= 0) done++;
      if (S.fly === true) on++;
      longest = Math.max(longest, i);
    }
    ok(games === 36 && done === games && bad === 0, 'every bot game ends by the rules (' + done + ' of ' + games + ', longest ' + longest + ' rolls)');
    ok(on === games, 'the rules stay on from the first move to the last');
    ok(flights > 20 && caught > 20, 'the games had flights (' + flights + ') and captures (' + caught + ')');

    // The bot sees where a move really ends: 14 flies to 30, further than the plain front token
    const S = E.newGame(2, 2, true);
    S.pos[0] = [12, 23];
    ok(E.think(S, 2, 'medium', () => 0) === 0, 'medium takes the flight over a plain step');
    S.pos[0] = [16, 40]; S.pos[1] = [55, -1];
    ok(E.think(S, 2, 'easy', () => 0.99) === 0, 'even easy takes a capture made by a flight');
    // Hard: an enemy more than six behind can still reach by jump
    const D = E.newGame(2, 2, true);
    D.pos[0] = [36, -1]; D.pos[1] = [1, -1];   // enemy 1 → 2..7; our 36 is its 10
    const has = typeof E.danger === 'function';
    ok(has && E.danger(D, 0, 36) === 1, 'hard knows an enemy nine squares behind can land on it by a jump');
    ok(has && E.danger(D, 0, 35) === 0, 'and that the square before it is out of reach');
    // hard beats easy with these rules too
    let wins = 0;
    for (let g = 0; g < 80; g++) {
      const r = rng(7000 + g), hardSeat = g % 2;
      let s = E.newGame(2, 2, true), i = 0;
      while (s.winner < 0 && i++ < 4000) {
        const d = E.roll(r);
        s = E.dead(s, d) ? E.pass(s, d) : E.play(s, E.think(s, d, s.turn === hardSeat ? 'hard' : 'easy', r), d).state;
      }
      if (s.winner === hardSeat) wins++;
    }
    ok(wins >= 44, 'hard beats easy in ' + wins + ' of 80');
  }

  function testLudoFlightOff() {
    head('Ludo: without the option nothing changed (#1956)');
    const E = loadEngine('ludo', 'LudoEngineFactory');
    // The digest of these games was taken from the code before the option existed
    const h = crypto.createHash('sha256');
    for (let g = 0; g < 12; g++) {
      const r = rng(500 + g);
      let S = E.newGame(2 + g % 3, g % 2 ? 4 : 2), i = 0;
      while (S.winner < 0 && i++ < 6000) {
        const d = E.roll(r);
        if (E.dead(S, d)) S = E.pass(S, d);
        else { const q = E.play(S, E.think(S, d, ['easy', 'medium', 'hard'][(g + S.turn) % 3], r), d); h.update(JSON.stringify([q.steps, q.captured, q.again])); S = q.state; }
        h.update(JSON.stringify(S));
      }
    }
    const dg = h.digest('hex').slice(0, 16);
    ok(dg === 'ec3a7a84bfa75bc2', 'normal games, bots and saved states are the same to the byte (' + dg + ')');
    ok(go(E, 1, 1, null, false).to === 2 && go(E, 16, 2, [[55, -1]], false).hit === '', 'no jump, flight or crossing capture in a normal game');
  }

  function testLudoFlightPage() {
    head('Ludo: the option on the page (#1956)');
    ok(/firstLevel\('medium'\), tokens: 2, fly: false \}/.test(html), 'off by default');
    ok(/C\.ui\.switch\(o\.fly, function \(v\) \{ o\.fly = v; \}\)/.test(html), 'a switch in the new-game settings');
    ok(/E\.newGame\(G\.players, G\.tokens, !daily && o\.fly\)/.test(html), 'it applies to a new game, never to the daily one');
    ok(/fly: !!G\.s\.fly \}/.test(html) && /tokens: g\.tokens, daily: g\.daily \|\| null, s: g\.s,/.test(html), 'a saved game keeps the rules it began with');
    ok(/if \(s\.fly\) s\.colours\.forEach\(function \(fc\) \{ flightLine\(/.test(html) && /E\.tileColour\(i\)/.test(html), 'the board shows the lines and the coloured squares');
    ok(LOCALE_CODES.length >= 14, 'the languages were found (' + LOCALE_CODES.length + ')');
    for (const key of ['luFly', 'luFlyHint', 'luFlyRules']) {
      const vals = [...html.matchAll(new RegExp('\\b' + key + ": '([^']+)'", 'g'))].map((m) => m[1]);
      ok(vals.length === LOCALE_CODES.length && new Set(vals).size === vals.length, key + ' is written in every language');
      ok(html.indexOf("C.t('" + key + "')") > 0, key + ' is shown');
    }
  }

  return { testLudoFlightMoves, testLudoFlightBots, testLudoFlightOff, testLudoFlightPage };
};
