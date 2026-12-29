// Lamplight (#2018): lamps in a polygon room, won only when nothing stays in shadow. A rule
// that accepts a shadow the player can see, or a stored room nobody can solve, ruins the game.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  const E = () => loadEngine('lamplight', 'LamplightEngineFactory');
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  // further than the arrow keys' step, so a solution is never a single magic spot
  const NUDGE = 0.2;

  function testRules() {
    head('Lamplight: what counts as lit (#2018)');
    const e = E();
    const R = e.room({ o: [0, 0, 8, 0, 8, 4, 4, 4, 4, 8, 0, 8] });
    const dark = (p) => e.dark(R, [e.visible(R, p)]).area;
    ok(e.wins(R, 1, [[2, 2]]) && dark([2, 2]) < 1e-6, 'the corner of an L sees both arms');
    // the edge of the shadow runs from the lamp through (4,4), so its size is known exactly
    for (const d of [2, 0.3, 0.01]) {
      ok(Math.abs(dark([4 + d, 2]) - 4 * d) < 1e-3 && !e.wins(R, 1, [[4 + d, 2]]), 'a lamp ' + d + ' past the corner leaves a shadow of ' + 4 * d + ' and does not win');
    }
    ok(e.wins(R, 1, [[4, 2]]) && e.wins(R, 1, [[2, 4]]) && e.wins(R, 1, [[4, 4 - 0.2]]), 'a lamp in line with a wall still lights all of it');
    ok(!e.wins(R, 2, [[2, 2]]), 'a lit room with a lamp still in hand is not finished');
    ok(!e.wins(R, 1, [[6, 6]]) && !e.wins(R, 1, [[2, 2], [2, 2]]), 'a lamp outside the room, or one lamp too many, never wins');
    const P = e.room({ o: [0, 0, 10, 0, 10, 6, 0, 6], h: [[5, 2, 6, 3, 5, 4, 4, 3]] });
    ok(!e.valid(P, [5, 3]) && e.dark(P, [e.visible(P, [1, 3])]).area > 5 && !e.wins(P, 1, [[1, 3]]), 'a pillar casts a shadow and nothing can stand inside it');
    ok(e.wins(P, 2, [[5, 1], [5, 5]]) === (e.dark(P, [e.visible(P, [5, 1]), e.visible(P, [5, 5])]).area <= e.DARK_MAX), 'two lamps are judged by what neither of them sees');
    ok(e.DARK_MAX <= 0.004 && e.DARK_MAX > 0, 'the tolerated darkness stays far below anything visible');
  }

  function testRooms() {
    head('Lamplight: every stored room is solvable, with room to spare (#2018)');
    const e = E();
    ok(e.LEVELS.length === 60 && e.CHAPTERS === 6 && e.PER === 10, '60 rooms in six chapters of ten');
    const seen = new Set(), bad = { shape: [], win: [], nudge: [], shadow: [] };
    let last = 0;
    for (let i = 0; i < e.LEVELS.length; i++) {
      const L = e.level(i), R = L.room, k = L.k, s = L.sol;
      const ints = [].concat(L.def.o, ...(L.def.h || [])).every((v) => Number.isInteger(v) && v >= 0 && v <= 20);
      const key = JSON.stringify([L.def.o, L.def.h || []]);
      if (!ints || seen.has(key) || k < 1 || k > 4 || k < last - 1) bad.shape.push(i + 1);
      seen.add(key);
      last = k;
      if (s.length !== k || !e.wins(R, k, s)) bad.win.push(i + 1);
      let soft = true;
      for (const [dx, dy] of DIRS) {
        for (let j = 0; j < k && soft; j++) {
          const m = s.map((p) => p.slice());
          m[j] = [m[j][0] + dx * NUDGE, m[j][1] + dy * NUDGE];
          soft = e.wins(R, k, m);
        }
        soft = soft && e.wins(R, k, s.map((p) => [p[0] + dx * NUDGE, p[1] + dy * NUDGE]));
      }
      if (!soft) bad.nudge.push(i + 1);
      // lamps heaped on one spot leave a shadow in every room that needs more than one
      const heap = s.map(() => e.pairs(L.def.w)[0]);
      if (k > 1 && (e.wins(R, k, heap) || e.dark(R, heap.map((p) => e.visible(R, p))).area <= e.DARK_MAX)) bad.shadow.push(i + 1);
      // and a one-lamp room is not won from just anywhere
      if (k === 1 && !R.verts.some((v) => DIRS.some(([dx, dy]) => { const p = [v[0] + dx * 0.4, v[1] + dy * 0.4]; return e.valid(R, p) && !e.wins(R, 1, [p]); }))) bad.shadow.push(i + 1);
    }
    ok(!bad.shape.length, 'rooms are whole-number, distinct, and need 1 to 4 lamps in rising order' + (bad.shape.length ? ': ' + bad.shape : ''));
    ok(!bad.win.length, 'every stored solution wins by the game’s own rule' + (bad.win.length ? '; not: ' + bad.win : ''));
    ok(!bad.nudge.length, 'every solution still wins with any lamp ' + NUDGE + ' off' + (bad.nudge.length ? '; not: ' + bad.nudge : ''));
    ok(!bad.shadow.length, 'every room has positions that leave a shadow and do not win' + (bad.shadow.length ? '; not: ' + bad.shadow : ''));
  }

  // Looks for k−1 lamps that light the room: every spot on a half-step grid, narrowed by
  // which sample points each one sees, so only promising sets reach the real rule.
  function fewer(e, L) {
    const R = L.room, b = R.box, k = L.k - 1, spots = [], pts = [];
    for (let y = b[1] + 0.25; y < b[3]; y += 0.5) for (let x = b[0] + 0.25; x < b[2]; x += 0.5) if (e.valid(R, [x, y])) spots.push([x, y]);
    for (let y = b[1] + 0.5; y < b[3]; y += 1) for (let x = b[0] + 0.5; x < b[2]; x += 1) if (e.inside(R, x, y)) pts.push([x, y]);
    for (const w of e.pairs(L.def.w)) pts.push(w);
    const within = (poly, x, y) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], d = poly[j];
        if ((a[1] > y) !== (d[1] > y) && x < (d[0] - a[0]) * (y - a[1]) / (d[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    };
    const words = Math.ceil(pts.length / 32);
    const sees = spots.map((s) => {
      const poly = e.visible(R, s), m = new Uint32Array(words);
      pts.forEach((p, i) => { if (within(poly, p[0], p[1])) m[i >> 5] |= 1 << (i & 31); });
      return m;
    });
    const by = pts.map((p, i) => spots.map((s, j) => j).filter((j) => sees[j][i >> 5] & (1 << (i & 31))));
    let steps = 0, found = null;
    (function cover(have, pick) {
      if (found || ++steps > 5000000) return;
      let miss = -1;
      for (let i = 0; i < pts.length; i++) {
        if (!(have[i >> 5] & (1 << (i & 31))) && (miss < 0 || by[i].length < by[miss].length)) miss = i;
      }
      if (miss < 0) {
        const lamps = pick.map((j) => spots[j]);
        while (lamps.length < k) lamps.push(spots[0]);
        if (e.wins(R, k, lamps)) found = lamps;
        return;
      }
      if (pick.length === k) return;
      for (const j of by[miss]) cover(have.map((v, n) => v | sees[j][n]), pick.concat(j));
    })(new Uint32Array(words), []);
    return { found, done: steps <= 5000000, spots: spots.length };
  }

  function testNoFewer() {
    head('Lamplight: no room can be lit with a lamp to spare (#2018)');
    const e = E();
    const won = [], open = [], proof = [], blind = [];
    for (let i = 0; i < e.LEVELS.length; i++) {
      const L = e.level(i);
      // k corners that no single spot sees two of: k − 1 lamps cannot see them all
      const w = e.pairs(L.def.w).map((p) => e.visible(L.room, p));
      if (w.length !== L.k || w.some((a, x) => w.some((c, y) => y > x && e.shared(a, c) > 1e-9))) proof.push(i + 1);
      if (L.k === 1) continue;
      const r = fewer(e, L);
      if (!r.spots) blind.push(i + 1);
      if (r.found) won.push(i + 1);
      if (!r.done) open.push(i + 1);
    }
    ok(!proof.length, 'each room has as many mutually hidden corners as it has lamps' + (proof.length ? '; not: ' + proof : ''));
    ok(!blind.length && !won.length && !open.length, 'a search with one lamp fewer finds no win' +
      (won.length ? '; lit: ' + won : '') + (open.length ? '; search cut short: ' + open : '') + (blind.length ? '; no spots: ' + blind : ''));
  }

  function testHint() {
    head('Lamplight: the hint walks to a solution (#2018)');
    const e = E();
    const bad = [];
    for (let i = 0; i < e.LEVELS.length; i++) {
      const L = e.level(i), start = L.sol.map(() => e.pairs(L.def.w)[0]);
      for (const from of [[], start]) {
        const lamps = from.map((p) => p.slice());
        for (let n = 0; n <= L.k; n++) {
          const h = e.hint(L.sol, lamps);
          if (!h) break;
          if (h.lamp < 0) lamps.push(h.at.slice()); else lamps[h.lamp] = h.at.slice();
        }
        if (!e.wins(L.room, L.k, lamps)) bad.push(i + 1);
      }
    }
    ok(!bad.length, 'at most one hint per lamp finishes every room' + (bad.length ? '; not: ' + bad : ''));
  }

  function testPage() {
    head('Lamplight: the page and its catalogue entry (#2018)');
    const page = fs.readFileSync(path.join(ROOT, 'www/games/lamplight/index.html'), 'utf8');
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((x) => x.id === 'lamplight');
    ok(!!g && g.cat === 'puzzle' && g.people === 1 && g.color === '#3C2A00', 'listed as a one-player puzzle');
    ok(page.includes("accent: '#3C2A00'"), 'the page draws with the listed colour');
    for (const id of ['lmp-win', 'lmp-chapter', 'lmp-all']) ok(page.includes("unlock('" + id + "')"), 'the page can unlock ' + id);
    ok(/ctx\.autosave\(/.test(page) && /ctx\.tutorialIfNew\(TUT\)/.test(page) && /C\.undoKey\(e\)/.test(page) && /C\.keyIs\(e, 'h'\)/.test(page), 'save, tutorial, undo and hint keys are wired');
    ok(/C\.eink\(\)/.test(page) && /data-colors="eink"/.test(page), 'the E-ink screen is drawn its own way');
    ok(/E\.wins\(/.test(page), 'the page wins by the tested rule');
  }

  return { testRules, testRooms, testNoFewer, testHint, testPage };
};
