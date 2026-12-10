'use strict';
// #1546: with the "Auto-cross" option, a row or column that already gives its clue gets its
// empty cells crossed, in the same undo step as the stroke that finished it.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  function testNonogramAutoCross() {
    head('Nonogram: auto-cross a finished line (#1546)');
    const E = loadEngine('nonogram', 'NonogramEngineFactory');
    ok(typeof E.autoCross === 'function', 'the engine has autoCross');
    if (typeof E.autoCross !== 'function') return;
    // a hand-made 5x5: row 0 needs "4", every other clue is whatever the grid gives
    const grid = new Array(25).fill(0);
    [0, 1, 2, 3, 7, 12].forEach(i => { grid[i] = 1; });
    const rows = [], cols = [];
    for (let k = 0; k < 5; k++) {
      rows.push(E.clueOf(grid.slice(k * 5, k * 5 + 5)));
      cols.push(E.clueOf([0, 1, 2, 3, 4].map(r => grid[r * 5 + k])));
    }
    const st = E.newState({ n: 5, rows, cols });
    const base = st.cells.slice();
    [0, 1, 2, 3].forEach(i => { st.cells[i] = E.FILL; });
    const made = E.autoCross(st);
    ok(st.cells[4] === E.MARK, 'the empty cell of the finished row is crossed');
    ok(made >= 1, 'it reports how many cells it crossed');
    ok(st.cells[7] === E.BLANK && st.cells[12] === E.BLANK, 'cells of unfinished lines are left alone');
    ok([0, 1, 2, 3].every(i => st.cells[i] === E.FILL), 'filled cells stay filled');
    E.commit(st, base);
    ok(E.undo(st) && st.cells.every(c => c === E.BLANK), 'one undo takes back the stroke and its crosses');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/nonogram/index.html'), 'utf8');
    ok(/prefs\.autoCross && d\.to === E\.FILL\) E\.autoCross\(S\)/.test(html), 'the page applies it before the stroke is committed');
    ok((html.match(/autoCross: '/g) || []).length === LOCALE_CODES.length, 'the label exists in every language');
  }
  return { testNonogramAutoCross };
};
