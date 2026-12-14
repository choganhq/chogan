'use strict';
// Tangram (#1629), found in the play-test: the first tap on a piece in the tray turned it while
// the player only meant to pick it (to flip or drag it), and Undo after a hint took back only the
// hinted piece, leaving the pieces the hint had sent back to the tray there.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT } = T;

  function testTangramFirstTap() {
    head('Tangram: the first tap picks a piece, the next one turns it');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/tangram/index.html'), 'utf8');
    const src = (html.match(/\n  function endDrag\(e, cancel\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(src.length > 0, 'the page has its endDrag function');
    if (!src) return;
    // the page's own tap code, run with the game state stood in for
    const run = (wasSel) => {
      const turns = [];
      const box = {
        drag: { i: 3, id: 7, x0: 1, y0: 1, moved: false, wasSel, dx: 0.05, dy: 0 },
        S: { p: [[0, 0, 11], [0, 5, 11], [0, 10, 11], [0, 3, 14], [0, 6, 14], [0, 0, 14], [0, 9, 14]] },
        L: {}, E: { turn: (S, i, how) => { turns.push([i, how]); return true; }, snap: () => [0, 0], setPiece: () => true },
        C: { feedback: () => {} }, after: () => {}, paint: () => {}
      };
      vm.createContext(box);
      vm.runInContext(src + '\nendDrag({ pointerId: 7 }, false);', box);
      return turns;
    };
    ok(run(false).length === 0, 'a tap on a piece not picked yet only picks it');
    const t = run(true);
    ok(t.length === 1 && t[0][0] === 3 && t[0][1] === 'rot', 'a tap on the picked piece turns it a quarter');
  }

  function testTangramUndoHint() {
    head('Tangram: Undo after a hint puts back every piece the hint moved');
    const E = loadEngine('tangram', 'TangramEngineFactory');
    let checked = 0, whole = 0;
    for (let lv = 0; lv < E.LEVELS.length; lv++) {
      const L = E.level(lv), S = E.newGame(lv);
      // pieces laid in the answer's spots but by the wrong piece of the kind, so a hint has to send some away
      for (let i = 0; i < 7; i++) {
        const j = (i + 3) % 7, s = L.sol[j];
        E.setPiece(S, i, s[0], s[1], s[2]);
      }
      const before = JSON.stringify(S.p), h = E.hint(S, L);
      if (!h || !h.away.length) continue;
      checked++;
      E.applyHint(S, h);
      E.undo(S);
      if (JSON.stringify(S.p) === before) whole++;
    }
    ok(checked > 0, 'some hints sent pieces away (' + checked + ' shapes)');
    ok(whole === checked, 'one Undo restores the board as it was before the hint (' + whole + ' of ' + checked + ')');
    const S = E.newGame(0);
    E.setPiece(S, 0, 1, 2, 2);
    E.setPiece(S, 1, 0, 6, 1);
    ok(E.undo(S) === 1 && E.undo(S) === 0 && E.undo(S) === -1, 'ordinary moves still come back one at a time');
    const saved = JSON.parse(JSON.stringify(S));
    saved.hist = [[0, 0, 0, 11], [3, 0, 3, 14, 1]];
    ok(E.valid(saved), 'a save holding a hint step is accepted');
    saved.hist = [[0, 0, 0, 11, 2]];
    ok(!E.valid(saved), 'a damaged step mark is refused');
  }

  return { testTangramFirstTap, testTangramUndoHint };
};
