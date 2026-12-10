'use strict';
// #1532: the player keeps only some of + − × ÷ for new Mathdoku puzzles. Every cage of such a
// puzzle uses one of the kept operations, the solution still fits and is unique, the default
// (all four) makes exactly the puzzles it made before, and a choice that cannot make a board
// of the size does not leave the player waiting.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const check = (msg, fn) => {
    let good = false, why = '';
    try { good = fn(); } catch (e) { why = ' (' + e.message + ')'; }
    ok(good === true, msg + why);
  };
  const subsets = [];
  for (let m = 1; m < 16; m++) subsets.push(['+', '-', '*', '/'].filter((o, i) => (m >> i) & 1));
  function make(E, n, diff, ops, seed) {
    const rnd = T.rng(seed);
    for (let i = 0; i < 120; i++) { const p = E.tryPuzzle(n, diff, rnd, i, ops); if (p) return p; }
    return null;
  }

  function testMathdokuOperations() {
    head('Mathdoku: choosing the operations (#1532)');
    const E = loadEngine('mathdoku', 'MathdokuEngineFactory');
    check('the engine lists the four operations', () => E.ALL_OPS.join('') === '+-*/');

    let made = 0, wrongOp = 0, notSolved = 0, notUnique = 0, missing = [];
    for (const ops of subsets) {
      for (const n of [4, 6]) {
        for (const diff of ['easy', 'hard']) {
          // division alone has too few pairs for a board of five or more cells a side
          if (ops.join('') === '/' && n > 4) continue;
          const p = make(E, n, diff, ops, n * 31 + ops.length);
          if (!p) { missing.push(ops.join('') + ' ' + n + ' ' + diff); continue; }
          made++;
          if (p.cages.some((c) => c.op && ops.indexOf(c.op) < 0)) wrongOp++;
          if (!E.isSolved(n, p.solution, p.cages)) notSolved++;
          if (E.solve(n, p.cages, 2, 120000).count !== 1) notUnique++;
        }
      }
    }
    check('puzzles were made for the subsets (' + made + ' made, missing: ' + (missing.join('; ') || 'none') + ')', () => made > 50 && missing.length === 0);
    check('no cage uses an operation the player left out', () => made > 0 && wrongOp === 0);
    check('every such puzzle is solved by its solution', () => made > 0 && notSolved === 0);
    check('every such puzzle has exactly one solution', () => made > 0 && notUnique === 0);
    check('a product-only board is made on Easy, which has no product clues of its own', () => {
      const p = make(E, 6, 'easy', ['*'], 5);
      return !!p && p.cages.some((c) => c.op === '*');
    });
    check('"+" and "×" both appear when both are kept', () => {
      const seen = {};
      for (let s = 1; s <= 6; s++) { const p = make(E, 6, 'hard', ['+', '*'], s); if (p) p.cages.forEach((c) => { seen[c.op] = 1; }); }
      return !!seen['+'] && !!seen['*'] && !seen['-'] && !seen['/'];
    });

    check('all four chosen makes the very same puzzles as no choice at all', () => {
      let same = 0;
      for (const diff of ['easy', 'medium', 'hard', 'expert']) {
        for (const n of [4, 6, 8]) {
          const a = JSON.stringify(E.tryPuzzle(n, diff, T.rng(n * 7 + diff.length), 9));
          const b = JSON.stringify(E.tryPuzzle(n, diff, T.rng(n * 7 + diff.length), 9, ['+', '-', '*', '/']));
          const c = JSON.stringify(E.tryPuzzle(n, diff, T.rng(n * 7 + diff.length), 9, undefined));
          if (a === b && a === c) same++;
        }
      }
      return same === 12;
    });
    check('a choice cannot change the difficulty tables themselves', () => {
      const before = JSON.stringify(E.SPECS);
      E.specFor('easy', ['*']); E.specFor('hard', ['/']); E.specFor('medium', ['-']);
      return JSON.stringify(E.SPECS) === before;
    });
    check('division alone on a large board makes nothing, which is why the page falls back', () => {
      const rnd = T.rng(2);
      for (let i = 0; i < 60; i++) if (E.tryPuzzle(7, 'medium', rnd, i, ['/'])) return false;
      return true;
    });
  }

  function testMathdokuOperationsText() {
    head('Mathdoku: the operations setting is in every language (#1532)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/mathdoku/index.html'), 'utf8');
    const block = (code) => {
      const at = html.indexOf('\n      ' + code + ': {');
      if (at < 0) return '';
      const next = html.indexOf('\n      },', at);
      return html.slice(at, next < 0 ? at + 6000 : next);
    };
    check('there are locales to check', () => LOCALE_CODES.length >= 13);
    for (const code of LOCALE_CODES) {
      const b = block(code);
      check(code + ' has operations, opsHint and opsFallback', () => /operations: '[^']+'/.test(b) && /opsHint: '[^']+'/.test(b) && /opsFallback: '[^']+'/.test(b));
    }
    check('the page keeps the daily puzzle on all four operations', () => /var ops = daily \|\| prefs\.ops\.length === E\.ALL_OPS\.length \? null : prefs\.ops;/.test(html));
    check('the last kept operation cannot be switched off', () => /prefs\.ops\.length === 1\) \{ C\.feedback\('bad'\); return; \}/.test(html));
  }

  return { testMathdokuOperations, testMathdokuOperationsText };
};
