'use strict';
// #1859: the renju forbidden-move rule for Gomoku, an option that is off by default
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testGomokuRenju() {
    head('Gomoku renju forbidden moves (#1859)');
    const E = loadEngine('gomoku', 'GomokuEngineFactory');
    const n = 15;
    const at = (r, c) => r * n + c;
    // a board from [row, column, who] triples
    const board = (list) => { const b = E.emptyBoard(n); list.forEach(([r, c, w]) => { b[at(r, c)] = w; }); return b; };
    const B = (cells) => cells.map(([r, c]) => [r, c, 1]);
    const W = (cells) => cells.map(([r, c]) => [r, c, 2]);
    const why = (b, r, c) => E.renjuCheck(b, n, at(r, c));

    // double three: two open threes made by one stone
    const dt = board(B([[7, 5], [7, 6], [5, 7], [6, 7]]));
    ok(why(dt, 7, 7) === 'three3', 'two open threes through one stone are a forbidden double three (' + why(dt, 7, 7) + ')');
    const refused = E.applyMove(dt, n, at(7, 7), 1, true);
    ok(refused && refused.forbidden === 'three3' && refused.board === dt && dt[at(7, 7)] === 0, 'applyMove refuses the point and leaves the board as it was');
    const free = E.applyMove(dt, n, at(7, 7), 1);
    ok(free && !free.forbidden && free.board[at(7, 7)] === 1, 'with the option off the same point is an ordinary move');

    // a three blocked at one end is not a three (a white stone right beside it)
    const blocked = board(B([[7, 5], [7, 6], [5, 7], [6, 7]]).concat(W([[7, 4], [7, 3]])));
    ok(why(blocked, 7, 7) === '', 'one open three and one three closed at an end is legal');
    // a three that touches the edge cannot become an open four
    const edge = board(B([[7, 0], [7, 1], [5, 2], [6, 2]]));
    ok(why(edge, 7, 2) === '', 'a three against the board edge is closed, so it does not count');

    // a three with a gap counts when it can still make an open four
    const gap = board(B([[7, 5], [7, 6], [5, 8], [6, 8]]));
    ok(why(gap, 7, 8) === 'three3', 'a three with a gap (X X . X) counts as an open three');
    const gapShut = board(B([[7, 5], [7, 6], [5, 8], [6, 8]]).concat(W([[7, 4]])));
    ok(why(gapShut, 7, 8) === '', 'the same gap three with a white stone at its end is closed');
    // the fill-in point must not be forbidden itself (strict rule): here it would be an overline
    const gapLong = board(B([[7, 5], [7, 6], [5, 8], [6, 8], [7, 9], [7, 10]]));
    ok(why(gapLong, 7, 8) !== 'three3', 'a "three" whose open four would be an overline is not a three');

    // double four: two fours, open or closed
    const df = board(B([[7, 5], [7, 6], [7, 7], [4, 8], [5, 8], [6, 8]]).concat(W([[7, 4], [3, 8]])));
    ok(why(df, 7, 8) === 'four4', 'a stone that makes two fours is a forbidden double four (' + why(df, 7, 8) + ')');
    // four and three together is the legal four-three
    const f3 = board(B([[7, 5], [7, 6], [7, 7], [5, 8], [6, 8]]).concat(W([[7, 4]])));
    ok(why(f3, 7, 8) === '', 'a four and an open three together (four-three) is legal');
    // an open four is one four, not two
    const open4 = board(B([[7, 5], [7, 6], [7, 7]]));
    ok(why(open4, 7, 8) === '', 'an open four is a single four');
    // two fours in one line (XXX.X.XXX with the new stone in the middle) are a double four
    const line44 = board(B([[7, 3], [7, 4], [7, 5], [7, 9], [7, 10], [7, 11]]));
    ok(why(line44, 7, 7) === 'four4', 'XXX.X.XXX: two fours on one line are a double four (' + why(line44, 7, 7) + ')');

    // overline: six or more
    const ov = board(B([[7, 3], [7, 4], [7, 5], [7, 7], [7, 8]]));
    ok(why(ov, 7, 6) === 'overline', 'six in a row is a forbidden overline');
    ok(E.applyMove(ov, n, at(7, 6), 1).won === true, 'without the option six in a row still wins');
    const ovW = board(W([[7, 3], [7, 4], [7, 5], [7, 7], [7, 8]]));
    const rw = E.applyMove(ovW, n, at(7, 6), 2, true);
    ok(rw && rw.won && !rw.forbidden && rw.line.length === 6, 'White\'s overline wins even with the option on');
    const five = board(B([[7, 3], [7, 4], [7, 5], [7, 6]]));
    ok(E.applyMove(five, n, at(7, 7), 1, true).won === true, 'exactly five wins for Black with the option on');

    // a five made together with a forbidden shape wins first
    const prio = board(B([[7, 3], [7, 4], [7, 5], [7, 6], [3, 7], [4, 7], [5, 7], [6, 7], [8, 7]]));
    const pr = E.applyMove(prio, n, at(7, 7), 1, true);
    ok(pr && pr.won && !pr.forbidden && pr.line.length === 5, 'five and an overline at once: the five wins, the forbidden shape is void');
    ok(why(prio, 7, 7) === '', 'renjuCheck is silent on a point that makes five');

    // White is never limited: a double three is fine
    const wt = board(W([[7, 5], [7, 6], [5, 7], [6, 7]]));
    const wr = E.applyMove(wt, n, at(7, 7), 2, true);
    ok(wr && !wr.forbidden && wr.board[at(7, 7)] === 2, 'White may make a double three');

    // the recorded order of the checks: an occupied or outside cell is not a forbidden move
    ok(E.renjuCheck(dt, n, at(7, 5)) === '' && E.renjuCheck(dt, n, -1) === '', 'an occupied or missing cell is not "forbidden"');
    ok(dt.every((v, i) => v === board(B([[7, 5], [7, 6], [5, 7], [6, 7]]))[i]), 'renjuCheck leaves the board untouched');

    // the bot as Black never plays a forbidden point
    const level = 'medium';
    ok(E.think(dt.slice(), n, 1, level, rng(1)) === at(7, 7), 'without the option the bot takes the double-three point (so the next check can fail)');
    const pick = E.think(dt.slice(), n, 1, level, rng(1), true);
    ok(pick >= 0 && !why(dt, Math.floor(pick / n), pick % n), 'with the option the bot as Black picks a legal point instead');
    let plays = 0, bad = 0;
    for (let g = 0; g < 4; g++) {
      const r = rng(100 + g);
      let b = E.emptyBoard(n), turn = 1;
      for (let k = 0; k < 40; k++) {
        const m = turn === 1 ? E.think(b.slice(), n, 1, g % 2 ? 'easy' : 'medium', r, true) : E.think(b.slice(), n, 2, 'easy', r);
        if (m < 0) break;
        if (turn === 1) { plays++; if (E.renjuCheck(b, n, m)) bad++; }
        const res = E.applyMove(b, n, m, turn, true);
        if (!res || res.forbidden) { bad++; break; }
        b = res.board;
        if (res.won || res.draw) break;
        turn = 3 - turn;
      }
    }
    ok(plays > 30 && bad === 0, 'in ' + plays + ' bot moves as Black none was forbidden (' + bad + ')');

    // the game: option behind the gear, off by default, saved by key only, every language
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/gomoku/index.html'), 'utf8');
    ok(/renju: false \}\);/.test(html) && /prefs\.renju = prefs\.renju === true/.test(html), 'the option is off by default and read back as a boolean');
    ok(/C\.ui\.switch\(prefs\.renju/.test(html) && /C\.t\('renjuRule'\)/.test(html), 'the switch is in the gear sheet');
    ok(!/renjuHint/.test(html.slice(html.indexOf('function showHelp'))), 'the option is not described inside the help sheet');
    ok(/E\.applyMove\(S\.board, S\.n, i, S\.turn, S\.renju\)/.test(html) && /E\.think\(S\.board, S\.n, S\.turn, S\.level, rnd, S\.renju\)/.test(html), 'moves by people and by the bot both go through the rule');
    ok(/renju: S\.renju/.test(html) && /renju: v\.renju === true/.test(html), 'a game in progress keeps the option in its save, added as a key');
    const sect = html.slice(html.indexOf('strings: {'), html.indexOf('var params'));
    const blocks = [...sect.matchAll(/^      ([a-z]{2}): \{$([\s\S]*?)^      \}/gm)];
    ok(blocks.length === LOCALE_CODES.length, 'a string block for every language (' + blocks.length + ')');
    LOCALE_CODES.forEach((code) => {
      const bl = blocks.find((x) => x[1] === code);
      ok(bl && ['renjuRule', 'renjuHint', 'forbThree', 'forbFour', 'forbLong'].every((k) => new RegExp('\\b' + k + ': \'').test(bl[2])), code + ' has all five renju strings');
    });
  }

  return { testGomokuRenju };
};
