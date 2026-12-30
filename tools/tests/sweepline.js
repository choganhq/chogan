// #2013: falling two-colour blocks and a line that sweeps the squares away.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;

  function testSweepline() {
    head('Sweepline: well, split fall, sweeping line, levels');
    const E = loadEngine('sweepline', 'SweeplineEngineFactory');
    const { COLS, H, N, GEM } = E;
    const at = (x, y) => y * COLS + x;
    const bare = (mode) => { const S = E.newGame({ seed: 7, mode: mode || 'endless' }); S.piece = { x: 7, y: 0, c: [1, 2, 1, 2] }; return S; };
    // the floor is y = H - 1
    const put = (S, rows) => rows.forEach((r, i) => [...r].forEach((ch, x) => {
      if (ch !== '.') S.g[at(x, H - rows.length + i)] = ch === 'G' ? 1 + GEM : Number(ch);
    }));
    const onePass = (S) => { S.piece = { x: 14, y: 0, c: [1, 2, 1, 2] }; S.wait = -1e9; return E.tick(S, E.sweepMs(S) * 1.02, false); };
    const cells = (S) => S.g.filter(Boolean).length;

    ok(E.COLS === 16 && E.ROWS === 10, 'the well is 16 by 10');

    let S = bare();
    S.g[at(7, H - 1)] = 1;
    const ev = E.hardDrop(S);
    ok(ev.some((e) => e.t === 'land') && S.g[at(7, H - 2)] === 2 && S.g[at(7, H - 3)] === 1 && S.g[at(8, H - 1)] === 1 && S.g[at(8, H - 2)] === 2,
      'each half of a landed block falls on its own');

    S = bare();
    S.piece.c = [1, 2, 3, 4];
    E.rotate(S, 1);
    ok(S.piece.c.join() === '4,1,2,3', 'turning goes clockwise');
    E.rotate(S, -1);
    ok(S.piece.c.join() === '1,2,3,4', 'and back');
    S.piece.x = 0;
    ok(!E.move(S, -1) && E.move(S, 1), 'the wall stops a block');

    S = bare();
    put(S, ['111.......', '111...2...']);
    ok(E.marked(S.g).filter(Boolean).length === 6, 'overlapping squares light up together');
    let got = onePass(S).filter((e) => e.t === 'clear');
    ok(got.length === 1 && got[0].sq === 2 && got[0].pts === 80 && cells(S) === 1 && S.squares === 2, 'the line takes a 3×2 shape as two squares');
    ok(S.chain === 1, 'a pass that took squares starts a chain');
    put(S, ['22......', '22......']);
    S.col = 0; S.sweep = 0;
    got = onePass(S).filter((e) => e.t === 'clear');
    ok(got.length === 1 && got[0].mult === 2 && got[0].pts === 80, 'the next pass doubles the score');
    S.col = 0; S.sweep = 0;
    onePass(S);
    ok(S.chain === 0, 'an empty pass ends the chain');

    S = bare();
    put(S, ['11..........2..2', '11..........1..1']);
    E.tick(S, E.sweepMs(S) * 1.5 / COLS, false);
    ok(cells(S) === 8, 'nothing goes while the line is still inside a square');
    E.tick(S, E.sweepMs(S) * 1.5 / COLS, false);
    ok(cells(S) === 4 && S.squares === 1, 'the square goes once the line has passed it');

    // a square finished around the line: only the half ahead is caught, and it scores nothing
    S = bare();
    S.col = 6; S.sweep = 5.5;
    put(S, ['.....11.........', '.....11....2...1']);
    got = onePass(S).filter((e) => e.t === 'clear');
    ok(got.length === 1 && got[0].sq === 0 && got[0].pts === 0 && got[0].cells.length === 2 && S.squares === 0, 'a square cut by the line is lost without points');

    S = bare();
    S.col = 6; S.sweep = 5.5;
    put(S, ['.....11.........', '.....11.........']);
    got = onePass(S);
    ok(cells(S) === 2 && !got.some((e) => e.t === 'bonus') && S.score === 0, 'a cut square earns no one-colour bonus');

    S = bare();
    put(S, ['11......', 'G1111.21']);
    got = onePass(S).filter((e) => e.t === 'clear');
    ok(got.length && got[0].gemmed === 3 && S.g.filter((v) => E.colour(v) === 1).length === 1, 'a star in a square takes the touching cells of its colour');

    S = bare();
    put(S, ['11', '11']);
    got = onePass(S);
    ok(got.some((e) => e.t === 'bonus' && e.kind === 'empty') && S.score === 1040, 'an emptied well gives a bonus');

    S = bare();
    for (let y = E.HIDE; y < H; y++) S.g[at(7, y)] = S.g[at(8, y)] = 1 + (y % 2);
    ok(E.hardDrop(S).some((e) => e.t === 'over') && S.over, 'a block that stays above the well ends the game');

    S = E.newGame({ seed: 99, mode: 'level', level: 3 });
    E.hardDrop(S); E.tick(S, 2000, false);
    const copy = JSON.parse(JSON.stringify(S));
    ok(E.valid(copy), 'a saved game is accepted');
    E.hardDrop(S); E.hardDrop(copy);
    ok(JSON.stringify(S) === JSON.stringify(copy), 'and draws the same blocks as the game it was saved from');
    ok(!E.valid({ g: [] }) && !E.valid(Object.assign({}, copy, { piece: null })) && !E.valid(Object.assign({}, copy, { level: 40 })), 'a broken save is refused');

    // A plain bot: for every column and turn, drop on a copy and keep the board with the most
    // lit cells and the lowest pile. It plays by the real rules, line included.
    const value = (s) => {
      let v = E.marked(s.g).filter(Boolean).length * 6;
      for (let x = 0; x < COLS; x++) {
        let y = 0;
        while (y < H && !s.g[at(x, y)]) y++;
        v -= Math.pow(H - y, 2);
      }
      for (let i = 0; i < N; i++) {
        if (!s.g[i]) continue;
        if (i % COLS < COLS - 1 && E.colour(s.g[i + 1]) === E.colour(s.g[i])) v += 2;
        if (i + COLS < N && E.colour(s.g[i + COLS]) === E.colour(s.g[i])) v += 2;
      }
      return v;
    };
    const play = (s) => {
      let best = null;
      for (let turn = 0; turn < 4; turn++) {
        for (let x = 0; x <= COLS - 2; x++) {
          const c = Object.assign({}, s, { g: s.g.slice(), piece: { x, y: s.piece.y, c: s.piece.c.slice() }, taken: s.taken.slice() });
          for (let k = 0; k < turn; k++) E.rotate(c, 1);
          if (!E.fits(c, x, c.piece.y)) continue;
          E.hardDrop(c);
          const v = value(c) - (c.over ? 1e6 : 0);
          if (!best || v > best.v) best = { v, x, turn };
        }
      }
      for (let k = 0; k < best.turn; k++) E.rotate(s, 1);
      while (s.piece.x !== best.x && E.move(s, Math.sign(best.x - s.piece.x)));
      E.hardDrop(s);
      E.tick(s, 1500, false);
    };
    const lost = [], starred = [];
    E.LEVELS.forEach((l, i) => {
      for (const seed of [1, 2, 3]) {
        const s = E.newGame({ seed: seed * 100 + i, mode: 'level', level: i + 1 });
        while (!s.over && !s.won && s.pieces < 400) play(s);
        if (!s.won) lost.push('level ' + (i + 1) + ' seed ' + seed + ' (' + s.squares + '/' + l[0] + ')');
        else starred.push(E.stars(s));
      }
    });
    ok(E.LEVELS.length === 12 && !lost.length, 'a bot wins all twelve levels' + (lost.length ? ': ' + lost.join(', ') : ''));
    ok(starred.filter((n) => n === 3).length > starred.length / 2, 'three stars are within reach: ' + starred.join(''));

    const d = E.newGame({ seed: 5, mode: 'daily' });
    for (let i = 0; i < 2000 && !d.over && !d.won; i++) { if (d.piece) play(d); else E.tick(d, 1000, false); }
    ok(d.won && d.pieces === E.DAILY_PIECES && !d.piece, 'the daily run ends after its ' + E.DAILY_PIECES + ' blocks (' + d.score + ')');

    const page = fs.readFileSync(path.join(ROOT, 'www', 'games', 'sweepline', 'index.html'), 'utf8');
    const fn = (name) => (page.match(new RegExp('  function ' + name + '\\(\\) \\{[\\s\\S]*?\\n  \\}')) || [''])[0];
    ok(/canvas\.style\.visibility = 'hidden';/.test(fn('pause')) && /canvas\.style\.visibility = '';/.test(fn('resume')),
      'the well is hidden under the Start cover, so the line cannot show at its edge, and comes back');
    const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
      .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const themes = [...page.matchAll(/--sw-a: (#\w{6}); --sw-a-i: (#\w{6}); --sw-b: (#\w{6}); --sw-b-i: (#\w{6});/g)];
    ok(themes.length === 4, 'colours for light, dark (twice) and e-ink');
    ok(themes.every((m) => ratio(m[1], m[3]) >= 3 && ratio(m[1], m[2]) >= 4.5 && ratio(m[3], m[4]) >= 4.5),
      'the two colours differ in lightness, and each mark stands out on its colour');
  }

  return { testSweepline };
};
