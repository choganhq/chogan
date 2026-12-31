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
    // The side columns come out of the board's width: at 24cqw a 1024x768 tablet's board was
    // 495px. 1000 is that screen's room for the table, 12 the gap between columns.
    const side = /--lu-side: clamp\((\d+)px, (\d+)cqw, (\d+)px\)/.exec(s);
    ok(!!side, 'ludo: the side columns are sized');
    if (side) {
      const w = Math.min(+side[3], Math.max(+side[1], +side[2] * 10));
      ok(1000 - 2 * w - 2 * 12 >= 600, 'ludo: a 1024px landscape tablet keeps a board of 600px (' + (1000 - 2 * w - 24) + ')');
      const pc = /grid-template-columns: minmax\(150px, (\d+)%\) minmax\(0, 1fr\) minmax\(150px, (\d+)%\)/.exec(s);
      ok(!!pc && pc[1] === side[2] && pc[2] === side[2], 'ludo: without container queries the columns are as narrow');
    }
    ok(/\.lu-table \{ direction: ltr;/.test(s), 'ludo: corners stay where they are in right-to-left languages');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(s) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'people' && place < 2\)/.test(s), 'ludo: Face to face turns the far side, only with people');
    if (a > 0 && b > a) {
      const V = vm.runInNewContext(s.slice(a, b) + ';({ turnsFor: turnsFor, placeOf: placeOf, toScreen: toScreen, toBoard: toBoard, stackBadges: typeof stackBadges === \'function\' ? stackBadges : null })', {});
      const at = (key, x) => ({ key: key, x: x, y: 1 });
      const badges = V.stackBadges ? V.stackBadges([at('a', 1), at('a', 1), at('a', 1), at('a', 1), at('b', 2), at('b', 2), at('', 3), at('', 3), at('', 3)]) : [];
      ok(badges.length === 1 && badges[0].n === 4 && badges[0].x === 1, 'ludo: a cell with three or more tokens says how many, two need no number (#2068)');
      ok(!!V.stackBadges && V.stackBadges([at('a', 1), at('a', 1), { key: 'a', x: 1, y: 1, walking: true }]).length === 0, 'ludo: a token walking past does not make a stack (#2068)');
      ok(/var badges = stackBadges\(list\);[^]*badges\.forEach[^]*fillText\(C\.num\(b\.n\)/.test(s), 'ludo: the number is drawn on the board, in the language\'s digits');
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
