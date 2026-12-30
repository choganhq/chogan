'use strict';
// #1633: with "Show errors" off, the counter in the top bar still went up on a wrong digit.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testSudokuErrorCounter() {
    head('Sudoku: the top bar shows no error count when Show errors is off (#1633)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/sudoku/index.html'), 'utf8');
    const m = html.match(/\n  function paint\(\) \{[\s\S]*?\n  \}\n/);
    const made = html.match(/\n  (var mistakesBox = )?ctx\.stat\('mistakes', C\.t\('mistakes'\)\);\n/);
    ok(!!m && !!made, 'paint and the mistakes stat are found');
    if (!m || !made) return;
    const boxEl = { hidden: false };
    const shown = {};
    const cells = [];
    for (let i = 0; i < 81; i++) cells.push({ appendChild() {}, hasAttribute: () => false, setAttribute() {}, removeAttribute() {} });
    const zero = new Array(81).fill(0);
    const sb = {
      S: { grid: zero.slice(), puzzle: zero.slice(), solution: zero.slice(), hinted: {}, mistakes: 3 },
      prefs: { showErrors: false }, selected: -1, noteMode: false, cells, pads: [], cageHtml: [], hintBtn: {}, fillDigit: 0, lit: 0, fillBtn: { setAttribute() {} },
      E: { conflicts: () => ({}), wrongCells: () => ({}), killerConflicts: () => ({}) },
      ctx: { stat: () => boxEl, setStat: (k, v) => { shown[k] = v; } },
      C: { t: (k) => k, num: String },
      isKiller: () => false, padState: () => ({ left: [], locked: [] }), coloursOn: () => false,
      hlMarks: () => ({}), notesOf: () => [], el: () => ({ appendChild() {} }), document: {}
    };
    vm.createContext(sb);
    vm.runInContext(made[0] + m[0] + 'paint();', sb);
    ok(boxEl.hidden === true, 'the error counter is hidden with Show errors off');
    ok(sb.S.mistakes === 3, 'mistakes are still counted for the finish card and the flawless award');
    vm.runInContext('prefs.showErrors = true; paint();', sb);
    ok(boxEl.hidden === false && shown.mistakes === 3, 'turned on again, the counter shows the count');
  }
  return { testSudokuErrorCounter };
};
