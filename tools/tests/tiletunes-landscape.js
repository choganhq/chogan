'use strict';
// #1597: on a landscape tablet Tile Tunes drew a tall board between two empty bars. Beside the
// side column the board now turns a quarter clockwise and its lanes run across the slot: the
// tiles come from the right to a line near the left edge, lane 1 is the top row. The same
// VIEW beats fill a lane, so the timing and scores do not depend on the screen, and the keys
// and the TV remote press the same lanes as upright.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;
  function testTileTunesLandscape() {
    head('Tile Tunes: lanes across a landscape screen (#1597)');
    const E = loadEngine('tiletunes', 'TileTunesEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/tiletunes/index.html'), 'utf8');
    const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
    const fn = (re) => (html.match(re) || [''])[0];
    const laneAt = fn(/  function laneAt\([\s\S]*?\n  \}/), view = fn(/  function view\(Z\) \{[\s\S]*?\n  \}/);
    ok(laneAt.length > 0 && view.length > 0, 'the lane under a finger is a function of where it lands (laneAt) beside view()');
    if (!laneAt || !view) return;
    const sb = { E, Math };
    vm.runInNewContext(laneAt + '\n' + view + '\nthis.laneAt = laneAt; this.view = view;', sb);

    // upright taps pick the same lane as before: floor(x / (w / LANES))
    let same = 0, tried = 0;
    [[358, 577], [390, 629], [500, 806]].forEach(([w]) => {
      for (let x = 0.5; x < w; x += 7) { tried++; if (sb.laneAt(x / w, 0.3, false) === Math.max(0, Math.min(E.LANES - 1, Math.floor(x / (w / E.LANES))))) same++; }
    });
    ok(tried > 100 && same === tried, 'upright, a tap picks the lane it picked before (' + same + '/' + tried + ')');

    // turned: the board is drawn with setTransform(0, dpr, -dpr, 0, W*dpr, 0), so a point
    // (x, y) of the upright board lands at (W - y, x) on the canvas
    const slots = [[929, 715], [1000, 500], [610, 302]];
    let rows = 0, line = 0, beats = 0;
    slots.forEach(([W, H]) => {
      const Z = { w: H, h: W }, V = sb.view(Z);
      const at = (x, y) => [W - y, x];
      // the middle of every lane, half way down it, is in that lane's row
      if ([0, 1, 2, 3].every((l) => { const p = at((l + 0.5) * V.lw, Z.h / 2); return sb.laneAt(p[0] / W, p[1] / H, true) === l; })) rows++;
      // the hit line sits near the left edge, and tiles start at the right
      const lx = at(0, V.lineY)[0];
      if (Math.abs(lx - 0.16 * W) < 1e-6 && at(0, 0)[0] === W) line++;
      // a tile VIEW beats away is at the far end, as upright: the lane holds the same beats
      if (Math.abs(V.ppb * E.VIEW - V.lineY) < 1e-9) beats++;
    });
    ok(rows === slots.length, 'turned, lane 1 is the top row and a tap on a row plays its lane');
    ok(line === slots.length, 'turned, the tiles come from the right to a line near the left edge');
    ok(beats === slots.length, 'turned, a lane shows the same ' + E.VIEW + ' beats as upright, so the timing is the same');

    // the page
    const cq = (css.match(/@container game \(min-aspect-ratio: 5 \/ 4\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
    ok(/\.tt-wrap > \.ch-fit\s*\{\s*--fit-ar:\s*2;/.test(cq) && /\.ch-fit > \.tt-box\s*\{\s*--tt-across:\s*1;/.test(cq), 'beside the side column the slot is wide and marked --tt-across');
    ok(/\.ch-nocq \.ch-gamemain\.ch-wide \.tt-wrap > \.ch-fit\s*\{\s*--fit-ar:\s*2;/.test(css) && /\.ch-nocq \.ch-gamemain\.ch-wide \.ch-fit > \.tt-box\s*\{\s*--tt-across:\s*1;/.test(css),
      'WebViews without container queries get the same turned board (#610)');
    ok(/Z\.w > Z\.h && getComputedStyle\(box\)\.getPropertyValue\('--tt-across'\)\.trim\(\) === '1'/.test(html), 'the board turns only in a slot wider than tall that is marked --tt-across');
    ok(/if \(turn\) g\.setTransform\(0, dpr, -dpr, 0, C0\.w \* dpr, 0\);/.test(html), 'the turned board is the upright one drawn a quarter clockwise');
    ok(/press\(laneAt\(\(e\.clientX - r\.left\) \/ \(r\.width \|\| 1\), \(e\.clientY - r\.top\) \/ \(r\.height \|\| 1\), drawn\.across\)\)/.test(html), 'a touch picks its lane through laneAt with the board it was drawn on');
    // the key marks follow the dance-pad order of ARROW_LANE (#1594)
    const arrows = (html.match(/ARROW_LANE = \{([^}]*)\}/) || [])[1] || '';
    const order = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'].map((k) => (arrows.match(new RegExp(k + ':\\s*(\\d)')) || [])[1]).join('');
    ok(order === '0123' && /keyHint === 'arrow' \? \['←', '↓', '↑', '→'\]/.test(html), 'turned, each row shows the arrow that plays it');

    // strings
    const blocks = html.match(/ttFirst: '[^']*', ttFirstLeft: '[^']+', ttAcross: '[^']+'/g) || [];
    ok(LOCALE_CODES.length > 0 && blocks.length === LOCALE_CODES.length, 'the turned prompt and help line exist in every language (' + blocks.length + ' of ' + LOCALE_CODES.length + ')');
  }
  return { testTileTunesLandscape };
};
