// Little Boat (#2125): a tap pushes the boat, the push adds to the glide, rocks and logs bounce it.
// Every level ships with the line the bot found (sol); the tests play it back by the real physics.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('littleboat', 'LittleBoatEngineFactory');
  const LV = E.LV;
  const page = fs.readFileSync(path.join(ROOT, 'www/games/littleboat/index.html'), 'utf8');
  const sail = (h, taps) => { const S = E.start(h); for (const [x, y] of taps) { E.push(S, x, y); E.sail(h, S, 1e9); } return S; };

  function testLittleBoatPhysics() {
    head('Little Boat: a push adds to the glide, friction stops it, obstacles bounce it');
    const open = { start: [200, 500], harbour: [60, 60], rocks: [], logs: [] };
    const S = E.start(open);
    ok(!E.moving(S) && S.taps === 0, 'the boat starts still, with no taps');
    E.push(S, 200, 400);
    const v1 = S.vy;
    ok(v1 < 0 && S.vx === 0 && S.taps === 1, 'a tap above pushes the boat up and counts');
    E.push(S, 200, 400);
    ok(Math.abs(S.vy - 2 * v1) < 1e-9, 'a second push adds to the speed it already has');
    E.sail(open, S, 1e9);
    ok(!E.moving(S), 'friction brings it to rest');
    const P = sail(open, [[200, 300]]), Q2 = sail(open, [[200, 440]]);
    ok(P.y < 300 - 20 && Q2.y > 440, 'a long tap glides past its point and a short one stops before it (' + P.y.toFixed(0) + ', ' + Q2.y.toFixed(0) + ')');
    const rock = { start: [200, 500], harbour: [60, 60], rocks: [[215, 380, 30]], logs: [] };
    const R = sail(rock, [[200, 300]]);
    ok(R.hits > 0 && Math.abs(R.x - 200) > 10, 'a rock sends it off at an angle');
    const log = { start: [200, 500], harbour: [60, 60], rocks: [], logs: [[150, 360, 250, 420]] };
    const G = sail(log, [[200, 300]]);
    ok(G.hits > 0 && Math.abs(G.x - 200) > 10, 'a log sends it off at an angle');
    let inside = true;
    for (let a = 0; a < 16; a++) {
      const h = LV[23], Q = E.start(h);
      E.push(Q, Math.round(200 + 190 * Math.cos(a)), Math.round(300 + 290 * Math.sin(a)));
      while (E.moving(Q)) { E.step(h, Q); if (Q.x < 0 || Q.x > E.W || Q.y < 0 || Q.y > E.H) inside = false; }
    }
    ok(inside, 'the banks keep it in the water');
  }

  function testLittleBoatLevels() {
    head('Little Boat: every level is won by its bot line, and none by a single tap');
    ok(LV.length >= 20 && LV.length <= 30, LV.length + ' levels');
    // the order the suggestion asks for in the first five
    const shape = LV.slice(0, 5).map((h) => h.rocks.length + '/' + h.logs.length).join(' ');
    ok(shape === '1/0 2/0 0/1 0/2 3/0', 'levels 1-5 are one rock, two rocks, one log, a two-log channel, three rocks (' + shape + ')');
    const h5 = LV[4].harbour;
    ok((h5[0] < 80 || h5[0] > E.W - 80) && (h5[1] < 80 || h5[1] > E.H - 80), 'level 5 has its harbour in a corner');
    ok(LV.every((h) => h.rocks.length + h.logs.length > 0), 'no level is plain open water');
    const lost = [], short = [], one = [], straight = [];
    let sims = 0;
    LV.forEach((h, i) => {
      const R = E.replay(h, h.sol, 1e9);
      if (!R || !R.docked || R.taps !== h.sol.length) lost.push(i + 1);
      if (h.sol.length < 2 || E.parOf(h) !== h.sol.length + 1) short.push(i + 1);
      // a finger anywhere, every 5 units; the exhaustive search over every unit was run when the levels were made
      for (let x = 0; x <= E.W; x += 5) for (let y = 0; y <= E.H; y += 5) { sims++; if (sail(h, [[x, y]]).docked) { one.push(i + 1); x = y = 1e9; } }
      const dx = h.harbour[0] - h.start[0], dy = h.harbour[1] - h.start[1], len = Math.sqrt(dx * dx + dy * dy);
      for (let d = 2; d <= 600; d += 2) {
        const x = h.start[0] + dx / len * d, y = h.start[1] + dy / len * d;
        if (x < 0 || x > E.W || y < 0 || y > E.H) break;
        if (sail(h, [[Math.round(x), Math.round(y)]]).docked) { straight.push(i + 1); break; }
      }
    });
    ok(!lost.length, 'the bot line reaches the harbour on every level' + (lost.length ? ': not ' + lost.join(' ') : ''));
    ok(!short.length, 'par is one tap over the bot line, which is at least two taps' + (short.length ? ': not ' + short.join(' ') : ''));
    ok(sims > 100000 && !one.length, 'no single tap docks on any level' + (one.length ? ': ' + one.join(' ') : ''));
    ok(!straight.length, 'no straight tap at the harbour docks, at any strength' + (straight.length ? ': ' + straight.join(' ') : ''));
    // share of runs that still dock when every tap of the bot line lands up to 8 units off: the finger, not a new idea
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const off = (v, max) => Math.max(0, Math.min(max, v));
    const easy = LV.map((h) => {
      let n = 0;
      for (let k = 0; k < 1000; k++) {
        const log = h.sol.map((t) => { let x, y; do { x = Math.floor(rnd() * 17) - 8; y = Math.floor(rnd() * 17) - 8; } while (x * x + y * y > 64); return [t[0], off(t[1] + x, E.W), off(t[2] + y, E.H)]; });
        const R = E.replay(h, log, 1e9);
        if (R && R.docked) n++;
      }
      return n / 1000;
    });
    // after the five the suggestion fixes; 8 points of slack for neighbours that are as hard as each other
    const steep = easy.map((v, i) => i > 5 && v > easy[i - 1] + 0.08 ? i + 1 : 0).filter(Boolean);
    ok(easy.length === LV.length && !steep.length, 'from level 6 on, no level forgives a finger more than the one before it' + (steep.length ? ': ' + steep.join(' ') : ''));
    const keys = new Set(LV.map((h) => JSON.stringify([h.start, h.harbour, h.rocks, h.logs])));
    ok(keys.size === LV.length, 'all levels differ');
  }

  function testLittleBoatScoring() {
    head('Little Boat: stars against par, best per level, and a saved run');
    ok(E.stars(4, 3) === 1 && E.stars(3, 3) === 2 && E.stars(2, 3) === 3 && E.stars(1, 3) === 3, 'one star to finish, two at par, three under par');
    let best = E.cleanBest(null);
    ok(best.length === LV.length && E.open(best, 0) && !E.open(best, 1), 'only level 1 is open at first');
    best = E.record(best, 0, 5);
    ok(best[0] === 5 && E.open(best, 1), 'finishing opens the next level');
    best = E.record(best, 0, 3);
    best = E.record(best, 0, 7);
    ok(best[0] === 3, 'the best run is kept');
    ok(E.cleanBest([2, -1, 'x', 1.5])[0] === 2 && E.cleanBest([2, -1, 'x', 1.5]).slice(1, 4).join() === '0,0,0', 'a damaged save is cleaned');
    const h = LV[0], S = E.start(h);
    E.push(S, h.sol[0][1], h.sol[0][2]);
    E.sail(h, S, 40);
    const B = E.replay(h, [[0, h.sol[0][1], h.sol[0][2]]], S.tick);
    ok(!!B && B.x === S.x && B.y === S.y && B.vx === S.vx && B.tick === 40, 'a run replays to the same spot mid-glide');
    ok(E.replay(h, [[0, 1e9, 0]], 10) === null && E.replay(h, 'x', 10) === null && E.replay(h, [[0, 'a', 1]], 10) === null, 'a bad log is refused');
    const v = E.toView(true, 30, 70), w = E.fromView(true, v[0], v[1]);
    ok(w[0] === 30 && w[1] === 70, 'the turned view maps a finger back to the same water');
  }

  function testLittleBoatCatalogue() {
    head('Little Boat: catalogue, strings, awards, accent and page guards');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const g = games.find((x) => x.id === 'littleboat');
    ok(!!g && g.cat === 'skill' && g.people === 1 && g.daily === false, 'in games.json as a one-player skill game');
    ok(LOCALE_CODES.length > 1 && LOCALE_CODES.every((l) => g.name[l] && g.summary[l] && page.includes(l + ": '" + g.name[l] + "'")), 'name and summary in every language, and the page uses the same name');
    const used = [...new Set([...page.matchAll(/C\.t\('(lbt\w+)'/g)].map((m) => m[1]))];
    ok(used.length > 10, used.length + ' game strings in use');
    const blocks = page.split(/\n      (?=[a-z]{2}: \{\n)/).slice(1);
    ok(blocks.length === LOCALE_CODES.length && blocks.every((b) => used.every((k) => new RegExp('\\b' + k + ": '").test(b.split('\n      }')[0]))), 'every string in every language');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = [...new Set([...page.matchAll(/unlock\('(lbt-[a-z]+)'\)/g)].map((m) => m[1]))];
    ok(ids.length === 4 && ids.every((id) => core.includes("{ id: '" + id + "'") && awards.includes("{ id: '" + id + "'")) && /lbt: 'littleboat'/.test(core), 'four awards, each with an icon and its texts');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => { const [R, G, B] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.sqrt(p.reduce((s, v, i) => s + (v - q[i]) * (v - q[i]), 0)); };
    const near = (list) => Math.min(...list.map((x) => dE(x.color, g.color)));
    const skill = games.filter((x) => x.cat === 'skill' && x.id !== g.id), rest = games.filter((x) => x.cat !== 'skill');
    const lum = rgb(g.color).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    ok(skill.length > 5 && near(skill) >= 15 && near(rest) >= 8 && 1.05 / (lum + 0.05) >= 4.5 && page.includes("accent: '" + g.color + "'"),
      'accent is ΔE ' + near(skill).toFixed(1) + ' from skill games, ' + near(rest).toFixed(1) + ' from the rest, and carries white text');
    ok(!/localStorage|pushState|https:\/\/|[{;]\s*inset\s*:/.test(page), 'no direct storage, history, remote address or inset shorthand');
    ok(/ctx\.autosave\(/.test(page) && /E\.replay\(/.test(page) && /ctx\.store\.set\('prog'/.test(page), 'progress and the run in hand are saved through the core');
    ok(/addEventListener\('pointerdown'/.test(page) && /addEventListener\('keydown'/.test(page) && /\.ch-scrim/.test(page), 'touch and keyboard, keys held back under a dialog');
  }

  return { testLittleBoatPhysics, testLittleBoatLevels, testLittleBoatScoring, testLittleBoatCatalogue };
};
