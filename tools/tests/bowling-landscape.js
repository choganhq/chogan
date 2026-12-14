'use strict';
// #1597: on a landscape tablet Bowling drew its lane-shaped canvas between two bars. Beside
// the side column the canvas now takes the slot's width and shows the neighbouring lanes,
// while the lane in play, its pins and the way a swipe in pixels becomes a throw stay what
// the same height gave before: a score bowled on a wide screen is worth the same, and a
// device turned mid-game bowls the same.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT } = T;
  function testBowlingLandscape() {
    head('Bowling: a landscape alley around the same lane (#1597)');
    const E = loadEngine('bowling', 'BowlingEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/bowling/index.html'), 'utf8');
    const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
    const fn = (re) => (html.match(re) || [''])[0];
    const laneView = fn(/  function laneView\([\s\S]*?\n  \}/), readSwipe = fn(/  function readSwipe\([\s\S]*?\n  \}/);
    const dLine = fn(/  var D = 22[^\n]*;/);
    ok(laneView.length > 0 && readSwipe.length > 0 && dLine.length > 0, 'the lane view is a function of the slot (laneView) beside readSwipe');
    if (!laneView || !readSwipe) return;
    const sb = { E, Math, shown: null };
    vm.runInNewContext(dLine + '\n' + laneView + '\n' + readSwipe + '\nthis.swipeOn = function (V, p) { shown = V; return readSwipe(p); };', sb);
    const near = (a, b) => Math.abs(a - b) < 1e-9;

    // the stacked layout and old upright slots: the same canvas and lane as before
    const old = (maxW, maxH) => { const w = Math.floor(Math.min(maxW, maxH / 1.35)); return { w, h: Math.floor(w * 1.35) }; };
    const slots = [[358, 483], [390, 520], [760, 900], [500, 400], [892, 715], [568, 302], [1500, 600]];
    let same = 0;
    slots.forEach(([W, H]) => { const V = sb.laneView(W, H, false), o = old(W, H); if (V.w === o.w && V.h === o.h && V.lw === o.w && near(V.sx(0, 0), o.w / 2)) same++; });
    ok(same === slots.length, 'without the landscape layout every slot keeps the old canvas and lane (' + same + '/' + slots.length + ')');

    // landscape: wider canvas, same lane at its centre, same throw from the same swipe
    let wider = 0, lane = 0, throws = 0, tried = 0;
    slots.forEach(([W, H]) => {
      const U = sb.laneView(W, H, false), V = sb.laneView(W, H, true), dx = (V.w - U.w) / 2;
      if (V.w >= U.w && V.h === U.h && V.lw === U.w && V.w <= Math.max(U.w, V.h * 2) && (W <= V.h * 2 ? V.w === Math.floor(W) || V.w === U.w : true)) wider++;
      if ([[0, 0], [0.4, 3], [-0.72, 18.5], [0.25, 17]].every(([x, y]) => near(V.sx(x, y) - dx, U.sx(x, y)) && near(V.sy(y), U.sy(y)))) lane++;
      // swipes up the lane, straight, slanted and bent, at several speeds
      [[0.5, 0, 0, 0], [0.35, 30, 8, 0], [0.62, -40, 4, 18], [0.5, 10, 12, -14]].forEach(([fx, drift, step, bend]) => {
        tried++;
        const pts = [], x0 = U.w * fx, y0 = U.h * 0.86;
        for (let i = 0; i <= 12; i++) pts.push([x0 + drift * i / 12 + bend * Math.sin(Math.PI * i / 12), y0 - i * (U.h * 0.05), i * step + 1]);
        const a = sb.swipeOn(U, pts), b = sb.swipeOn(V, pts.map((p) => [p[0] + dx, p[1], p[2]]));
        if (a && b && near(a.x, b.x) && near(a.angle, b.angle) && near(a.speed, b.speed) && near(a.spin, b.spin)) throws++;
      });
    });
    ok(wider === slots.length, 'a landscape slot gets a canvas as wide as the slot (two heights at most), the same height and lane width');
    ok(lane === slots.length, 'the lane and its pins sit at the canvas\'s centre exactly as drawn before');
    ok(tried >= 20 && throws === tried, 'the same swipe on the lane makes the same throw, wide or not (' + throws + '/' + tried + ')');

    // a swipe that starts on a neighbouring lane throws nothing (#1597 review: at x = 12% of a
    // wide canvas a straight swipe bowled into the gutter)
    const inOwn = fn(/  function inOwnLane\([\s\S]*?\n  \}/);
    ok(inOwn.length > 0, 'a touch is checked against our own lane (inOwnLane)');
    if (inOwn) {
      vm.runInNewContext(inOwn + '\nthis.inOwnLane = inOwnLane;', sb);
      let upright = 0, wideOk = 0;
      slots.forEach(([W, H]) => {
        const U = sb.laneView(W, H, false), V = sb.laneView(W, H, true), l = (V.w - V.lw) / 2;
        if ([0, 0.12, 0.5, 0.88, 1].every((f) => sb.inOwnLane(U, U.w * f))) upright++;
        const side = l >= 2 ? [l - 1, l / 2, V.w - l / 2, V.w - l + 1].every((x) => !sb.inOwnLane(V, x)) : true;
        if (side && [l, l + V.lw / 2, l + V.lw].every((x) => sb.inOwnLane(V, x))) wideOk++;
      });
      const V = sb.laneView(1250 - 300, 750 - 80, true);
      ok(upright === slots.length, 'upright every point of the canvas is our lane, as before');
      ok(wideOk === slots.length && V.w > V.lw && !sb.inOwnLane(V, V.w * 0.12), 'wide, only our lane starts a throw, not the lanes drawn beside it');
    }
    ok(/var at = local\(e\);\s*if \(!inOwnLane\(shown \|\| view\(\), at\[0\]\)\) return;/.test(html), 'a pointerdown outside our lane is ignored');

    // the page
    const cq = (css.match(/@container game \(min-aspect-ratio: 5 \/ 4\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
    ok(/\.bw-wrap > \.ch-fit\s*\{\s*--fit-ar:\s*2;/.test(cq) && /\.ch-fit > \.bw-lanebox\s*\{\s*--bw-wide:\s*1;/.test(cq), 'beside the side column the slot is wide and marked --bw-wide');
    ok(/\.ch-nocq \.ch-gamemain\.ch-wide \.bw-wrap > \.ch-fit\s*\{\s*--fit-ar:\s*2;/.test(css) && /\.ch-nocq \.ch-gamemain\.ch-wide \.ch-fit > \.bw-lanebox\s*\{\s*--bw-wide:\s*1;/.test(css),
      'WebViews without container queries get the same alley (#610)');
    ok(/getComputedStyle\(laneBox\)\.getPropertyValue\('--bw-wide'\)\.trim\(\) === '1'/.test(html), 'view() reads the layout from the lane box');
    ok(/var V0 = view\(true\)/.test(html), 'the share card keeps the upright lane');
    ok(/if \(V\.w > V\.lw\) paintAlley\(g, V, back\);/.test(html), 'the neighbouring lanes are drawn only on a canvas wider than the lane');
  }
  return { testBowlingLandscape };
};
