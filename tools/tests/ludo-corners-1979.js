'use strict';
// Ludo: every player's card and die in their own home's corner of the screen, so the people
// round one tablet act from their own side (#1979).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testLudoCorners() {
    head('Ludo: a die and a card in each home corner (#1979)');
    const s = fs.readFileSync(path.join(ROOT, 'www', 'games', 'ludo', 'index.html'), 'utf8');
    const a = s.indexOf('  function turnsFor('), b = s.indexOf('  /* --------------------------------------------------------------- draw */');
    ok(a > 0 && b > a, 'ludo: the view helpers are there');
    ok(/var dice = corners\.map\(/.test(s) && /\['tl', 'tr', 'br', 'bl'\]\.map/.test(s), 'ludo: one die for each of the four corners');
    for (const q of ['.ch-nocq .ch-gamemain.ch-wide .lu-table {', '@container game (min-aspect-ratio: 5 / 4)']) ok(s.includes(q), 'ludo: wide layout: ' + q);
    ok(/\.lu-table \{ direction: ltr;/.test(s), 'ludo: corners stay where they are in right-to-left languages');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(s) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'people' && place < 2\)/.test(s), 'ludo: Face to face turns the far side, only with people');
    if (a > 0 && b > a) {
      const V = vm.runInNewContext(s.slice(a, b) + ';({ turnsFor: turnsFor, placeOf: placeOf, toScreen: toScreen, toBoard: toBoard })', {});
      const corner = (mode, colour) => V.placeOf(colour, V.turnsFor(mode));
      // 0 top left, then clockwise; BASE puts the colours in this order on the board
      ok([0, 1, 2, 3].map((c) => corner('people', c)).join() === '0,1,2,3', 'ludo: with people each colour keeps its own corner');
      ok(corner('bots', 0) === 3 && corner('bots', 2) === 1, 'ludo: against bots the person is bottom left, the bot of a two-player game top right');
      // a home's corner on the drawn board is the corner its card is put in
      const homes = [[3, 3], [12, 3], [12, 12], [3, 12]];
      for (const mode of ['people', 'bots']) homes.forEach((q, c) => {
        const p = V.toScreen(q, 15, V.turnsFor(mode));
        const at = p[1] < 7.5 ? (p[0] < 7.5 ? 0 : 1) : (p[0] < 7.5 ? 3 : 2);
        ok(at === corner(mode, c), 'ludo ' + mode + ': colour ' + c + ' is drawn in the corner of its card');
        ok(V.toBoard(p, 15, V.turnsFor(mode)).join() === q.join(), 'ludo ' + mode + ': screen to board and back, colour ' + c);
      });
    }
  }

  return { testLudoCorners };
};
