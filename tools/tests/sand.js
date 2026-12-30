// Sandpour (#2023): the sand, the wall-to-wall clear, the saved round, and a bot that wins
// levels by playing the real rules, so a target can't be raised out of reach unnoticed.
'use strict';

module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  const load = () => T.loadEngine('sandpour', 'SandpourEngineFactory');
  let E = null;

  const empty = (mode, level) => { const S = E.create(mode || 'level', level || 1, 7); S.cur.y = 0; return S; };
  const count = (S) => S.grid.reduce((n, v) => n + (v ? 1 : 0), 0);
  const put = (S, x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) S.grid[y * E.W + x] = c; S.top = Math.min(S.top, y0); S.settled = false; };
  // run the sand alone: the falling piece is held at the top
  const run = (S, n) => { const ev = []; for (let i = 0; i < n; i++) { S.cur.y = 0; S.fall = 0; S.landT = 0; ev.push(...E.tick(S, 1 / 120, false)); } return ev; };

  function testSandEngine() {
    head('Sandpour: grains, spans and scoring (#2023)');
    E = load();
    let S = empty();
    put(S, 40, 100, 1, 1, 1);
    run(S, 100);
    ok(S.grid[(E.H - 1) * E.W + 40] === 1 && count(S) === 1, 'a grain falls to the floor');
    S = empty();
    put(S, 36, E.H - 24, 8, 24, 2);
    run(S, 600);
    let lo = E.W, hi = 0;
    for (let i = 0; i < S.grid.length; i++) if (S.grid[i]) { lo = Math.min(lo, i % E.W); hi = Math.max(hi, i % E.W); }
    ok(count(S) === 192 && S.settled, 'a column slides into a heap and no grain is lost or made');
    // it must run out to the sides, but stay a heap: sand that levels out into a sheet of a few
    // rows bridges the walls by itself, and the game plays without a player
    ok(hi - lo > 16 && hi - lo < 28, 'the heap is wider than the column was, and still a heap (' + (hi - lo + 1) + ' grains)');

    S = empty();
    put(S, 0, E.H - 2, E.W - 1, 2, 1);
    ok(E.spans(S).length === 0, 'one grain short of the right wall clears nothing');
    S = empty();
    put(S, 1, E.H - 2, E.W - 1, 2, 1);
    ok(E.spans(S).length === 0, 'one grain short of the left wall clears nothing');
    S = empty();
    const half = E.W / 2;
    put(S, 0, E.H - 1, half, 1, 1); put(S, half, E.H - 2, half, 1, 1); put(S, half, E.H - 1, half, 1, 2);
    ok(E.spans(S).length === E.W, 'a patch that meets only at a corner still counts as one');
    put(S, half, E.H - 2, half, 1, 2);
    ok(E.spans(S).length === 0, 'two colours never make one bridge');

    S = empty();
    put(S, 0, E.H - 2, E.W, 2, 3);
    put(S, 0, E.H - 4, 40, 2, 1);
    let ev = run(S, 200);
    const clear = ev.find((e) => e.type === 'clear');
    ok(clear && clear.grains === 2 * E.W && clear.chain === 1 && S.score === 2 * E.W, 'a bridge is removed and scores its grains');
    ok(count(S) === 80 && S.clears === 1, 'the sand of the other colour stays and falls');

    // the second bridge only closes once the first is gone and the block on the pillar drops
    S = empty('endless');
    put(S, 0, E.H - 2, E.W, 2, 1);
    put(S, 0, E.H - 4, E.W - 8, 2, 2);
    put(S, 0, E.H - 8, E.W - 8, 4, 3);
    put(S, E.W - 8, E.H - 6, 8, 4, 1);
    put(S, E.W - 8, E.H - 8, 8, 2, 2);
    ok(E.spans(S).every((i) => (S.grid[i] & 7) === 1), 'only the first colour bridges at the start');
    ev = run(S, 600);
    const chains = ev.filter((e) => e.type === 'clear');
    ok(chains.length === 2 && chains[1].chain === 2 && chains[1].points === chains[1].grains * 2, 'a clear that sets off another scores it twice over');

    S = empty();
    for (let y = E.LINE - 1; y < E.H; y++) for (let x = 0; x < E.W; x++) S.grid[y * E.W + x] = 1 + (((x / 2) | 0) % 2);
    S.top = 0; S.settled = false;
    ev = run(S, 40);
    ok(S.over && ev.some((e) => e.type === 'over'), 'sand resting above the line ends the round');
    ok(E.tick(S, 0.1, false).length === 0 && E.hardDrop(S).length === 0 && !E.move(S, 4), 'a finished round takes no more input');
  }

  function testSandPieces() {
    head('Sandpour: pieces, walls and the saved round');
    E = load();
    ok(E.SHAPES.length === 7 && E.SHAPES.every((s) => s.every((r) => r.length === 4)), 'seven shapes of four squares');
    let S = E.create('level', 1, 11);
    ok(E.move(S, -999) && S.cur.x === 0 && !E.move(S, -4), 'the left wall stops a piece');
    E.move(S, 999);
    ok(S.cur.x + E.width(S.cur.t, S.cur.r) * E.K === E.W, 'the right wall stops it flush');
    for (let i = 0; i < 8; i++) E.rotate(S, i < 4 ? 1 : -1);
    ok(!E.collides(S, S.cur.t, S.cur.r, S.cur.x, S.cur.y), 'turning against a wall never leaves a piece inside it');
    const col = S.cur.c;
    E.hardDrop(S);
    ok(count(S) === 4 * E.K * E.K && S.grid.every((v) => !v || (v & 7) === col), 'a landed piece becomes 256 grains of its colour');
    ok(S.pieces === 1 && S.cur.y === 0, 'the next piece is there at once');

    const seq = (seed) => { const A = E.create('level', 9, seed), out = []; for (let i = 0; i < 8; i++) { out.push(A.cur.t + ':' + A.cur.c); E.hardDrop(A); } return out.join(); };
    ok(seq(5) === seq(5) && seq(5) !== seq(6), 'the seed decides the pieces');
    const cols = (mode, l, score) => { const A = E.create(mode, l, 3), n = [0, 0, 0, 0, 0]; for (let i = 0; i < 109; i++) { A.score = score; if (i > 8) n[A.next.c]++; E.hardDrop(A); A.grid.fill(0); A.over = A.won = false; } return n; };
    ok([1, 5, 12].every((l) => { const n = cols('level', l, 0); return n[4] === 0 && Math.min(n[1], n[2], n[3]) > 25; }) && cols('endless', 1, 5999)[4] === 0, 'three colours in the levels and at the start of Endless');
    const late = cols('endless', 1, 6000);
    ok(late[4] >= 8 && late[4] <= 12, 'far into Endless a fourth colour comes about once in ten pieces (' + late[4] + ' of 101)');

    S = E.create('level', 6, 21);
    for (let i = 0; i < 6; i++) { E.move(S, i % 2 ? 28 : -28); E.hardDrop(S); run(S, 60); }
    const saved = JSON.parse(JSON.stringify(E.serialize(S))), B = E.restore(saved);
    ok(B && B.grid.join() === S.grid.join() && B.score === S.score && B.cur.t === S.cur.t && B.level === 6, 'a saved round comes back');
    const go = (A) => { for (let i = 0; i < 4; i++) { E.hardDrop(A); run(A, 200); } return A.grid.join(); };
    ok(go(S) === go(B), 'and goes on exactly as the unsaved one would');
    ok(E.restore(null) === null && E.restore({ grid: 'x' }) === null && E.restore(Object.assign({}, saved, { grid: saved.grid.replace(/^./, 'z') })) === null, 'a broken save is refused');
  }

  // a plain greedy player: tries every turn and column, lets the sand settle, keeps the best
  function clone(S) { const o = Object.assign({}, S); o.grid = S.grid.slice(); o.bag = S.bag.slice(); o.cbag = S.cbag.slice(); o.cur = Object.assign({}, S.cur); o.next = Object.assign({}, S.next); o.clearing = S.clearing && S.clearing.slice(); return o; }
  function quiet(S) { let n = 0; while ((!S.settled || S.clearing) && !S.over && !S.won && n++ < 2000) { S.cur.y = 0; S.landT = 0; S.fall = 0; E.tick(S, 1 / 120, false); } }
  function value(S) {
    const g = S.grid, W = E.W, H = E.H, seen = new Uint8Array(W * H);
    let v = 0, top = H;
    for (let i = 0; i < W * H; i++) {
      if (!g[i]) continue;
      if (((i / W) | 0) < top) top = (i / W) | 0;
      if (seen[i]) continue;
      const c = g[i] & 7, q = [i];
      let lo = W, hi = 0;
      seen[i] = 1;
      for (let h = 0; h < q.length; h++) {
        const x = q[h] % W, y = (q[h] - x) / W;
        lo = Math.min(lo, x); hi = Math.max(hi, x);
        for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
          const nx = x + dx, ny = y + dy, j = ny * W + nx;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && !seen[j] && (g[j] & 7) === c) { seen[j] = 1; q.push(j); }
        }
      }
      const wide = hi - lo + 1;
      v += wide * wide * (lo === 0 || hi === W - 1 ? 1.6 : 1);
    }
    return v - (H - top) * (H - top) * 3;
  }
  function play(S, limit) {
    let pieces = 0;
    while (!S.over && !S.won && pieces < limit) {
      let best = null, bv = -1e18;
      for (let r = 0; r < 4; r++) for (let x = 0; x < E.W; x += 8) {
        const c = clone(S);
        for (let i = 0; i < r; i++) E.rotate(c, 1);
        E.move(c, x - c.cur.x);
        const before = c.score;
        E.hardDrop(c);
        if (!c.over) quiet(c);
        const v = (c.over ? -1e12 : 0) + (c.score - before) * 100 + value(c);
        if (v > bv) { bv = v; best = { r, x }; }
      }
      for (let i = 0; i < best.r; i++) E.rotate(S, 1);
      E.move(S, best.x - S.cur.x);
      E.hardDrop(S);
      quiet(S);
      pieces++;
    }
    return pieces;
  }

  function testSandBot() {
    head('Sandpour: the levels can be won');
    E = load();
    for (const [level, seed, limit] of [[1, 3, 40], [5, 1, 80], [12, 2, 150]]) {
      const S = E.create('level', level, seed);
      const n = play(S, limit);
      ok(S.won && S.score >= E.TARGETS[level - 1], 'a plain greedy player wins level ' + level + ' by the real rules (' + n + ' pieces, ' + S.score + ' points)');
    }
    ok(E.TARGETS.length === E.LEVELS && E.TARGETS.every((t, i) => !i || t > E.TARGETS[i - 1]), 'every level asks more than the one before');
  }

  // Drops every piece on one spot, or on the two walls in turn, without looking at it. The first
  // version was won like this, all twelve levels, and Endless never ended.
  const BLIND = { centre: () => 0, 'left wall': () => -999, 'right wall': () => 999, 'the walls in turn': (n) => (n % 2 ? 999 : -999) };
  function blind(S, name, limit) {
    let n = 0;
    while (!S.over && !S.won && n < limit) { const d = BLIND[name](n); if (d) E.move(S, d); E.hardDrop(S); quiet(S); n++; }
    return n;
  }
  function testSandBlind() {
    head('Sandpour: dropping without looking loses');
    E = load();
    for (const name of Object.keys(BLIND)) {
      const ends = [101, 202, 303].map((seed) => { const S = E.create('endless', 1, seed), n = blind(S, name, 60); return S.over ? n : 0; });
      ok(ends.every((n) => n > 0), 'Endless is over within 60 pieces: ' + name + ' (' + ends.map((n) => n || 'still going').join(', ') + ')');
    }
    let won = 0, played = 0;
    for (const name of Object.keys(BLIND)) for (let level = 1; level <= E.LEVELS; level++) {
      const S = E.create('level', level, level * 31 + 7);
      blind(S, name, 60); played++;
      if (S.won) won++;
    }
    ok(played === 48 && won <= 4, 'and it wins hardly any level (' + won + ' of ' + played + ')');
  }

  function testSandPage() {
    head('Sandpour: the page and its catalogue entry');
    const page = fs.readFileSync(path.join(ROOT, 'www/games/sandpour/index.html'), 'utf8');
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const g = all.find((x) => x.id === 'sandpour');
    ok(!!g && g.cat === 'skill' && g.people === 1, 'listed as a one-player skill game');
    ok(page.includes("accent: '" + g.color + "'"), 'the page draws with the listed colour');
    // our own game: the trademarked name of the falling-block classic appears nowhere
    ok(!/tetris|тетрис|تتریس|تتريس|俄罗斯方块/i.test(page + JSON.stringify(g)), 'no trademarked name in the page or the catalogue entry');
    const lin = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (x) => {
      const [r, gr, b] = lin(x), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, y = f(r * 0.2126 + gr * 0.7152 + b * 0.0722);
      return [116 * y - 16, 500 * (f((r * 0.4124 + gr * 0.3576 + b * 0.1805) / 0.95047) - y), 200 * (y - f((r * 0.0193 + gr * 0.1192 + b * 0.9505) / 1.08883))];
    };
    const strict = new Set(require('../accent-exclusions').ACCENT_GUARDS.concat('corners', 'fourfold', 'spinner', 'tiletunes', 'trails'));
    const others = all.filter((x) => x.id !== 'sandpour');
    const close = others.filter((x) => Math.hypot(...lab(x.color).map((v, i) => v - lab(g.color)[i])) < (x.cat === 'skill' || strict.has(x.id) ? 15 : 8)).map((x) => x.id);
    ok(others.length > 100 && !close.length, 'the accent keeps its distance from ' + others.length + ' other games' + (close.length ? ' (too close: ' + close.join(', ') + ')' : ''));
    for (const id of ['sa-first', 'sa-chain', 'sa-big', 'sa-all']) ok(page.includes("unlock('" + id + "')"), 'the page can unlock ' + id);
    ok(/E\.restore\(/.test(page) && /ctx\.autosave\(/.test(page) && /ctx\.tutorialIfNew\(TUT\)/.test(page) && /C\.onPause\(/.test(page), 'save, resume, tutorial and pause are wired');
    ok(/function mark\(i, x, y, eink\)/.test(page) && /C\.eink/.test(page), 'every sand has a pattern, and E-ink its own drawing');
  }

  return { testSandEngine, testSandPieces, testSandBot, testSandBlind, testSandPage };
};
