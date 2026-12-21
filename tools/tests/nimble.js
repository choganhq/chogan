'use strict';
// #1848: Number Nimble, two maths modes in one game. The engine is cut out of the page. The Make the number
// puzzles are replayed by a referee written here from the rules, not from the engine's code, and every check
// is run again against a deliberately broken copy of the engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/nimble/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('nimble', 'NimbleEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=NimbleEngineFactory();', sb);
    return sb.E;
  }

  // The arithmetic once more: a division is allowed only when the remainder is zero.
  function ref(a, op, b) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b + 0;
    if (op === '/') return b !== 0 && a % b === 0 ? a / b + 0 : null;
    return null;
  }
  // Replays a solution on a list of numbers, step by step, and returns the one number left (or null).
  function replay(nums, steps) {
    let t = nums.slice();
    for (const s of steps) {
      if (s.i === s.j || s.i < 0 || s.j < 0 || s.i >= t.length || s.j >= t.length) return null;
      const r = ref(t[s.i], s.op, t[s.j]);
      if (r === null) return null;
      const nt = [];
      t.forEach((v, k) => { if (k === s.j) nt.push(r); else if (k !== s.i) nt.push(v); });
      t = nt;
    }
    return t.length === 1 ? t[0] : null;
  }
  // The best any tool could do: every target reachable at all, tried the long way round.
  function canMake(nums, target) {
    if (nums.length === 1) return nums[0] === target;
    for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) {
      if (i === j) continue;
      for (const op of ['+', '-', '*', '/']) {
        const r = ref(nums[i], op, nums[j]);
        if (r === null) continue;
        const rest = nums.filter((_, k) => k !== i && k !== j).concat([r]);
        if (canMake(rest, target)) return true;
      }
    }
    return false;
  }

  function testRules() {
    head('Number Nimble: the arithmetic');
    ok(E.apply(7, '*', 8) === 56 && E.apply(9, '-', 12) === -3 && E.apply(-4, '+', 4) === 0, 'plus, minus and times give the plain results, a negative one included');
    ok(E.apply(12, '/', 4) === 3 && E.apply(-12, '/', 4) === -3 && E.apply(12, '/', -4) === -3, 'a whole division works with negative numbers too');
    ok(E.apply(7, '/', 2) === null && E.apply(1, '/', 3) === null, 'a division with a remainder is refused');
    ok(E.apply(5, '/', 0) === null && E.apply(0, '/', 0) === null, 'division by zero is refused');
    ok(Object.is(E.apply(0, '*', -3), 0) && Object.is(E.apply(0, '/', -3), 0), 'a negative zero never appears');
    ok(E.apply(1e6, '*', 1e6) === null, 'a result beyond a billion is refused');
    ok(E.apply(1, '%', 2) === null, 'an unknown operation is refused');
    const m = E.merges([6, 3], '+-*/');
    ok(m.length === 5 && m.filter((x) => x.op === '+' || x.op === '*').length === 2, 'two numbers give five merges: + and x once, - and / each way round (6/3 only)');
    ok(eq(E.after([1, 2, 3, 4], { i: 0, j: 2, r: 9 }), [2, 9, 4]), 'a merge puts its result where the second number was');
    ok(E.parseAnswer('-12') === -12 && E.parseAnswer('007') === 7 && Object.is(E.parseAnswer('-0'), 0), 'an answer is read as a whole number and never as negative zero');
    ok(['', '-', '1.5', '12a', '1234567', ' 5'].every((s) => E.parseAnswer(s) === null) && E.parseAnswer(5) === null, 'anything that is not whole digits is not an answer');
    // mutations: each broken copy must be caught by the checks above
    const noRem = broken("if (b === 0 || a % b !== 0) return null; r = a / b;", 'if (b === 0) return null; r = Math.trunc(a / b);');
    ok(noRem.apply(7, '/', 2) !== null, 'mutation: a division that drops the remainder is caught');
    const bigOk = broken('Math.abs(r) > 1e9', 'false');
    ok(bigOk.apply(1e6, '*', 1e6) !== null, 'mutation: no limit on the size of a result is caught');
    const negZero = broken('return r + 0;', 'return r;');
    ok(Object.is(negZero.apply(0, '*', -3), -0), 'mutation: a negative zero is caught');
  }

  function testQuickfire() {
    head('Number Nimble: Quickfire levels');
    ok(E.QN === 20 && E.QLEN === 12, 'twenty levels of twelve sums');
    let allOps = true, adjacent = false, wrongAns = 0, dup = false, total = 0, negs = 0, minNegEarly = 0, same = true;
    for (let lv = 1; lv <= E.QN; lv++) {
      const qs = E.quickfire(lv);
      total += qs.length;
      if (qs.length !== E.QLEN) allOps = false;
      const count = { '+': 0, '-': 0, '*': 0, '/': 0 };
      qs.forEach((q, k) => {
        count[q.op]++;
        if (k > 0 && qs[k - 1].op === q.op) adjacent = true;
        if (ref(q.a, q.op, q.b) !== q.ans || q.ans === null) wrongAns++;
        if (q.ans < 0) { negs++; if (lv < 6) minNegEarly++; }
        if (qs.filter((o) => o.a === q.a && o.op === q.op && o.b === q.b).length > 1) dup = true;
        if (!Number.isInteger(q.a) || !Number.isInteger(q.b) || q.a < 0 || q.b < 0 || Math.abs(q.a) > 999 || Math.abs(q.ans) > 99999) same = false;
      });
      if (!['+', '-', '*', '/'].every((o) => count[o] === 3)) allOps = false;
      if (!eq(qs, E.quickfire(lv))) same = false;
    }
    ok(total === 240, 'two hundred and forty sums in all (' + total + ')');
    ok(allOps, 'every level uses each of the four operations three times, one per sum');
    ok(!adjacent, 'the same operation never comes twice in a row');
    ok(wrongAns === 0, 'every printed answer is right by the referee');
    ok(!dup, 'no sum is repeated inside a level');
    ok(same, 'a level is the same every time and its numbers stay small');
    ok(negs > 0 && minNegEarly === 0, 'negative answers come only from level 6 on (' + negs + ' in all)');
    const sum = (lv) => E.quickfire(lv).reduce((s, q) => s + Math.abs(q.a) + Math.abs(q.b), 0);
    ok(sum(20) > 2 * sum(1), 'the numbers grow as the levels go on');
    const lv1 = E.quickfire(1).filter((q) => q.op === '/');
    ok(lv1.length === 3 && lv1.every((q) => q.a % q.b === 0), 'every division in the game is whole');
    ok(E.quickfire(20).some((q) => q.op === '*' && q.ans > 100), 'late multiplications are large');
  }

  function testScoring() {
    head('Number Nimble: points and stars');
    const par = E.parMs({ a: 7, op: '*', b: 8, ans: 56 });
    ok(par === 4500 + 800 + 0 && E.parMs({ a: 2, op: '+', b: 3, ans: 5 }) === 3400, 'the par time follows the operation and the digits');
    ok(E.speedBonus(0, par) === 10 && E.speedBonus(par / 2, par) === 10 && E.speedBonus(par * 2, par) === 0 && E.speedBonus(par * 9, par) === 0, 'speed bonus: full in half the par, none from twice the par');
    ok(E.speedBonus(par, par) > 0 && E.speedBonus(par, par) < 10, 'speed bonus falls between those two');
    ok(E.points(false, 1, par, 0) === 3 && E.points(true, 1, par, 1) === 21 && E.points(true, par * 3, par, 9) === 15, 'a slip is worth 3; a clean answer is 10 plus speed plus the streak, capped at 5');
    ok(E.maxScore(12) === Array.from({ length: 12 }, (_, i) => 20 + Math.min(i + 1, 5)).reduce((a, b) => a + b), 'the best possible score adds up');
    let perfect = 0;
    for (let i = 1; i <= 12; i++) perfect += E.points(true, 1, 1000, i);
    ok(perfect === E.maxScore(12) && E.quickStars(perfect, 12) === 3, 'a perfect run reaches the maximum and three stars');
    let atPar = 0;
    for (let i = 1; i <= 12; i++) atPar += E.points(true, par, par, i);
    ok(E.quickStars(atPar, 12) === 3 || E.quickStars(atPar, 12) === 2, 'answering at the par time still earns two or more stars');
    const m = E.maxScore(12);
    ok(E.quickStars(Math.ceil(0.85 * m), 12) === 3 && E.quickStars(Math.ceil(0.85 * m) - 1, 12) === 2 && E.quickStars(Math.ceil(0.6 * m), 12) === 2 && E.quickStars(Math.ceil(0.6 * m) - 1, 12) === 1 && E.quickStars(0, 12) === 1, 'the star boundaries sit at 85 and 60 per cent');
    ok(E.makeStars(0, 0) === 3 && E.makeStars(2, 0) === 3 && E.makeStars(3, 0) === 2 && E.makeStars(0, 1) === 1, 'Make the number: no hints and at most two undos is three stars, any hint one');
    const noCap = broken('Math.min(streak, 5)', 'streak');
    ok(noCap.points(true, 1, 1000, 9) !== E.points(true, 1, 1000, 9), 'mutation: an uncapped streak bonus is caught');
    const slow = broken('if (x >= 2) return 0;', 'if (x >= 2) return 10;');
    ok(slow.speedBonus(par * 9, par) !== 0, 'mutation: a bonus for a slow answer is caught');
  }

  function testMake() {
    head('Number Nimble: Make the number puzzles');
    const L = E.makeLevels();
    ok(Array.isArray(L) && L.length === 24 && L.every((p) => p && p.nums.length === 4 && Number.isInteger(p.target)), 'twenty-four puzzles of four numbers and a target');
    ok(new Set(L.map((p) => p.nums.slice().sort((a, b) => a - b).join(','))).size === 24, 'no two puzzles use the same four numbers');
    ok(L.every((p) => p.nums.indexOf(p.target) < 0 && p.nums.every((n) => n >= 1 && n <= 20)), 'the target is never one of the numbers, and the numbers are 1 to 20');
    let bad = [];
    L.forEach((p, k) => {
      const steps = E.solve(p.nums, p.target);
      if (!steps || steps.length !== 3 || replay(p.nums, steps) !== p.target) bad.push(k + 1);
      if (!canMake(p.nums, p.target)) bad.push('ref' + (k + 1));
    });
    ok(bad.length === 0, 'every puzzle has a solution, and the referee replays it to the target using every number once' + (bad.length ? ' (bad: ' + bad.join(',') + ')' : ''));
    const needs = (p, ops) => E.reach(p.nums, ops)[p.target] > 0;
    ok(L.slice(0, 6).every((p) => needs(p, '+-')), 'levels 1-6 can be made with plus and minus alone');
    ok(L.slice(6, 12).every((p) => !needs(p, '+-') && needs(p, '+-*')), 'levels 7-12 need a multiplication and no division');
    ok(L.slice(12).every((p) => !needs(p, '+-*')), 'levels 13-24 need a division');
    ok(L.slice(21).every((p) => p.target < 0) && L.slice(0, 21).every((p) => p.target > 0), 'only levels 22-24 aim below zero');
    ok(L.slice(18, 24).every((p) => E.reach(p.nums, '+-*/')[p.target] <= 3), 'the last six levels have very few ways to the target');
    ok(eq(E.makeLevels(), L) && eq(loadEngine('nimble', 'NimbleEngineFactory').makeLevels(), L), 'the puzzles are the same in a fresh engine');
    ok(E.solve([1, 1, 1, 1], 99) === null && E.solve([3, 5], 2).length === 1, 'the solver says no when there is no way, and finds a one-step answer');
    ok(E.solve([7, 2, 3], 3.5) === null, 'a fraction is never a target');
    // dead states and hints
    ok(E.solve([2, 3], 7) === null && E.solve([5], 5).length === 0 && E.solve([5], 4) === null, 'a single number is solved only when it is the target');
    const p = L[12], hint = E.solve(p.nums, p.target)[0];
    ok(E.apply(p.nums[hint.i], hint.op, p.nums[hint.j]) !== null, 'the first step of a hint is a legal merge');
    // mutations
    function canMakeWith(nums, target, ops) {
      if (nums.length === 1) return nums[0] === target;
      for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) {
        if (i === j) continue;
        for (const op of ops) { const r = ref(nums[i], op, nums[j]); if (r !== null && canMakeWith(nums.filter((_, k) => k !== i && k !== j).concat([r]), target, ops)) return true; }
      }
      return false;
    }
    ok(L.slice(6, 12).every((q) => !canMakeWith(q.nums, q.target, ['+', '-'])), 'levels 7-12 really cannot be made without a multiplication (by the referee)');
    const noMul = broken("allowed = ops || '+-*/'", "allowed = '+-/'");
    ok(L.slice(6, 12).every((q) => E.solve(q.nums, q.target) !== null && noMul.solve(q.nums, q.target) === null), 'mutation: a solver without multiplication fails every level that needs one');
    const noDiv = broken('if (b === 0 || a % b !== 0) return null; r = a / b;', 'r = a / b;');
    ok(noDiv.apply(7, '/', 2) === 3.5, 'mutation: letting fractions in is caught');
    const lazy = broken('if (t.length === 1) return t[0] === target ? [] : null;', 'if (t.length === 1) return [];');
    ok(E.solve([1, 1, 1, 1], 99) === null && lazy.solve([1, 1, 1, 1], 99) !== null, 'mutation: a solver that accepts any final number is caught');
    const repeat = broken('nt.splice(m.i, 1);', 'nt.splice(m.i, 0);');
    ok(E.after([1, 2, 3, 4], { i: 0, j: 1, r: 3 }).length === 3 && repeat.after([1, 2, 3, 4], { i: 0, j: 1, r: 3 }).length === 4, 'mutation: a merge that keeps both numbers is caught');
  }

  function testSave() {
    head('Number Nimble: saved games');
    const good = { mode: 'q', lv: 3, qi: 5, score: 80, streak: 2, best: 3, mistakes: 1, elapsed: 40000 };
    ok(E.validQuick(good), 'a real Quickfire save is accepted');
    const bads = [{ lv: 0 }, { lv: 21 }, { lv: 1.5 }, { qi: 12 }, { qi: -1 }, { score: 9999 }, { streak: 6 }, { best: 6 }, { best: 1 }, { mistakes: -1 }, { elapsed: -5 }, { elapsed: NaN }, { mode: 'm' }, { lv: '3' }];
    ok(bads.length > 10 && bads.every((b) => !E.validQuick(Object.assign({}, good, b))), 'a Quickfire save that does not fit is refused (' + bads.length + ' kinds)');
    ok(!E.validQuick(null) && !E.validQuick({}), 'nothing is not a save');
    const p = E.makeLevels()[0];
    const first = E.merges(p.nums)[0], t1 = E.after(p.nums, first), m2 = E.merges(t1)[0], t2 = E.after(t1, m2);
    const gm = { mode: 'm', lv: 1, t: t1, stack: [p.nums], undos: 0, hints: 0, elapsed: 1000 };
    ok(E.validMake(p, gm) && E.validMake(p, { mode: 'm', lv: 1, t: t2, stack: [p.nums, t1], undos: 1, hints: 2, elapsed: 5 }), 'a real Make the number save is accepted');
    const mbads = [{ t: [1, 2, 3] }, { stack: [] }, { stack: [[9, 9, 9, 9]] }, { t: [t1[0] + 1, t1[1], t1[2]] }, { undos: -1 }, { hints: 1.5 }, { elapsed: -1 }, { mode: 'q' }, { t: 'x' }];
    ok(mbads.every((b) => !E.validMake(p, Object.assign({}, gm, b))) && !E.validMake(E.makeLevels()[1], gm) && !E.validMake(p, null), 'a Make the number save that is not a legal chain from the puzzle is refused');
    const loose = broken('return merges(prev).some(', 'return merges(prev).length > 0 || merges(prev).some(');
    const fake = Object.assign({}, gm, { t: [t1[0] + 1, t1[1], t1[2]] });
    ok(!E.validMake(p, fake) && loose.validMake(p, fake), 'mutation: a save check that does not replay the chain is caught');
  }

  function testPage() {
    head('Number Nimble: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'nimble');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/nimble/index.html', 'Number Nimble is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'nimble').length === 1, 'it is listed once');
    ok(LOCALE_CODES.every((l) => games.every((g) => g.id === 'nimble' || g.name[l] !== gm.name[l])), 'no other game has its name in any language');
    ok(LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names the game exactly as games.json does, in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'nimble');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by dE >= 15 from puzzle games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and >= 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/nimble/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(gm.added === gm.updated && /^2026-\d\d-\d\d$/.test(gm.added), 'a new game has its added and updated day the same');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/addEventListener\('click'/.test(html) && /touch-action: manipulation/.test(html) && /keydown/.test(html) && /C\.undoKey/.test(html) && /C\.keyIs/.test(html), 'touch pad, keyboard and undo are wired');
    const keys = [...new Set((html.match(/\n {8}(nn[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    ok(keys.every((k) => used.indexOf(k) >= 0), 'and every string the page defines is used');
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['nnLevel', 'nnAllDone'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in every language');
    ok(perLang('nnHintMsg').length === LOCALE_CODES.length && perLang('nnHintMsg').every((s) => /\{a\}/.test(s) && /\{op\}/.test(s) && /\{b\}/.test(s)), 'the hint keeps its {a} {op} {b} in every language');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['nmb-fast', 'nmb-streak', 'nmb-make'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /nmb: 'nimble'/.test(core), 'the three awards are in the core, the page and the award list, and belong to the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Number Nimble |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
  }

  return { testRules, testQuickfire, testScoring, testMake, testSave, testPage };
};
