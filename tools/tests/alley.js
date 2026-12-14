// Alley (#1631): logic-grid puzzles. An independent brute-force solver proves every level has exactly one
// answer; the engine's own deduction must also finish every level, which is what "no guessing" means here.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;

  // Truth of a clue, written again from the rules text rather than taken from the engine, so a bug in
  // the engine's `holds` cannot prove its own puzzles
  function truth(c, pos) {
    const a = pos[c.a], b = c.b >= 0 ? pos[c.b] : -1;
    if (c.t === 'same') return a === b;
    if (c.t === 'diff') return a !== b;
    if (c.t === 'at') return a === c.h;
    if (c.t === 'notat') return a !== c.h;
    if (c.t === 'left') return b === a + 1;
    if (c.t === 'next') return Math.abs(a - b) === 1;
    if (c.t === 'before') return a < b;
    throw new Error('unknown clue ' + c.t);
  }
  // Counts the answers (stopping at 2): one permutation of houses per row, each clue checked as soon as
  // every row it names is placed
  function countAnswers(p) {
    const { n, k, clues } = p, perms = [];
    (function gen(a, used) {
      if (a.length === n) { perms.push(a.slice()); return; }
      for (let i = 0; i < n; i++) if (!(used & (1 << i))) { a.push(i); gen(a, used | (1 << i)); a.pop(); }
    })([], 0);
    const rowOf = (it) => Math.floor(it / n);
    const due = [];
    for (let g = 0; g < k; g++) due.push(clues.filter((c) => Math.max(rowOf(c.a), c.b >= 0 ? rowOf(c.b) : 0) === g));
    const pos = new Array(n * k).fill(-1);
    let count = 0;
    (function rec(g) {
      if (count > 1) return;
      if (g === k) { count++; return; }
      for (const pm of perms) {
        for (let i = 0; i < n; i++) pos[g * n + i] = pm[i];
        if (due[g].every((c) => truth(c, pos))) rec(g + 1);
      }
      for (let i = 0; i < n; i++) pos[g * n + i] = -1;
    })(0);
    return count;
  }

  function testAlley() {
    head('Alley');
    const t0 = Date.now();
    const E = loadEngine('alley', 'AlleyEngineFactory');
    ok(E.LEVELS === 50, 'fifty levels (' + E.LEVELS + ')');
    const sizes = new Set();
    let bad = [], notLogic = [], notTrue = [], growing = true, prevCells = 0;
    const levels = [];
    for (let l = 0; l < E.LEVELS; l++) {
      const p = E.makeLevel(l);
      levels.push(p);
      if (!p) { bad.push(l); continue; }
      sizes.add(p.n + 'x' + p.k);
      if (p.n * p.k < prevCells) growing = false;
      prevCells = p.n * p.k;
      if (countAnswers(p) !== 1) bad.push(l);
      if (!E.logicSolves(p.n, p.k, p.clues)) notLogic.push(l);
      if (!p.clues.every((c) => truth(c, p.pos))) notTrue.push(l);
    }
    ok(levels.length === 50 && levels.every(Boolean), 'every level is generated');
    ok(!bad.length, 'every level has exactly one answer, by brute force' + (bad.length ? ' (not: ' + bad.join(', ') + ')' : ''));
    ok(!notLogic.length, 'deduction alone solves every level, no guessing' + (notLogic.length ? ' (not: ' + notLogic.join(', ') + ')' : ''));
    ok(!notTrue.length, 'every clue is true of the answer' + (notTrue.length ? ' (not: ' + notTrue.join(', ') + ')' : ''));
    ok(sizes.has('3x3') && sizes.has('5x5') && sizes.size === 5, 'sizes run from 3 houses × 3 rows to 5 × 5 (' + [...sizes].join(' ') + ')');
    ok(growing, 'levels never get smaller as they go');
    ok(JSON.stringify(E.makeLevel(17)) === JSON.stringify(levels[17]), 'a level is the same puzzle every time');
    ok(JSON.stringify(levels[3]) !== JSON.stringify(levels[4]), 'two levels differ');
    // each clue left is needed: with any one taken away, deduction no longer finishes
    let spare = 0;
    for (const l of [0, 12, 27, 38, 49]) {
      const p = levels[l];
      for (let i = 0; i < p.clues.length; i++) if (E.logicSolves(p.n, p.k, p.clues.filter((_, j) => j !== i))) spare++;
    }
    ok(spare === 0, 'no level carries a clue it does not need (' + spare + ' spare)');
    const types = new Set();
    levels.forEach((p) => p.clues.forEach((c) => types.add(c.t)));
    ok(E.TYPES.every((t) => types.has(t)), 'every kind of clue appears somewhere (' + [...types].sort().join(' ') + ')');

    // daily puzzles: a few dates' seeds, the daily size, unique
    let dailyBad = 0;
    for (const seed of [1, 20261214, 4294967295, 777]) {
      const p = E.make(E.rng(seed), E.DAILY[0], E.DAILY[1]);
      if (!p || p.n !== 5 || p.k !== 4 || countAnswers(p) !== 1 || !E.logicSolves(p.n, p.k, p.clues)) dailyBad++;
    }
    ok(dailyBad === 0, 'daily puzzles are 5 × 4 with exactly one answer (' + dailyBad + ' bad)');

    // play: the hints alone always lead to the answer, and a win is only the answer
    const S = E.newGame(levels[30], 30, null);
    let steps = 0;
    while (!E.solved(S) && steps++ < 500) E.useHint(S, E.hint(S));
    ok(E.solved(S) && S.hints > 0 && E.stars(S) === 1, 'following the hints solves a level (' + steps + ' hints)');
    const W = E.newGame(levels[0], 0, null), n0 = levels[0].n;
    for (let g = 0; g < levels[0].k; g++) for (let h = 0; h < n0; h++) E.place(W, g, h, E.answer(W, g, h));
    ok(E.solved(W) && E.stars(W) === 3, 'placing the answer wins with three stars');
    const X = E.newGame(levels[0], 0, null);
    for (let g = 0; g < levels[0].k; g++) for (let h = 0; h < n0; h++) E.place(X, g, h, h);
    ok(E.full(X) && (E.solved(X) || E.wrongFull(X)), 'a filled board is either the answer or reported wrong');
    // a wrongly crossed answer is the first thing a hint repairs
    const F = E.newGame(levels[5], 5, null), a00 = E.answer(F, 0, 0);
    E.toggle(F, 0, 0, a00);
    const fh = E.hint(F);
    ok(fh && fh.kind === 'fix' && fh.g === 0 && fh.h === 0 && fh.v === a00, 'a hint first restores an answer crossed out by mistake');
    const L = E.newGame(levels[0], 0, null);
    E.place(L, 0, 0, 1);
    ok(!E.toggle(L, 0, 0, 1) && L.cand[0] === 2, 'the last symbol in a cell cannot be crossed out');
    ok(E.undo(L) && L.cand[0] === (1 << n0) - 1, 'undo brings the row back');

    // saves: a real one is kept, forged ones are refused
    const M = E.newGame(levels[22], 22, null);
    E.toggle(M, 1, 2, 0); E.toggleUsed(M, 0);
    ok(E.valid(JSON.parse(JSON.stringify(M))), 'a save in progress is accepted');
    const f1 = JSON.parse(JSON.stringify(M)); f1.p.pos[0] = (f1.p.pos[0] + 1) % f1.p.n;
    ok(!E.valid(f1), 'a save whose answer breaks a row or a clue is refused');
    const f2 = JSON.parse(JSON.stringify(M)); f2.p.clues = f2.p.clues.slice(0, 1);
    ok(!E.valid(f2), 'a save whose clues no longer settle the answer is refused');
    const f3 = JSON.parse(JSON.stringify(M)); f3.cand[0] = 0;
    ok(!E.valid(f3), 'a save with an empty cell is refused');
    ok(!E.valid(null) && !E.valid({}), 'a missing save is refused');

    // the page: every clue template in every language, with its placeholders
    const html = fs.readFileSync(path.join(ROOT, 'www/games/alley/index.html'), 'utf8');
    const KEYS = { alSame: ['{a}', '{b}'], alDiff: ['{a}', '{b}'], alAt: ['{a}', '{n}'], alNotat: ['{a}', '{n}'], alLeft: ['{a}', '{b}'], alNext: ['{a}', '{b}'], alBefore: ['{a}', '{b}'] };
    const blocks = {};
    for (const m of html.matchAll(/\n      ([a-z]{2}): \{\n([\s\S]*?)\n      \}/g)) blocks[m[1]] = m[2];
    ok(LOCALE_CODES.length > 0 && LOCALE_CODES.every((l) => blocks[l]), 'the page has strings for every language (' + Object.keys(blocks).length + ')');
    const missing = [];
    for (const l of LOCALE_CODES) {
      const b = blocks[l] || '';
      for (const [k, need] of Object.entries(KEYS)) {
        const m = b.match(new RegExp('\\n\\s*' + k + ": '([^']*)'"));
        if (!m || !need.every((x) => m[1].split(x).length === 2) || /\{[a-z]\}/.test(need.reduce((s, x) => s.split(x).join(''), m[1]))) missing.push(l + ':' + k);
      }
      const sy = b.match(/\n\s*alSyms: '([^']*)'/);
      if (!sy || sy[1].split('|').length !== 25 || sy[1].split('|').some((x) => !x.trim())) missing.push(l + ':alSyms');
    }
    ok(!missing.length, 'every language has all seven clue sentences with their own placeholders, and 25 symbol names' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''));
    // The hint toast names a symbol in words. A bare name broke grammar where nouns take an article or a
    // gender ("Tipp: Kreis ist nicht …", "звезда … вычеркнут", "نجمة ليس"), so outside Persian, English and
    // Chinese the name is quoted after the language's own word for "symbol", whose gender never changes.
    const bare = [];
    for (const l of LOCALE_CODES.filter((x) => !['fa', 'en', 'zh'].includes(x))) {
      for (const k of ['alHintCross', 'alHintFix']) {
        const m = (blocks[l] || '').match(new RegExp('\\n\\s*' + k + ": '([^']*)'"));
        if (!m || !/[«„“"]\s?\{s\}\s?[»“”"]/.test(m[1])) bare.push(l + ':' + k);
      }
    }
    ok(!bare.length, 'hint sentences quote the symbol name after a word for "symbol"' + (bare.length ? ' (bare: ' + bare.join(', ') + ')' : ''));
    ok(/C\.game\(\{\s*id: 'alley'/.test(html), 'the page starts the game with its own id');
    // In Persian «خانه» is the house of the puzzle (a column). Using it for a cell too made
    // «همه‌ی خانه‌ها پر است» read as "every house is full" and «در هر خانه یک نماد» as "one symbol per
    // house", which is false: a house holds one symbol of every row. A cell is «کادر».
    const faStr = (k) => ((blocks.fa || '').match(new RegExp('\\n\\s*' + k + ": '([^']*)'")) || [])[1];
    const cellKeys = ['alWrong', 'alLast', 'alRules', 'tutText3'];
    ok(cellKeys.every((k) => faStr(k)), 'the Persian cell sentences are on the page');
    const houseCell = cellKeys.filter((k) => /همه‌ی خانه‌ها پر|هر خانه یک نماد|یک خانه را (انتخاب|لمس)/.test(faStr(k) || '') || !/کادر/.test(faStr(k) || ''));
    ok(!houseCell.length, 'Persian calls a cell «کادر», never «خانه» (the house)' + (houseCell.length ? ' (' + houseCell.join(', ') + ')' : ''));

    // The tutorial picture must run the way the board does: in Persian and Arabic house 1 is on the right.
    // It was drawn left to right only, so its numbering contradicted the board beside it.
    const artSrc = (html.match(/\n  var LINE = [\s\S]*?\n  \];\n/) || [''])[0] + (html.match(/\n  \/\/ Tutorial pictures[\s\S]*?\n  var TUT = \[/) || [''])[0].replace(/var TUT = \[$/, '');
    const numX = (rtl) => {
      const sb = { C: { num: String, isRtl: () => rtl }, document: { documentElement: { dir: rtl ? 'rtl' : 'ltr' } }, out: null };
      vm.createContext(sb);
      vm.runInContext(artSrc + '\nout = tArt(1);', sb);
      const xs = {};
      for (const m of sb.out.matchAll(/<text x="([\d.]+)"[^>]*>(\d)<\/text>/g)) xs[m[2]] = +m[1];
      return xs;
    };
    let ltr = {}, rtl = {};
    try { ltr = numX(false); rtl = numX(true); } catch (e) { ltr = { err: e.message }; }
    ok(ltr['1'] < ltr['3'], 'the tutorial numbers houses left to right in LTR (' + JSON.stringify(ltr) + ')');
    ok(rtl['1'] > rtl['3'], 'the tutorial numbers houses right to left in RTL, like the board (' + JSON.stringify(rtl) + ')');

    // awards: defined in the core, texts in awards.js, and every one is unlocked by the page
    const core = T.awardCore();
    const ids = ['al-win', 'al-big', 'al-pure', 'al-all', 'al-daily'];
    ok(ids.every((id) => new RegExp("\\{ id: '" + id + "', icon: '[a-z]+', fa: '").test(core)), 'the five Alley awards are in the core with their texts');
    ok(ids.every((id) => html.includes("C.achievements.unlock('" + id + "')")), 'the page unlocks every Alley award');
    ok(/\bal: 'alley'/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'the al- prefix belongs to Alley');

    // the accent, by the catalogue rule: CIE76 15 within the category, 8 against the rest; white text 4.5:1
    const g0 = T.games().find((x) => x.id === 'alley');
    ok(!!g0, 'alley is in the catalogue');
    const lin = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const lum = (hex) => { const c = lin(hex); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const lab = (hex) => { const c = lin(hex), x = (0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047, y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], z = (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883, f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]; };
    ok(!!g0 && 1.05 / (lum(g0.color) + 0.05) >= 4.5, 'white text on the accent keeps 4.5:1');
    const others = T.games().filter((x) => x.id !== 'alley');
    const de = (x) => Math.hypot(...lab(x.color).map((v, i) => v - lab(g0.color)[i]));
    ok(!!g0 && others.length > 10 && others.every((x) => de(x) >= (x.cat === g0.cat ? 15 : 8)), 'the accent is at least 15 (same category) or 8 (others) CIE76 away from every other game');
    ok(!!g0 && html.includes("ACCENT = '" + g0.color + "'"), 'the page accent matches the catalogue');

    const ms = Date.now() - t0;
    ok(ms < 20000, 'the Alley group stays quick (' + ms + ' ms)');
  }
  return { testAlley };
};
