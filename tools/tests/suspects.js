// Twenty Suspects (#2037): a deduction grid. The promise is that nobody ever has to guess, so
// the solver is checked here against a second, slower one that shares no code with it: every
// one of the 2^20 ways to call twenty people criminal or innocent, with its own reading of the clues.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  const W = 4, H = 5, N = 20, FULL = 2 ** N;
  const E = () => loadEngine('suspects', 'SuspectsEngineFactory');
  const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* ---- the second reading of a clue: places on a list, people counted one at a time ---- */
  const places = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) places.push({ x, y, i: places.length });
  const touch = (a, b) => a !== b && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1;
  function members([kind, a, b]) {
    const p = places[a], q = places[b];
    const rule = {
      row: (s) => s.y === a, col: (s) => s.x === a, near: (s) => touch(s, p), both: (s) => touch(s, p) && touch(s, q),
      above: (s) => s.x === p.x && s.y < p.y, below: (s) => s.x === p.x && s.y > p.y,
      left: (s) => s.y === p.y && s.x < p.x, right: (s) => s.y === p.y && s.x > p.x,
      between: (s) => (p.y === q.y ? s.y === p.y && (s.x - p.x) * (s.x - q.x) < 0 : s.x === p.x && (s.y - p.y) * (s.y - q.y) < 0),
      edge: (s) => s.x % (W - 1) === 0 || s.y % (H - 1) === 0, corner: (s) => s.x % (W - 1) === 0 && s.y % (H - 1) === 0
    }[kind];
    return places.filter(rule).map((s) => s.i);
  }
  // clue -> (board -> true or false); a board's bit i is one when person i is a criminal
  function reader(c) {
    const g = members(c.g), h = c.h ? members(c.h) : [], near = c.k === 'nearin' ? g.filter((i) => touch(places[i], places[c.p])) : g;
    const is = (x, i) => (Math.floor(x / 2 ** i) % 2) === c.w;
    const count = (x, l) => { let n = 0; for (const i of l) if (is(x, i)) n++; return n; };
    switch (c.k) {
      case 'count': return (x) => count(x, g) === c.n;
      case 'nearin': return (x) => count(x, near) === c.n;
      case 'part': return (x) => count(x, g) === c.n && is(x, c.p);
      case 'parity': return (x) => count(x, g) % 2 === c.n;
      case 'more': return (x) => count(x, g) > count(x, h);
      case 'same': return (x) => count(x, g) === count(x, h);
      case 'run': return (x) => { const s = g.map((i) => (is(x, i) ? '1' : '0')).join(''); return count(x, g) === c.n && s.includes('1'.repeat(c.n)); };
      default: throw new Error('unknown clue ' + c.k);
    }
  }
  // the people who are the same in every board of the list
  function agreed(boards) {
    let and = FULL - 1, or = 0;
    for (const x of boards) { and &= x; or |= x; }
    return and | (~or & (FULL - 1));
  }

  function testClues() {
    head('Twenty Suspects: every kind of clue means what it says (#2037)');
    const e = E(), r = rng(7), kinds = {}, groups = new Set();
    let read = 0, wrong = 0, untrue = 0;
    ok(e.GROUPS.length > 100, 'there are groups to speak about');
    const off = e.GROUPS.filter((g) => members(g.g).reduce((m, i) => m | (1 << i), 0) !== g.m);
    ok(!off.length, 'every group holds the right people' + (off.length ? ': ' + JSON.stringify(off[0].g) : ''));
    for (let k = 0; k < 6000; k++) {
      const sol = Math.floor(r() * FULL), c = e.someClue(sol, e.LEVELS[k % 3], r);
      if (!c) continue;
      const mine = reader(c);
      kinds[c.k + c.w] = (kinds[c.k + c.w] || 0) + 1; groups.add(c.g[0]);
      if (!mine(sol)) untrue++;
      for (let t = 0; t < 12; t++) { const x = t < 6 ? Math.floor(r() * FULL) : sol ^ (1 << Math.floor(r() * N)); read++; if (mine(x) !== e.holds(c, x)) wrong++; }
    }
    ok(Object.keys(kinds).length === 14 && Object.values(kinds).every((n) => n > 10), 'all seven kinds came up, about criminals and about innocents: ' + JSON.stringify(kinds));
    ok(groups.size === 11, 'and all eleven kinds of group: ' + [...groups].join(' '));
    ok(untrue === 0, 'a clue is always true of its own case');
    ok(read > 30000 && wrong === 0, 'the two readings agree on ' + read + ' boards (' + wrong + ' differ)');
  }

  function testBrute() {
    head('Twenty Suspects: the solver against all 2^20 boards (#2037)');
    const e = E();
    let cases = 0, steps = 0, unsound = 0, incomplete = 0, stuck = 0, single = 0, hints = 0;
    for (const level of e.LEVELS) for (let seed = 1; seed <= 2; seed++) {
      const p = e.generate(level, rng(seed * 977)), s = e.create(p), spoke = new Set();
      let boards = null;
      cases++;
      while (!e.done(s)) {
        for (const i of e.spoken(s)) if (!spoke.has(i)) {
          spoke.add(i);
          const says = reader(p.clues[i]), keep = [], bit = 1 << i, want = p.sol & bit;
          if (boards) { for (const x of boards) if ((x & bit) === want && says(x)) keep.push(x); }
          else for (let x = 0; x < FULL; x++) if ((x & bit) === want && says(x)) keep.push(x);
          boards = keep;
        }
        const sure = agreed(boards) & ~s.known, mine = e.forced(e.said(s), s.known, p.sol & s.known), h = e.hint(s);
        steps++;
        if (mine & ~sure) unsound++;
        if (sure & ~mine) incomplete++;
        // the clues a hint names must be enough by themselves, and they must settle somebody
        if (h && h.who) {
          const says = h.use.map((i) => reader(p.clues[i]));
          let and = FULL - 1, or = 0;
          const free = ~s.known & (FULL - 1), base = p.sol & s.known;
          for (let u = free; ; u = (u - 1) & free) { if (says.every((f) => f(base | u))) { and &= base | u; or |= base | u; } if (!u) break; }
          if (!(h.who & ~((and | ~or) & ~s.known)) && h.use.every((i) => s.known >> i & 1)) hints++;
        }
        if (!sure) { stuck++; break; }
        const who = places.find((q) => sure >> q.i & 1).i;
        if (e.mark(s, who, !!(p.sol >> who & 1)) !== 'ok') { stuck++; break; }
      }
      if (e.done(s)) {
        let left = 0; const all = p.clues.map(reader), start = p.start;
        for (let x = 0; x < FULL; x++) if ((x & start) === (p.sol & start) && all.every((f) => f(x))) left++;
        if (left === 1) single++;
      }
    }
    ok(cases === 6 && steps > 40, cases + ' cases, ' + steps + ' steps tried');
    ok(unsound === 0, 'nobody is called proven who is not (' + unsound + ')');
    ok(incomplete === 0, 'nobody who is proven is refused (' + incomplete + ')');
    ok(stuck === 0, 'every step has somebody provable (' + stuck + ')');
    ok(hints === steps, 'every hint names open clues that are enough by themselves (' + hints + ' of ' + steps + ')');
    ok(single === cases, 'exactly one answer fits all the clues (' + single + ' of ' + cases + ')');
  }

  function testCases() {
    head('Twenty Suspects: cases of every level over many seeds (#2037)');
    const e = E(), seen = new Set();
    for (const level of e.LEVELS) {
      let made = 0, good = 0, full = 0, unfit = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const p = e.generate(level, rng(seed * 31 + 5)); made++;
        seen.add(p.sol + ':' + JSON.stringify(p.clues));
        if (e.pop(p.start) === 1 && p.clues.length === N && p.clues.every((c) => c && reader(c)(p.sol))) full++;
        // a player who always takes a provable person, in no clever order, gets to the end
        const s = e.create(p), r = rng(seed);
        while (!e.done(s)) {
          const f = e.forced(e.said(s), s.known, p.sol & s.known), open = places.filter((q) => f >> q.i & 1);
          if (!open.length) break;
          const q = open[Math.floor(r() * open.length)].i;
          if (e.mark(s, q, !!(p.sol >> q & 1)) !== 'ok') break;
        }
        if (e.done(s) && s.miss === 0) good++;
        if (!e.fits(level, p.grade)) unfit++;
      }
      ok(made === 12 && full === made, level + ': one person starts, and all twenty have a true clue (' + full + ' of ' + made + ')');
      ok(good === made, level + ': solved without a guess, whatever the order (' + good + ' of ' + made + ')');
      ok(unfit === 0, level + ': as hard as its name says (' + unfit + ' are not)');
    }
    ok(seen.size === 36, 'no two cases are the same');
    const a = e.generate('medium', rng(42)), b = e.generate('medium', rng(42));
    ok(JSON.stringify(a) === JSON.stringify(b), 'the same seed is the same case, so the daily case is the same for everyone');
  }

  function testMarks() {
    head('Twenty Suspects: a mark needs proof (#2037)');
    const e = E(), p = e.generate('medium', rng(11)), s = e.create(p);
    const f = e.forced(e.said(s), s.known, p.sol & s.known);
    const yes = places.find((q) => f >> q.i & 1), no = places.find((q) => !((f | s.known) >> q.i & 1)), first = places.find((q) => s.known >> q.i & 1);
    ok(!!yes && !!no && !!first, 'the first clue settles somebody and leaves somebody open');
    const truth = (i) => !!(p.sol >> i & 1), before = s.known;
    ok(e.mark(s, no.i, truth(no.i)) === 'open' && s.miss === 1 && s.known === before, 'a lucky guess is refused, counted and reveals nothing');
    ok(e.mark(s, no.i, !truth(no.i)) === 'open' && s.miss === 2, 'a wrong guess gets the very same answer');
    ok(e.mark(s, yes.i, !truth(yes.i)) === 'wrong' && s.miss === 3 && s.known === before, 'the opposite of what is proven is a mistake');
    ok(e.mark(s, yes.i, truth(yes.i)) === 'ok' && s.miss === 3 && (s.known >> yes.i & 1) === 1 && e.said(s).length === 2, 'a proven mark opens that person and the clue');
    ok(e.mark(s, first.i, true) === 'known' && s.miss === 3, 'somebody already open cannot be marked again');
    ok(e.valid(p) && e.valid(JSON.parse(JSON.stringify(p))), 'a saved case is taken back');
    const lied = JSON.parse(JSON.stringify(p)); lied.sol ^= 1 << yes.i;
    ok(!e.valid(lied) && !e.valid(null) && !e.valid({ sol: 1 }) && !e.valid(Object.assign({}, p, { clues: p.clues.slice(1) })), 'a damaged one is not');
  }

  function testPage() {
    head('Twenty Suspects: the page and its catalogue entry (#2037)');
    const page = fs.readFileSync(path.join(ROOT, 'www/games/suspects/index.html'), 'utf8');
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((x) => x.id === 'suspects');
    ok(!!g && g.cat === 'puzzle' && g.people === 1 && g.color === '#697290', 'listed as a one-player puzzle');
    ok(page.includes("'#697290'"), 'the page draws with the listed colour');
    // The first accent was a purple that passed this group and broke the colour checks of three
    // older games in CI, so the catalogue rule is measured here, against the games that ask it of all.
    const lin = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (x) => {
      const [r, gr, b] = lin(x), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, y = f(r * 0.2126 + gr * 0.7152 + b * 0.0722);
      return [116 * y - 16, 500 * (f((r * 0.4124 + gr * 0.3576 + b * 0.1805) / 0.95047) - y), 200 * (y - f((r * 0.0193 + gr * 0.1192 + b * 0.9505) / 1.08883))];
    };
    const strict = new Set(require('../accent-exclusions').ACCENT_GUARDS.concat('corners', 'fourfold', 'spinner', 'tiletunes', 'trails'));
    const others = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.filter((x) => x.id !== 'suspects');
    const close = others.filter((x) => Math.hypot(...lab(x.color).map((v, i) => v - lab(g.color)[i])) < (x.cat === 'puzzle' || strict.has(x.id) ? 15 : 8)).map((x) => x.id);
    ok(others.length > 100 && !close.length, 'the accent keeps its distance from ' + others.length + ' other games' + (close.length ? ' (too close: ' + close.join(', ') + ')' : ''));
    for (const id of ['sus-win', 'sus-clean', 'sus-ten']) ok(page.includes("unlock('" + id + "')"), 'the page can unlock ' + id);
    ok(/E\.valid\(/.test(page) && /ctx\.autosave\(/.test(page) && /ctx\.tutorialIfNew\(TUT\)/.test(page), 'save, resume check and tutorial are wired');
    ok(/C\.daily\('suspects', date\)\.rng/.test(page) && /C\.stats\.daily\('suspects'/.test(page), 'the daily case takes the core seed and records the day');
    ok(/E\.maker\(/.test(page) && !/E\.generate\(/.test(page), 'a case is made in slices, so a slow phone does not freeze');
    ok(/data-colors="eink"/.test(page), 'the E-ink set has its own look');
  }

  return { testClues, testBrute, testCases, testMarks, testPage };
};
