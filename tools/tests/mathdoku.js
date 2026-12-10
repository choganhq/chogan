'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;

  // The page's own script, run on a small fake DOM and a fake core. The failures fixed
  // here (bloated saves, a frozen board, a second "daily" puzzle) live in the page, not
  // in the engine, so a check of the engine alone could not see them.
  function boot(opt) {
    opt = opt || {};
    const timers = [], pauses = [], resumes = [], modals = [], awards = [], buttons = [], made = [];
    const mem = Object.assign({}, opt.store);
    const node = (tag) => {
      const n = {
        tag, attrs: {}, children: [], on: {}, className: '', disabled: false, textContent: '',
        style: { setProperty() {} },
        setAttribute(k, v) { n.attrs[k] = String(v); if (k === 'class') n.className = String(v); },
        removeAttribute(k) { delete n.attrs[k]; },
        getAttribute(k) { return k in n.attrs ? n.attrs[k] : null; },
        appendChild(c) { n.children.push(c); return c; },
        addEventListener(k, f) { n.on[k] = f; },
        click() { if (!n.disabled && n.on.click) n.on.click({}); },
        classList: { add() {}, remove() {}, toggle() {} }
      };
      Object.defineProperty(n, 'innerHTML', { set() { n.children = []; }, get() { return ''; } });
      return n;
    };
    const el = (tag, attrs, kids) => {
      const n = node(tag);
      for (const k of Object.keys(attrs || {})) {
        if (k === 'text') n.textContent = attrs[k];
        else if (k !== 'style') n.setAttribute(k, attrs[k]);
      }
      (kids || []).forEach((c) => { if (c) n.appendChild(c); });
      return n;
    };
    let saveFn = null, saved = opt.save === undefined ? null : JSON.stringify(opt.save), seed = 7;
    const main = node('main');
    const noop = () => {};
    const ctx = {
      store: { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => { mem[k] = v; } },
      main, stat: noop, setStat: noop, mount: noop, tutorialIfNew: noop, showTutorial: noop,
      button: (o) => { buttons.push(o); return node('button'); },
      autosave: (f) => { saveFn = f; },
      save: () => { const s = saveFn(); saved = s && s.inProgress !== false ? JSON.stringify(s) : null; },
      loadSave: () => (saved ? JSON.parse(saved) : null),
      clearSave: () => { saved = null; },
      finish: noop
    };
    const C = {
      el, boot: noop, game: () => ctx, t: (k) => k, num: String, time: String, icon: () => node('svg'),
      feedback: noop, audio: { sfx: noop },
      ui: {
        toast: noop, shake: noop, reduceMotion: () => true, switch: () => node('input'),
        segmented: () => node('div'), confirm: (o) => o.onOk(), modal: (o) => { modals.push(o); return { close: noop }; }
      },
      coins: { can: () => true, spend: noop },
      achievements: { unlock: (id) => awards.push(id) },
      stats: { best: () => false, daily: () => true, dailyDone: () => !!opt.dailyDone, dailyOf: () => ({ mathdoku: { label: '1:00' } }) },
      daily: () => ({ seed: 12345, rng: T.rng(12345) }),
      onPause: (f) => pauses.push(f), onResume: (f) => resumes.push(f),
      keyIs: () => false, undoKey: () => false, clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
      back: noop, shareHead: () => '', rrect: noop
    };
    const sb = {
      window: { Chogan: C, addEventListener: noop }, self: {},
      document: { querySelector: () => null, createTextNode: (t) => ({ textContent: t, children: [] }), documentElement: { dir: 'ltr' } },
      location: { search: opt.search || '' }, URLSearchParams,
      setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout: noop,
      setInterval: () => ++seed, clearInterval: noop, Date, console
    };
    vm.createContext(sb);
    const html = fs.readFileSync(path.join(ROOT, 'www/games/mathdoku/index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    vm.runInContext(scripts[0], sb);
    const factory = sb.MathdokuEngineFactory;
    let engine = null;
    sb.MathdokuEngineFactory = () => {
      engine = factory();
      for (const name of ['makePuzzle', 'tryPuzzle']) {
        const real = engine[name];
        if (real) engine[name] = (...a) => { const p = real(...a); if (p) made.push(p); return p; };
      }
      if (opt.engine) opt.engine(engine);
      return engine;
    };
    vm.runInContext(scripts[1], sb);
    const all = (cls, from) => {
      const out = [];
      (function walk(n) {
        if ((' ' + (n.className || '') + ' ').indexOf(' ' + cls + ' ') >= 0) out.push(n);
        (n.children || []).forEach(walk);
      })(from || main);
      return out;
    };
    const g = {
      engine, made, modals, awards, timers, all,
      flush(max) { let i = 0; while (timers.length && i++ < (max || 4000)) timers.shift()(); return i; },
      state() { const s = saveFn(); return s && s.s ? s.s : null; },
      raw() { return saved; },
      save() { ctx.save(); },
      cell(i) { all('md-cell')[i].click(); },
      num(v) { all('md-num')[v - 1].click(); },
      notes() { all('md-tool')[0].click(); },
      erase() { all('md-tool')[1].click(); },
      undo() { all('md-tool')[2].click(); },
      size(n) { all('md-size-btn')[n - 4].click(); },
      newPuzzle() { buttons.find((b) => b.icon === 'refresh').onClick(); }
    };
    return g;
  }
  const PREFS = { prefs: { showErrors: true, difficulty: 'easy', size: 4 } };
  const singlesOnly = (p) => p.cages.every((c) => c.cells.length === 1);
  // a check that cannot even run on a broken page is a failure with a name, not a crash
  const check = (msg, fn) => {
    let good = false, why = '';
    try { good = fn(); } catch (e) { why = ' (' + e.message + ')'; }
    ok(good === true, msg + why);
  };

  function testMathdokuOperators() {
    head('Mathdoku: choosing the operator of a cage');
    const E = loadEngine('mathdoku', 'MathdokuEngineFactory');
    const math = {
      '+': (v) => v.reduce((a, b) => a + b, 0),
      '*': (v) => v.reduce((a, b) => a * b, 1),
      '-': (v) => Math.abs(v[0] - v[1]),
      '/': (v) => Math.max(...v) / Math.min(...v)
    };
    const shares = (vals, spec) => {
      const seen = {};
      for (let k = 0; k < 1200; k++) {
        const a = E.assignArithmetic(vals, () => (k + 0.5) / 1200, spec);
        seen[a.op] = (seen[a.op] || 0) + 1;
        if (a.op && a.target !== math[a.op](vals)) return null;
      }
      return seen;
    };
    check('a one-cell cage has no operator and its target is the value', () => {
      const a = E.assignArithmetic([7], () => 0.5, E.SPECS.hard);
      return a.op === '' && a.target === 7;
    });
    check('every difficulty keeps its weights by operator, and Easy never multiplies', () =>
      E.DIFFS.every((d) => Object.keys(E.SPECS[d].ops).every((op) => math[op] && E.SPECS[d].ops[op] > 0) && E.SPECS[d].ops['+'] > 0) &&
      !E.SPECS.easy.ops['*']);
    const spec = { maxProduct: 20, ops: { '+': 1, '-': 2, '*': 3, '/': 4 } };
    check('two cells that divide: all four operators in proportion to their weights', () => {
      const s = shares([2, 6], spec);
      return s['+'] === 120 && s['-'] === 240 && s['*'] === 360 && s['/'] === 480;
    });
    check('two cells that do not divide, product over the limit: their weight is shared by what is left', () => {
      const s = shares([5, 6], spec);
      return Object.keys(s).sort().join() === '+,-' && s['+'] === 400 && s['-'] === 800;
    });
    check('three cells only add or multiply', () => {
      const s = shares([1, 2, 3], spec), t = shares([4, 5, 6], spec);
      return s['+'] === 300 && s['*'] === 900 && t['+'] === 1200 && Object.keys(t).length === 1;
    });
    check('an operator left out of the weights is never chosen', () => !('*' in shares([2, 4], { maxProduct: 99, ops: { '+': 1, '-': 1 } })));
  }

  function testMathdokuUndo() {
    head('Mathdoku: undo');
    check('a long game does not fill storage with undo history', () => {
      const g = boot({ store: PREFS });
      g.flush();
      g.notes();
      g.cell(0);
      for (let i = 0; i < 600; i++) g.num(1 + (i % 4));
      return g.raw().length < 8000;
    });
    check('undo walks back values, notes and the notes a placement removed', () => {
      const g = boot({ store: PREFS });
      g.flush();
      const sol = g.state().solution.slice();
      const view = () => JSON.stringify([g.state().grid, g.state().notes.map((a) => a.slice().sort()), g.state().struck, g.state().hinted]);
      const start = view();
      g.notes(); g.cell(1); g.num(sol[0]); g.num(sol[1]); g.notes();
      const noted = view();
      g.cell(0); g.num(sol[0]);
      const placed = view();
      g.undo();
      const back = view() === noted && placed !== noted;
      g.undo(); g.undo();
      return back && view() === start;
    });
    check('undo still works after the game is closed and opened again', () => {
      const g = boot({ store: PREFS });
      g.flush();
      g.cell(0); g.num(g.state().solution[0]);
      g.save();
      const h = boot({ store: PREFS, save: JSON.parse(g.raw()) });
      h.flush();
      const had = h.state().grid[0] > 0;
      h.undo();
      return had && h.state().grid[0] === 0;
    });
    check('undo does not forgive a counted mistake, so a clean solve cannot be faked', () => {
      const g = boot({ store: PREFS });
      g.flush();
      const sol = g.state().solution.slice();
      g.cell(0); g.num((sol[0] % 4) + 1);
      g.undo();
      const kept = g.state().mistakes === 1;
      sol.forEach((v, i) => { g.cell(i); g.num(v); });
      return kept && g.awards.indexOf('md-win') >= 0 && g.awards.indexOf('md-clean') < 0;
    });
  }

  function testMathdokuGeneration() {
    head('Mathdoku: building a puzzle without freezing');
    check('opening the game shows a busy board and builds the puzzle after the page has had a turn', () => {
      const g = boot({ store: PREFS });
      const before = g.made.length === 0 && g.all('md-busy').length === 1 && g.timers.length > 0 && !g.state();
      g.flush();
      return before && g.made.length === 1 && g.all('md-busy').length === 0 && g.all('md-cell').length === 16;
    });
    check('two taps while a puzzle is being built start only one', () => {
      const g = boot({ store: PREFS });
      g.flush();
      g.made.length = 0;
      g.size(5);
      g.size(6);
      g.newPuzzle();
      g.flush();
      return g.made.length === 1 && g.state().n === 5 && g.timers.length === 0;
    });
    check('when every attempt fails the engine says so instead of handing out a grid of givens', () => {
      const E = loadEngine('mathdoku', 'MathdokuEngineFactory');
      E.SPECS.medium.maxPerms = -1;
      return E.makePuzzle(4, 'medium', T.rng(3)) === null;
    });
    check('the page keeps trying, and the player never gets the grid of givens', () => {
      let real = 0;
      const g = boot({ store: PREFS, engine: (E) => { real = E.SPECS.easy.maxPerms; E.SPECS.easy.maxPerms = -1; } });
      g.flush(300);
      const held = !g.state() || !singlesOnly(g.state());
      g.engine.SPECS.easy.maxPerms = real;
      g.flush();
      return held && !!g.state() && !singlesOnly(g.state());
    });
  }

  function testMathdokuDaily() {
    head('Mathdoku: after the daily is done');
    const day = '2026-12-08';
    check('"New game" after a finished daily is an ordinary game, not another puzzle under the same date', () => {
      const first = boot({ store: PREFS, search: '?daily=' + day });
      first.flush();
      const daily = JSON.stringify(first.state().cages);
      const g = boot({ store: PREFS, search: '?daily=' + day, dailyDone: true });
      g.flush();
      g.modals[0].actions.find((a) => a.label === 'newGame').onClick();
      g.flush();
      const s = g.state();
      return !!s && (!s.daily || JSON.stringify(s.cages) === daily);
    });
  }

  function testMathdokuOpsPage() {
    head('Mathdoku: the page uses the kept operations (#1532)');
    const withOps = (ops) => ({ prefs: { showErrors: true, difficulty: 'medium', size: 6, ops } });
    const opsOf = (g) => [...new Set(g.state().cages.map((c) => c.op).filter(Boolean))].sort().join('');
    check('a new puzzle uses only the kept operations', () => {
      const g = boot({ store: withOps(['+', '*']) });
      g.flush();
      const used = opsOf(g);
      return used.length > 0 && /^[*+]+$/.test(used);
    });
    check('unreadable or empty choices mean all four, never a board with no operation', () => {
      return [[], 'x', null, ['?'], { 0: '+' }].every((bad) => {
        const g = boot({ store: withOps(bad) });
        g.flush();
        return !!g.state() && g.state().cages.some((c) => c.op);
      });
    });
    check('a choice that cannot make the board still ends with a puzzle (all four are used)', () => {
      const g = boot({ store: { prefs: { showErrors: true, difficulty: 'medium', size: 6, ops: ['/'] } } });
      g.flush(60000);
      return !!g.state() && g.state().cages.some((c) => c.op && c.op !== '/');
    });
    check('the daily puzzle ignores the choice', () => {
      const day = '2026-12-08';
      const plain = boot({ store: PREFS, search: '?daily=' + day });
      plain.flush();
      const kept = boot({ store: { prefs: Object.assign({}, PREFS.prefs, { ops: ['+'] }) }, search: '?daily=' + day });
      kept.flush();
      return !!kept.state() && JSON.stringify(plain.state().cages) === JSON.stringify(kept.state().cages);
    });
  }

  function testMathdokuSaves() {
    head('Mathdoku: a broken save');
    const E = loadEngine('mathdoku', 'MathdokuEngineFactory');
    const p = E.makePuzzle(4, 'medium', T.rng(11));
    const good = () => JSON.parse(JSON.stringify({ n: 4, difficulty: 'medium', daily: null, grid: new Array(16).fill(0), solution: p.solution, cages: p.cages, elapsed: 0, mistakes: 0, hints: 0 }));
    check('a sound save is accepted', () => E.validSave(good()));
    const multi = p.cages.findIndex((c) => c.cells.length > 1);
    const breaks = {
      'a fractional cell index': (s) => { s.cages[0].cells[0] += 0.5; },
      'a cell index as text': (s) => { s.cages[0].cells[0] = String(s.cages[0].cells[0]); },
      'a grid value out of range': (s) => { s.grid[0] = 9; },
      'a grid value that is not a number': (s) => { s.grid[0] = 'x'; },
      'a solution value out of range': (s) => { s.solution[0] = 0; },
      'a solution that repeats a digit in a row': (s) => { s.solution = new Array(16).fill(1); s.cages = s.solution.map((v, i) => ({ cells: [i], op: '', target: 1 })); },
      'an unknown operator': (s) => { s.cages[multi].op = '^'; },
      'an infinite target': (s) => { s.cages[multi].target = Infinity; },
      'a target the solution does not make': (s) => { s.cages[multi].target += 1; },
      'an unknown difficulty': (s) => { s.difficulty = 'silly'; },
      'a missing cage': (s) => { s.cages[0] = null; }
    };
    for (const name of Object.keys(breaks)) {
      check('a save with ' + name + ' is refused', () => { const s = good(); breaks[name](s); return E.validSave(s) === false; });
    }
    check('the page starts fresh on a broken save, and survives junk in the notes and history', () => {
      const bad = good();
      bad.cages[multi].op = '^';
      bad.grid[0] = 3;
      const g = boot({ store: PREFS, save: { s: bad } });
      g.flush();
      const fresh = g.state().grid.every((v) => v === 0) && g.state().cages.every((c) => c.op !== '^');
      const junk = good();
      junk.notes = new Array(16).fill(5);
      junk.struck = new Array(16).fill(null);
      junk.hinted = 'no';
      junk.undo = [null, { grid: 1 }, [[99, 1, 0, 0, 0]], 'x'];
      junk.mistakes = 'many';
      const h = boot({ store: PREFS, save: { s: junk, prefs: 'broken' } });
      h.flush();
      h.cell(0); h.notes(); h.num(1); h.undo(); h.undo(); h.undo();
      return fresh && h.state().mistakes === 0 && h.state().grid.every((v) => v === 0);
    });
  }

  function testMathdoku() {
    const games = T.games();
    head('Mathdoku');
    const t0 = process.hrtime.bigint();
    const ms = () => Number((process.hrtime.bigint() - t0) / 1000000n);
    const file = path.join(ROOT, 'www/games/mathdoku/index.html');
    ok(fs.existsSync(file), 'the Mathdoku page exists');
    const E = loadEngine('mathdoku', 'MathdokuEngineFactory');
    const html = fs.readFileSync(file, 'utf8');

    ok(E.MIN_N === 4 && E.MAX_N === 9, 'board sizes span 4x4 to 9x9');
    ok(E.DIFFS.join(',') === 'easy,medium,hard,expert', 'four difficulties: easy, medium, hard, expert');

    function mulberry32(a) {
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    // Arithmetic evaluation
    ok(E.evalCage([5], '', 5) && !E.evalCage([4], '', 5), 'single-cell cage evaluation');
    ok(E.evalCage([2, 3, 4], '+', 9) && !E.evalCage([2, 3, 4], '+', 10), 'addition cage evaluation');
    ok(E.evalCage([2, 3, 4], '*', 24) && !E.evalCage([2, 3, 4], '*', 20), 'multiplication cage evaluation');
    ok(E.evalCage([2, 6], '-', 4) && E.evalCage([6, 2], '-', 4) && !E.evalCage([2, 6], '-', 3), 'subtraction cage evaluation (order-independent)');
    ok(E.evalCage([2, 6], '/', 3) && E.evalCage([6, 2], '/', 3) && !E.evalCage([2, 5], '/', 2), 'division cage evaluation (exact integer quotient)');

    // Latin square validity across sizes 4..9
    let latinOk = true;
    for (let n = 4; n <= 9; n++) {
      const g = E.generateLatin(n, mulberry32(n * 97 + 13));
      if (g.length !== n * n || Object.keys(E.conflicts(n, g)).length !== 0) { latinOk = false; break; }
      for (let i = 0; i < g.length; i++) if (g[i] < 1 || g[i] > n) latinOk = false;
    }
    ok(latinOk, 'Latin square generator produces valid grids for every size 4..9');

    // Solver detects multiple solutions on an under-constrained 4x4 board
    const looseCages = [
      { id: 0, cells: [0, 1], op: '+', target: 3 },
      { id: 1, cells: [2, 3], op: '+', target: 7 },
      { id: 2, cells: [4, 5], op: '+', target: 7 },
      { id: 3, cells: [6, 7], op: '+', target: 3 },
      { id: 4, cells: [8, 9], op: '+', target: 3 },
      { id: 5, cells: [10, 11], op: '+', target: 7 },
      { id: 6, cells: [12, 13], op: '+', target: 7 },
      { id: 7, cells: [14, 15], op: '+', target: 3 }
    ];
    const looseRes = E.solve(4, looseCages, 2, 100000);
    ok(looseRes.count === 2, 'solver detects multiple solutions on an ambiguous board');

    // Generate and verify uniqueness across all sizes (4..9) and all 4 difficulties
    const badGen = [];
    for (let n = 4; n <= 9; n++) {
      for (const diff of E.DIFFS) {
        const p = E.makePuzzle(n, diff, mulberry32(n * 1009 + diff.length * 53 + 7));
        const res = E.solve(n, p.cages, 2, 200000);
        const solved = E.isSolved(n, p.solution, p.cages);
        if (res.count !== 1 || res.gaveUp || !solved) badGen.push(n + 'x' + n + '/' + diff);
        if (res.count === 1 && res.solutions[0].join(',') !== p.solution.join(',')) badGen.push(n + 'x' + n + '/' + diff + ':mismatch');
      }
    }
    ok(!badGen.length, 'all 24 size x difficulty combinations generate a valid puzzle with a unique solution' + (badGen.length ? ' (fails: ' + badGen.join(', ') + ')' : ''));

    // Deterministic seeding (for daily challenges)
    const d1 = E.makePuzzle(6, 'hard', mulberry32(20261208));
    const d2 = E.makePuzzle(6, 'hard', mulberry32(20261208));
    const d3 = E.makePuzzle(6, 'hard', mulberry32(20261209));
    ok(JSON.stringify(d1) === JSON.stringify(d2) && JSON.stringify(d1) !== JSON.stringify(d3), 'same seed builds the same puzzle, different seed builds another');

    // Difficulty progression: expert uses larger cages / multiplication than easy
    const pEasy = E.makePuzzle(7, 'easy', mulberry32(444));
    const pExp = E.makePuzzle(7, 'expert', mulberry32(444));
    const maxCage = (p) => Math.max(...p.cages.map((c) => c.cells.length));
    ok(maxCage(pEasy) <= 2 && maxCage(pExp) >= 3, 'expert builds larger cages than easy (' + maxCage(pEasy) + ' vs ' + maxCage(pExp) + ')');
    ok(pEasy.cages.every((c) => c.op !== '*'), 'easy avoids multiplication cages');

    // Conflict, cageConflict, wrongCells, candidates, and win detection
    const p6 = E.makePuzzle(6, 'medium', mulberry32(1234));
    const g6 = p6.solution.slice();
    ok(E.isSolved(6, g6, p6.cages), 'solution grid passes isSolved');
    const savedVal = g6[0];
    g6[0] = (savedVal % 6) + 1;
    ok(!E.isSolved(6, g6, p6.cages), 'altered grid fails isSolved');
    ok(E.wrongCells(6, g6, p6.solution)[0] === 1, 'wrongCells flags the wrong cell');
    ok(Object.keys(E.conflicts(6, g6)).length >= 2, 'conflicts flags duplicate row/column values');
    g6[0] = 0;
    const candMask = E.candidates(6, g6, p6.cages, 0);
    ok((candMask & (1 << savedVal)) !== 0, 'candidates includes the true solution digit for an empty cell');

    // Save validation
    const goodSave = { n: 6, difficulty: 'medium', grid: new Array(36).fill(0), solution: p6.solution, cages: p6.cages };
    ok(E.validSave(goodSave), 'valid save passes validSave');
    ok(!E.validSave(null) && !E.validSave({ n: 3, grid: [], solution: [], cages: [] }) && !E.validSave({ n: 6, grid: [1], solution: p6.solution, cages: p6.cages }), 'malformed saves are rejected');

    // Strings: every locale has all own keys
    const strBlock = html.slice(html.indexOf('strings: {'), html.indexOf('\n  /* ------------------------------------------------------------ state'));
    const ownKeys = ['mistakes', 'hints', 'notes', 'erase', 'move', 'autoNotes', 'clearNotes', 'clearBtn', 'notesCleared', 'notesBack', 'showErrors', 'highlight', 'hlPeers', 'hlDigit', 'newPuzzle', 'boardSize', 'solvedIn', 'noMoreEmpty', 'dailyMathdoku', 'thLabel', 'thDefault', 'thPaper', 'thContrast', 'thSage', 'thOcean', 'thNight', 'tutTitle0', 'tutText0', 'tutTitle1', 'tutText1', 'tutTitle2', 'tutText2', 'tutTitle3', 'tutText3', 'making'];
    const missing = [];
    for (const loc of LOCALE_CODES) {
      const m = strBlock.match(new RegExp('\\n      ' + loc + ': \\{([\\s\\S]*?)\\n      \\}'));
      if (!m) { missing.push(loc + ':*'); continue; }
      for (const k of ownKeys) if (!new RegExp('(^|[\\s,{])' + k + ": '[^']+'").test(m[1])) missing.push(loc + ':' + k);
    }
    ok(!missing.length, 'every string is present in all ' + LOCALE_CODES.length + ' locales' + (missing.length ? ' (missing: ' + missing.slice(0, 8).join(', ') + ')' : ''));

    // games.json & icon.svg & awards & core rules
    const gm = games.find((g) => g.id === 'mathdoku');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'Mathdoku is listed in games.json as a 1-player puzzle with all locales');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'page and games.json agree on the game name in every locale');

    const icon = fs.readFileSync(path.join(ROOT, 'www/games/mathdoku/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('fill="' + gm.soft + '"') > 0, 'icon uses the game soft tint');

    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest/.test(html), 'no direct localStorage, history mutation, or network calls');
    ok(/C\.undoKey\(e\)/.test(html) && /C\.daily\('mathdoku', dailyDate\)/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html), 'uses core undoKey, daily seed, and tutorial');

    const choganJs = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const awardsJs = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    ok(['md-win', 'md-expert', 'md-clean', 'md-large'].every((id) => html.indexOf("'" + id + "'") > 0 && choganJs.indexOf("id: '" + id + "'") > 0 && awardsJs.indexOf("id: '" + id + "'") > 0) && /md: 'mathdoku'/.test(choganJs), 'all four awards are registered in chogan.js and awards.js and unlocked by the page');

    const coreCss = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const used = [...new Set([...html.matchAll(/var\((--c-[a-z0-9-]+)/g)].map((m) => m[1]))];
    const unknown = used.filter((v) => coreCss.indexOf(v + ':') < 0);
    ok(used.length > 0 && !unknown.length, 'every core CSS token used exists in chogan.css');

    ok(ms() < 6000, 'Mathdoku tests finish in under 6s (' + ms() + 'ms)');
  }

  return { testMathdoku, testMathdokuOperators, testMathdokuUndo, testMathdokuGeneration, testMathdokuDaily, testMathdokuOpsPage, testMathdokuSaves };
};
