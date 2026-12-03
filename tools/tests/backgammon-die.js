'use strict';
// #1458: a player tapped a checker with a 5 and a 1, miscounted the lit points across the
// bar column and reported that only 5+1 could be moved. Each target now names its die.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testBackgammonDieMarks() {
    head('Backgammon: each green target shows the die it spends (#1458)');
    const src = fs.readFileSync(path.join(ROOT, 'www/games/backgammon/index.html'), 'utf8');
    const a = src.indexOf('  function dieMarks('), b = a < 0 ? -1 : src.indexOf('\n  }\n', a) + 4;
    ok(a > 0 && b > a, 'dieMarks found in Backgammon');
    if (a > 0 && b > a) {
      const sb = {};
      vm.runInNewContext(src.slice(a, b) + ';this.dieMarks = dieMarks;', sb);
      const dst = (m) => m.to;
      const two = sb.dieMarks([{ to: 3, die: 5 }, { to: 7, die: 1 }], dst);
      ok(two[3] === 5 && two[7] === 1, 'a 5 and a 1 mark their own points');
      ok(sb.dieMarks([{ to: 'off', die: 6 }, { to: 'off', die: 4 }], dst).off === 4, 'bearing off shows the smaller die, the one spent');
    }
    ok(/dies: human && sel !== null \? dieMarks\(stepsFrom\(sel\), dstOf\) : null,/.test(src), 'the view passes the dice of the targets');
    ok(/dieBadge\(g, q, G\.cr, v\.dies && v\.dies\[d\], c\);/.test(src) && /dieBadge\(g, offAt, G\.cr, v\.dies\.off, c\);/.test(src), 'points and the tray draw them');
  }
  return { testBackgammonDieMarks };
};
