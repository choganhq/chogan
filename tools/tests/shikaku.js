// Garden Beds (#2022): a rectangle puzzle. The promise is one answer and no guessing, so the
// generator is checked against a second solver that shares no code with it: it walks the board
// square by square and tries every rectangle that starts there.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  const E = () => loadEngine('gardenbeds', 'GardenBedsEngineFactory');
  const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // every way to fill the board, up to two: the first bare square is the top left corner of its bed
  function answers(p) {
    const n = p.n, clue = new Array(n * n).fill(0), used = new Array(n * n).fill(false), found = [], beds = [];
    let largest = 0;
    for (const [cell, size] of p.c) { clue[cell] = size; largest = Math.max(largest, size); }
    (function fill(from) {
      if (found.length > 1) return;
      while (from < n * n && used[from]) from++;
      if (from === n * n) { found.push(beds.map((b) => b.join(',')).sort().join(';')); return; }
      const x = from % n, y = Math.floor(from / n);
      for (let w = 1; x + w <= n && !used[from + w - 1]; w++) {
        for (let h = 1; y + h <= n && w * h <= largest; h++) {
          let size = 0, count = 0, free = true;
          const cells = [];
          for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
            const q = j * n + i;
            if (used[q]) free = false;
            cells.push(q);
            if (clue[q]) { count++; size = clue[q]; }
          }
          if (!free || count > 1) break;
          if (count === 1 && size === w * h) {
            cells.forEach((q) => { used[q] = true; }); beds.push([x, y, w, h]);
            fill(from + 1);
            beds.pop(); cells.forEach((q) => { used[q] = false; });
          }
        }
      }
    })(0);
    return found;
  }

  function testPuzzles() {
    head('Garden Beds: one answer, reached without guessing (#2022)');
    const e = E(), seen = new Set();
    for (const level of e.LEVELS) {
      const spec = e.SPEC[level], cases = level === 'hard' ? 6 : 12;
      let good = 0, one = 0, won = 0, plain = 0, sizes = 0;
      for (let seed = 1; seed <= cases; seed++) {
        const p = e.make(level, rng(seed * 97));
        if (!p) continue;
        seen.add(JSON.stringify(p));
        if (p.n === spec.n && e.valid(p)) good++;
        if (p.c.every((c) => c[1] >= 2 && c[1] <= spec.max)) sizes++;
        const all = answers(p);
        if (all.length === 1) one++;
        if (!e.solve(p, false).solved) plain++;
        // a player who only follows hints gets to the end by the real rules
        let beds = [];
        for (let step = 0; step < p.c.length && !e.done(p, beds); step++) {
          const h = e.hint(p, beds);
          if (!h || h.wrong) break;
          beds = e.add(beds, h.rect);
        }
        if (e.done(p, beds) && all[0] === beds.map((b) => b.join(',')).sort().join(';')) won++;
      }
      ok(good === cases, level + ': ' + spec.n + '×' + spec.n + ' and taken back from storage (' + good + ' of ' + cases + ')');
      ok(sizes === cases, level + ': no bed of one square, none above ' + spec.max + ' (' + sizes + ' of ' + cases + ')');
      ok(one === cases, level + ': exactly one answer by a second solver (' + one + ' of ' + cases + ')');
      ok(won === cases, level + ': the hints alone finish it, with that answer (' + won + ' of ' + cases + ')');
      ok(level === 'hard' ? plain === cases : plain === 0, level + ': looking ahead is asked only of hard gardens (' + plain + ' of ' + cases + ')');
    }
    ok(seen.size === 30, 'no two gardens are the same (' + seen.size + ')');
    ok(JSON.stringify(e.make('medium', rng(42))) === JSON.stringify(e.make('medium', rng(42))), 'the same seed is the same garden, so the daily one is the same for everyone');
    // the second solver can say no: two numbers that can be laid either way
    ok(answers({ n: 2, c: [[0, 2], [3, 2]] }).length === 2, 'the second solver sees two answers where there are two');
    ok(!e.solve({ n: 2, c: [[0, 2], [3, 2]] }, true).solved, 'and the game\'s solver does not call that garden solved');
  }

  function testMoves() {
    head('Garden Beds: drawing, removing and hints (#2022)');
    const e = E(), p = e.make('medium', rng(5)), answer = e.solve(p, true).rects;
    ok(e.span([3, 4], [1, 1]).join() === '1,1,3,4', 'a drag in any direction is the same bed');
    ok(e.add([[0, 0, 2, 2], [4, 0, 2, 1]], [1, 1, 2, 2]).join(';') === '4,0,2,1;1,1,2,2', 'a new bed replaces the ones under it');
    ok(e.under(p, [[2, 0, 2, 2]], p.n + 3) === 0 && e.under(p, [[2, 0, 2, 2]], 0) === -1, 'a tap finds the bed under it');
    ok(!e.done(p, []) && e.done(p, answer) && !e.done(p, answer.slice(1)), 'done is every square in a right bed');
    ok(!e.done(p, [[0, 0, p.n, p.n]]), 'one bed over everything is not done');
    const wrong = [0, 0, p.n, 1], h = e.hint(p, [wrong]);
    ok(!!h && h.wrong && e.same(h.rect, wrong), 'a bed that is not part of the answer is pointed at first');
    const half = answer.slice(0, 3), next = e.hint(p, half);
    ok(!!next && !next.wrong && !half.some((r) => e.same(r, next.rect)) && answer.some((r) => e.same(r, next.rect)) && e.good(p, next.rect), 'otherwise the next bed of the answer is offered');
    ok(e.hint(p, answer) === null, 'a finished garden has no hint');
    ok(e.onBoard(p, [0, 0, 2, 2]) && !e.onBoard(p, [7, 0, 2, 1]) && !e.onBoard(p, [0, 0, 0, 2]) && !e.onBoard(p, null), 'a saved bed has to lie on the board');
    ok(!e.valid(null) && !e.valid({ n: 8, c: [] }) && !e.valid({ n: p.n, c: p.c.slice(1) }) && !e.valid({ n: p.n, c: p.c.concat([p.c[0]]) }), 'a damaged garden is not taken back');
  }

  function testPage() {
    head('Garden Beds: the page and its catalogue entry (#2022)');
    const page = fs.readFileSync(path.join(ROOT, 'www/games/gardenbeds/index.html'), 'utf8');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const g = games.find((x) => x.id === 'gardenbeds');
    ok(!!g && g.cat === 'puzzle' && g.people === 1, 'listed as a one-player puzzle');
    ok(!!g && page.includes("accent: '" + g.color + "'"), 'the page uses the listed colour');
    const lin = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (x) => {
      const [r, gr, b] = lin(x), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, y = f(r * 0.2126 + gr * 0.7152 + b * 0.0722);
      return [116 * y - 16, 500 * (f((r * 0.4124 + gr * 0.3576 + b * 0.1805) / 0.95047) - y), 200 * (y - f((r * 0.0193 + gr * 0.1192 + b * 0.9505) / 1.08883))];
    };
    const strict = new Set(require('../accent-exclusions').ACCENT_GUARDS.concat('corners', 'fourfold', 'spinner', 'tiletunes', 'trails'));
    const others = games.filter((x) => x.id !== 'gardenbeds');
    const close = others.filter((x) => {
      const a = lab(x.color), b = lab(g.color);
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < (x.cat === g.cat || strict.has(x.id) ? 15 : 8);
    });
    ok(others.length > 100 && close.length === 0, 'the colour is apart from the other games (' + close.map((x) => x.id).join(' ') + ')');
    ok(page.includes('E.valid(') && page.includes('ctx.autosave(') && page.includes('ctx.tutorialIfNew(TUT)'), 'saves, resumes and teaches');
    ok(page.includes("C.daily('gardenbeds', date).rng") && page.includes("C.stats.daily('gardenbeds'"), 'has a daily garden');
    for (const id of ['bed-win', 'bed-hard', 'bed-ten']) ok(page.includes("C.achievements.unlock('" + id + "')"), id + ' is unlocked by the page');
    ok(page.includes('data-colors="eink"'), 'has its own E-ink colours');
  }

  return { testGardenBedsPuzzles: testPuzzles, testGardenBedsMoves: testMoves, testGardenBedsPage: testPage };
};
