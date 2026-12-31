'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine } = T;
  const fs = require('fs'), path = require('path');
  // A board too big for the screen scrolled with nothing saying so, and its arrows looked
  // cut off outside it (#2083): the sides with more board fade, and it can be shown whole.
  function testWayOutBigBoard() {
    head('Way Out: big boards (#2083)');
    const E = loadEngine('wayout', 'WayOutEngineFactory');
    ok(typeof E.cellSize === 'function' && typeof E.moreSides === 'function', 'the engine sizes cells and knows where more board is');
    if (typeof E.cellSize !== 'function' || typeof E.moreSides !== 'function') return;

    const big = E.cellSize(E.MAX_W, E.MAX_H, 358, 560, false);
    ok(big.scroll === true && big.cell === 20, 'by default the biggest board keeps 20px cells and scrolls');
    const all = E.cellSize(E.MAX_W, E.MAX_H, 358, 560, true);
    ok(all.scroll === false && all.cell > 12 && (E.MAX_W + 1) * all.cell <= 358 && (E.MAX_H + 1) * all.cell <= 560,
      'shown whole it fits both ways (' + all.cell + 'px cells)');
    const small = E.cellSize(3, 3, 358, 560, false);
    ok(small.cell === 89 && E.cellSize(3, 3, 358, 560, true).cell === 89 && E.cellSize(3, 3, 900, 900, true).cell === 110,
      'a board that fits is the same either way, 110px at most');

    const sides = (l, t, vw, vh, fw, fh) => { const m = E.moreSides(l, t, vw, vh, fw, fh); return ['l', 'r', 't', 'b'].filter((k) => m[k]).join(''); };
    ok(sides(0, 0, 358, 500, 420, 700) === 'rb', 'at the top left: more to the right and below');
    ok(sides(30, 100, 358, 500, 420, 700) === 'lrtb', 'in the middle: more on every side');
    ok(sides(61.5, 199.5, 358, 500, 420, 700) === 'lt', 'at the far end, fractions and all: no fade there');
    ok(sides(0, 0, 358, 500, 358, 500) === '', 'a board fully shown has no fade');

    ok(typeof E.scrollFor === 'function', 'the engine says where to scroll to show an arrow');
    if (typeof E.scrollFor !== 'function') return;
    ok(E.scrollFor(200, 0, 400) === 0, 'an arrow well inside the view does not move it');
    ok(E.scrollFor(380, 0, 400) === 180 && E.scrollFor(110, 90, 400) === -90, 'an arrow under a fade, at either side, is brought to the middle');
    ok(E.scrollFor(700, 0, 400) === 500, 'so is one outside the view');

    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'www', 'games', 'wayout', 'index.html'), 'utf8');
    ok((src.match(/\bwholeBoard: '/g) || []).length === 14, 'every language names the setting');
    ok(/prefs\.whole = prefs\.whole === true;/.test(src) && /prefs\.whole = on; ctx\.store\.set\('prefs', prefs\); fit\(\);/.test(src), 'the setting is off unless picked, saved, and applied at once');
    ok(/frame\.addEventListener\('scroll', fades/.test(src) && /\.wo-fade \{[^}]*pointer-events: none;/.test(src), 'the fades follow the scroll and let touches through');
  }
  return { testWayOutBigBoard };
};
