// #1921: Carrot Code line editing, par as top-level rows, a repeat count from 0, one-sentence texts, a garden ramp
// with the old saves carried over, and a ghost line after a failed run. Each check fails on the page before the change.
'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/carrotcode/index.html'), 'utf8');
  const E = loadEngine('carrotcode', 'BunnyScriptEngineFactory');
  const LV = vm.runInNewContext('(' + html.match(/var LV = (\[[\s\S]*?\n  \]);/)[1] + ')');
  const F = { c: 'F' }, Rt = { c: 'R' }, X = (n, b) => ({ c: 'X', n, b });
  const level = (g, cmds, par) => ({ g, cmds: cmds || 'FLRJX', par: par || 3 });

  function testCarrotPar() {
    head('Carrot Code (#1921): par counts top-level rows, a Repeat is one line');
    ok(E.size([F, X(2, [F, X(2, [F])])]) === 2 && E.size([X(3, [F, F, F])]) === 1 && E.size([]) === 0, 'a Repeat with lines inside is one line');
    ok(E.total([F, X(2, [F, X(2, [F])])]) === 5, 'total still counts every line');
    const lv = level(['r...C', '.....'], 'FLRJX', 1);
    ok(E.validProg(lv, [X(4, [F])]) && !E.validProg(lv, [F, F, F, F]), 'one Repeat of four hops fits a limit that four plain lines do not');
    const s = E.solve(level(['r.....C', '.......'], 'FLRJX', 1), 3);
    ok(s && s.cost === 1 && s.prog.length === 1 && s.prog[0].c === 'X', 'the proof search finds a one-line Repeat as the shortest answer');
  }

  function testCarrotRepeatZero() {
    head('Carrot Code (#1921): a Repeat of 0 does nothing');
    const g = level(['r..C', '....'], 'FLRJX', 3);
    ok(E.validProg(g, [X(0, [F])]) && E.validProg(g, [X(1, [F])]) && !E.validProg(g, [X(-1, [F])]) && !E.validProg(g, [X(10, [F])]) && !E.validProg(g, [X(0.5, [F])]), 'a count from 0 to 9 is saved, nothing else');
    let r = E.run(g, [X(0, [F]), F, F, F]);
    ok(r.ok && r.halt === null && r.trace.length === 4, 'a Repeat of 0 skips its lines and the rest of the script runs');
    r = E.run(g, [X(0, [])]);
    ok(r.halt === null, 'an empty Repeat of 0 is not an error, it is never entered');
    r = E.run(g, [X(2, [])]);
    ok(r.halt && r.halt.why === 'empty', 'an empty Repeat that is entered still stops the run');
  }

  function testCarrotTexts() {
    head('Carrot Code (#1921): the two messages are one sentence in every language');
    const block = (l) => (html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')) || [])[1] || '';
    const get = (l, k) => { const m = block(l).match(new RegExp('\\b' + k + ": (?:'((?:[^'\\\\]|\\\\.)*)'|\"((?:[^\"\\\\]|\\\\.)*)\")")); return m ? (m[1] !== undefined ? m[1] : m[2]) : null; };
    ok(get('en', 'bsEmpty') === 'Repeat has nothing to repeat.' && get('en', 'bsLeftC') === 'Garden not cleared, {n} carrots left.', 'the English texts are the two sentences');
    const keys = ['bsEmpty', 'bsLeftC', 'bsReplace', 'bsMove', 'bsReplaceHint', 'bsMoveHint', 'bsFirst', 'bsGrip', 'bsTimes'];  // bsRules2 was merged into bsRules by #1924
    const bad = [];
    LOCALE_CODES.forEach((l) => keys.forEach((k) => { const v = get(l, k); if (!v || !v.trim()) bad.push(l + ':' + k); }));
    ok(LOCALE_CODES.length === 14 && bad.length === 0, 'all 14 languages have the new strings' + (bad.length ? ' (missing ' + bad.slice(0, 5).join(', ') + ')' : ''));
    ok(LOCALE_CODES.every((l) => get(l, 'bsEmpty').indexOf('{n}') < 0 && get(l, 'bsLeftC').indexOf('{n}') > 0), 'the empty-repeat text has no count, the left-over text keeps its count');
    ok(!/C\.t\('bsEmpty', \{/.test(html), 'the page asks for the empty-repeat text without a count');
  }

  function testCarrotRamp() {
    head('Carrot Code (#1921): the first ten gardens ramp from 4x4 to 6x6');
    ok(LV.length === 40 && LV.every((l) => Number.isInteger(l.o)), 'forty gardens, each knowing its old place');
    const area = (l) => l.g.length * l.g[0].length, hedges = (l) => l.g.join('').split('#').length - 1;
    const first = LV.slice(0, 10);
    ok(first[0].g.length === 4 && first[0].g[0].length === 4 && first[9].g.length === 6 && first[9].g[0].length === 6, 'garden 1 is 4x4 and garden 10 is 6x6');
    ok(first.every((l, i) => i === 0 || area(l) >= area(first[i - 1])) && first.every((l, i) => i === 0 || hedges(l) >= hedges(first[i - 1])), 'size and hedges never go down over the first ten');
    ok(first.slice(0, 3).every((l) => l.cmds === 'FLR') && first[3].cmds === 'FLRJ' && first.slice(3, 6).every((l) => l.cmds === 'FLRJ') && first.slice(6).every((l) => l.cmds === 'FLRJX'), 'Double Hop arrives at garden 4 and Repeat at garden 7');
    const solved = first.map((l) => ({ l, s: E.solve(l, l.par) }));
    const noJ = E.solve({ g: first[3].g, cmds: 'FLR', par: first[3].par + 5 }, first[3].par + 2);
    ok(solved[3].s && solved[3].s.prog.some((n) => n.c === 'J') && noJ === null, 'garden 4 cannot be cleared within its limit without Double Hop');
    const noX = E.solve({ g: first[6].g, cmds: 'FLRJ', par: first[6].par }, first[6].par + 2);
    ok(solved[6].s && solved[6].s.prog.some((n) => n.c === 'X') && noX === null, 'garden 7 cannot be cleared within its limit without Repeat');
    ok(new Set(LV.map((l) => l.g.join('/'))).size === 40, 'no two gardens are the same');
  }

  function testCarrotSolvable() {
    head('Carrot Code (#1921): every garden is solvable at its par under the line limit');
    let n = 0, bad = [];
    LV.forEach((l, i) => {
      const best = E.solve(l, l.par), shorter = E.solve(l, l.par - 1);
      n++;
      if (!best || best.cost !== l.par || shorter !== null || !E.validProg(l, best.prog) || E.size(best.prog) > E.limit(l)) bad.push(i + 1);
    });
    ok(n === 40 && bad.length === 0, 'par is the fewest top-level rows and its answer fits the limit' + (bad.length ? ' (garden ' + bad.join(', ') + ')' : ''));
  }

  function testCarrotSaves() {
    head('Carrot Code (#1921): saved progress follows the reordered gardens');
    const olds = LV.map((l) => l.o).filter((o) => o >= 0);
    ok(olds.length === 37 && new Set(olds).size === 37 && olds.every((o) => o >= 0 && o < 37), 'the 37 old gardens each appear once');
    const raw = []; for (let i = 0; i < 37; i++) raw.push(i % 3 + 1);
    const from = LV.map((l) => l.o), out = E.migrateStars(raw, from, LV.length);
    ok(out.length === 40 && out.every((v, i) => v === (from[i] >= 0 ? raw[from[i]] : 0)), 'each old garden keeps its stars at its new place and new gardens start at 0');
    ok(E.migrateStars(['x', 3], from, 40).every((v) => v === 0 || v === 3), 'a damaged old record cannot invent stars');
    ok(/prog\.ord !== 2/.test(html) && /saved\.ord !== 2/.test(html) && /FROM\.indexOf\(saved\.lv\)/.test(html), 'the page migrates an old record and an old in-progress save by the garden\'s old place');
  }

  function testCarrotPage() {
    head('Carrot Code (#1921): the line bar, the handle and the ghost line');
    ok(/cc-bar/.test(html) && /bsReplace/.test(html) && /bsMove/.test(html) && /bsDelete/.test(html), 'a tapped line opens a bar with Replace, Move and Delete');
    ok(/cc-grip/.test(html) && /pointerdown/.test(html) && /setPointerCapture/.test(html) && /touch-action: none/.test(html.match(/\.cc-grip \{[^}]*\}/)[0]), 'every line has a drag handle that takes pointer input');
    ok(/mode === 'move'/.test(html) && /bsFirst/.test(html), 'Move then a tap on a target line is possible');
    ok(/cc-digit/.test(html) && /MIN_REPEAT/.test(html), 'the Repeat bar sets the count from 0 to 9');
    const draw = html.slice(html.indexOf('function draw('));
    ok(/Pl\.trail[\s\S]{0,200}lineTo/.test(draw) || /lineTo[\s\S]{0,300}Pl\.trail/.test(draw) && /g\.stroke\(\)/.test(draw), 'a failed run draws a faint path line through its cells');
    const gj = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((g) => g.id === 'carrotcode');
    ok(gj && LOCALE_CODES.every((l) => /40|۴۰/.test(gj.summary[l])) && !LOCALE_CODES.some((l) => /37|۳۷/.test(gj.summary[l])), 'the listing says forty gardens in every language');
  }

  return { testCarrotPar, testCarrotRepeatZero, testCarrotTexts, testCarrotRamp, testCarrotSolvable, testCarrotSaves, testCarrotPage };
};
