'use strict';
// #1904: on Easy these bots beat a beginner most of the time, because they never missed a
// capture, a block or a piece left hanging. The beginner here takes what is free, blocks what
// it sees and otherwise moves at random. Seeds are fixed; the bands come from longer runs.
module.exports = function (T) {
  const { ok, head, loadEngine, rng } = T;
  const pick = (l, r) => l[Math.floor(r() * l.length)];
  const top = (l, f, r) => {
    let best = -Infinity, out = [];
    for (const m of l) { const v = f(m); if (v > best) { best = v; out = [m]; } else if (v === best) out.push(m); }
    return pick(out, r);
  };
  const J = (x) => JSON.parse(JSON.stringify(x));
  // play(rand, easySeat) returns 1 when Easy won, 0.5 for a draw, 0 when the beginner won and
  // null when the game did not end
  function rate(name, games, play, lo, hi) {
    let won = 0, lost = 0, open = 0;
    for (let g = 0; g < games; g++) {
      const x = play(rng(1904 + g * 7919), g % 2);
      if (x === null) open++; else if (x === 1) won++; else if (x === 0) lost++;
    }
    const pct = won / games * 100;
    ok(open === 0 && lost > 0, name + ': every game ends and the beginner wins some (' + lost + ' of ' + games + ')');
    ok(pct >= lo && pct <= hi, name + ': Easy wins ' + lo + '-' + hi + '% against a beginner (' + pct.toFixed(1) + '%)');
  }
  // two seats 0 and 1, winner -1 while the game runs and 2 for a draw
  function seats(E, start, beginner, r, easy, over) {
    const S = start();
    let n = 0;
    while (S.winner < 0 && !(over && over(S)) && n++ < 800) {
      E.play(S, S.turn === easy ? E.think(S, 'easy', r) : beginner(S, r));
    }
    if (S.winner < 0 && !(over && over(S))) return null;
    return S.winner === easy ? 1 : S.winner === 1 - easy ? 0 : 0.5;
  }

  function testEasyPushOut1904() {
    head('Push Out: Easy can be beaten (#1904)');
    const E = loadEngine('pushout', 'PushOutEngineFactory');
    const beg = (S, r) => top(E.moves(S), (m) => m.off ? 2 : m.push ? 1 : 0, r);
    rate('pushout', 200, (r, e) => seats(E, () => E.newGame(0), beg, r, e), 45, 69);
  }
  function testEasyFourInRow1904() {
    head('Four in a Row: Easy can be beaten (#1904)');
    const E = loadEngine('fourrow', 'FourRowEngineFactory');
    const beg = (S, r) => {
      const w = E.winning(S, S.turn), t = E.winning(S, 1 - S.turn);
      return w.length ? w[0] : t.length ? t[0] : pick(E.legal(S), r);
    };
    rate('fourrow', 1000, (r, e) => seats(E, () => E.newGame(0), beg, r, e, (S) => !E.legal(S).length), 42, 56);
  }
  function testEasyCorridor1904() {
    head('Corridor: Easy can be beaten (#1904)');
    const E = loadEngine('corridor', 'CorridorEngineFactory');
    const beg = (S, r) => {
      const l = E.candidates(S), p = S.turn, path = E.path(S, p);
      const walks = l.filter((m) => m.t === 'm'), walls = l.filter((m) => m.t === 'w');
      const step = walks.find((m) => path && m.to === path[1]), x = r();
      return walls.length && x < 0.15 ? pick(walls, r) : step && x < 0.8 ? step : pick(walks, r);
    };
    rate('corridor', 200, (r, e) => seats(E, () => E.newGame(), beg, r, e), 40, 60);
  }
  function testEasyYote1904() {
    head('Yote: Easy can be beaten (#1904)');
    const E = loadEngine('yote', 'YoteEngineFactory');
    rate('yote', 100, (r, e) => {
      const S = E.newState('ai', 'easy');
      let n = 0;
      while (!S.result && n++ < 600) {
        E.apply(S, S.turn === e + 1 ? E.aiMove(S, 'easy', r) : top(E.legal(S.board, S.hand, S.turn), (m) => {
          const C = J(S), a = E.apply(C, m);
          return C.result && C.result.winner === S.turn ? 1000 : a ? a.caps.length : -1;
        }, r));
      }
      return !S.result ? null : S.result.winner === e + 1 ? 1 : S.result.winner ? 0 : 0.5;
    }, 35, 56);
  }
  function testEasyApiary1904() {
    head('Apiary: Easy can be beaten (#1904)');
    const E = loadEngine('apiary', 'ApiaryEngineFactory');
    const beg = (S, r) => {
      const p = S.turn;
      return top(E.moves(S), (m) => {
        const C = E.clone(S);
        E.play(C, m);
        if (C.winner === p) return 1000;
        return Math.max(0, E.around(C, 1 - p) - E.around(S, 1 - p)) - Math.max(0, E.around(C, p) - E.around(S, p));
      }, r);
    };
    rate('apiary', 12, (r, e) => seats(E, () => E.newGame(), beg, r, e), 20, 60);
  }
  function testEasyGo1904() {
    head('Go 9x9: Easy can be beaten (#1904)');
    const E = loadEngine('go', 'GoEngineFactory');
    rate('go', 20, (r, e) => {
      const s = E.newState();
      let n = 0;
      while (s.passes < 2 && n++ < 160) {
        const p = s.turn, l = E.candidates(s).filter((x) => x !== E.PASS);
        E.play(s, p === e + 1 ? E.think(s, 'easy', r) : !l.length || (s.passes && n > 60) ? E.PASS : top(l, (i) => {
          const c = E.clone(s);
          E.play(c, i);
          return c.caps[p] - s.caps[p] - (E.group(c.board, i, true).libs === 1 ? 1 : 0);
        }, r));
      }
      return E.finalScore(s, r, 40).winner === e + 1 ? 1 : 0;
    }, 30, 70);
  }

  // Full games of these two are too slow for CI, so Easy's own moves are weighed instead. The
  // beginner plays both sides; wherever at least one move in five gives a piece away (3 points
  // or more after the best capture in reply, against the best move), Easy is asked for its move.
  function gifts(name, want, o, lo, hi) {
    let seen = 0, gave = 0;
    for (let g = 0; g < 200 && seen < want; g++) {
      const r = rng(1904 + g * 7919);
      let S = o.start(r);
      for (let n = 0; n < 40 && seen < want; n++) {
        const l = o.legal(S);
        if (!l.length) break;
        const net = (m) => {
          const C = o.next(S, m);
          return o.gain(S, m) - Math.max(0, ...o.legal(C).map((q) => o.gain(C, q)));
        };
        const nets = l.map(net), best = Math.max(...nets);
        if (nets.filter((v) => best - v >= 3).length >= l.length / 5) {
          for (let k = 0; k < o.asks; k++) {
            seen++;
            if (best - net(o.easy(S, r)) >= 3) gave++;
          }
        }
        S = o.next(S, pick(l.filter((m, i) => nets[i] === best), r));
      }
    }
    const pct = seen ? gave / seen * 100 : 0;
    ok(seen >= want, name + ': enough positions were weighed (' + seen + ')');
    ok(pct >= lo && pct <= hi, name + ': Easy gives a piece away ' + lo + '-' + hi + '% of the time it could (' + pct.toFixed(1) + '%)');
  }
  function testEasyChess1904() {
    head('Chess: Easy can be beaten (#1904)');
    const E = loadEngine('chess', 'ChessEngineFactory'), B = loadEngine('chess', 'ChessBotFactory');
    const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const worth = (x) => (x ? V[x.toLowerCase()] || 0 : 0);
    rate('chess', 24, (r, e) => {
      let S = E.parse(E.START);
      const fens = [E.START];
      for (let n = 0; n < 300; n++) {
        const st = E.status(fens), l = E.legal(S);
        if (st.over) return st.winner === null ? 0.5 : (st.winner === 'w') === (e === 0) ? 1 : 0;
        let m;
        if ((S.turn === 'w') === (e === 0)) {
          const x = B.think(E.fen(S), fens.slice(0, -1), { level: 'easy', rand: r });
          m = l.find((q) => q.from === x.from && q.to === x.to && (!x.promo || (q.promo || '').toLowerCase() === x.promo.toLowerCase()));
        } else {
          m = top(l, (q) => {
            const C = E.make(S, q), back = E.legal(C);
            if (!back.length && E.inCheck(C)) return 1000;
            return worth(q.captured) + worth(q.promo) - Math.max(0, ...back.map((z) => worth(z.captured)));
          }, r);
        }
        S = E.make(S, m);
        fens.push(E.fen(S));
      }
      return 0.5; // 150 moves each without a result counts as a draw
    }, 25, 65);
  }
  function testEasyShogi1904() {
    head('Shogi: Easy can be beaten (#1904)');
    const E = loadEngine('shogi', 'ShogiEngineFactory');
    const V = [0, 1, 3, 3, 5, 6, 8, 10, 0, 6, 6, 6, 6, 10, 12];
    const worth = (S, m) => (m.d ? 0 : V[Math.abs(S.b[m.t])] || 0);
    rate('shogi', 12, (r, e) => {
      const S = E.deal({ seed: 's' + r() });
      for (let n = 0; n < 300; n++) {
        const st = E.status(S);
        if (st.over) return st.winner < 0 ? 0.5 : st.winner === e ? 1 : 0;
        if (S.turn === e) { const x = E.think(S, 1, Math.floor(r() * 1e9)); E.play(S, x.move || x); continue; }
        E.play(S, top(E.legal(S), (m) => {
          const got = worth(S, m);
          E.play(S, m);
          const back = E.legal(S).map((q) => worth(S, q));
          E.undo(S);
          return back.length ? got - Math.max(0, ...back) : 1000;
        }, r));
      }
      return 0.5; // 150 moves each without a result counts as a draw
    }, 15, 70);
  }
  function testEasySittuyin1904() {
    head('Sittuyin: Easy sometimes gives a piece away (#1904)');
    const E = loadEngine('sittuyin', 'SittuyinEngineFactory');
    const V = { P: 1, G: 2, E: 3, H: 3, B: 5 };
    gifts('sittuyin', 150, {
      asks: 1, // its choice hangs on the position alone
      start: (r) => {
        const S = E.deal();
        E.autoPlace(S, r); E.ready(S); E.autoPlace(S, r); E.ready(S);
        return S;
      },
      legal: (S) => E.legal(S),
      next: (S, m) => { const C = J(S); E.commit(C, m); return C; },
      gain: (S, m) => (m.t !== m.f && S.b[m.t] ? V[String(S.b[m.t]).toUpperCase()] || 0 : 0),
      easy: (S) => E.ai(S, 1)
    }, 7, 20);
  }
  return {
    testEasyPushOut1904, testEasyFourInRow1904, testEasyCorridor1904, testEasyYote1904, testEasyApiary1904,
    testEasyGo1904, testEasyChess1904, testEasyShogi1904, testEasySittuyin1904
  };
};
