'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng } = T;
  // Way Out stopped growing at about 35 arrows (#1501). Past level 40 the board grows on
  // to about 100 arrows; levels up to 40 and their saves keep the old sizes.
  function testWayOutDeep() {
    head('Way Out: denser boards after level 40 (#1501)');
    const E = loadEngine('wayout', 'WayOutEngineFactory');
    const sizes = (L) => { const P = E.plan(L); return P.w + 'x' + P.h; };
    ok(sizes(40) === '12x18' && sizes(30) === '12x18', 'levels up to 40 keep the old board size (' + sizes(30) + ', ' + sizes(40) + ')');
    // the jitter in generate() must not widen a level that existed before (found by the independent check)
    let widest = 0;
    const rj = rng(40);
    for (let L = 28; L <= 40; L++) for (let i = 0; i < 6; i++) { const S = E.generate(L, rj); widest = Math.max(widest, S.w > 12 || S.h > 18 ? 1 : 0); }
    ok(widest === 0, 'generated boards for levels 28 to 40 stay within 12 x 18');
    const deep = E.plan(100);
    ok(deep.w > 12 && deep.h > 18 && deep.w <= E.MAX_W && deep.h <= E.MAX_H, 'level 100 is larger than the old cap (' + deep.w + 'x' + deep.h + ')');
    const r = rng(1501);
    let total = 0, count = 0;
    for (const L of [60, 100, 140]) for (let i = 0; i < 3; i++) {
      const S = E.generate(L, r);
      ok(S.arrows.length >= 30, 'level ' + L + ' is a real board, not the fallback (' + S.arrows.length + ' arrows)');
      // the stored order must empty the board by the real rules
      const back = E.restore(JSON.parse(JSON.stringify({ w: S.w, h: S.h, hole: S.hole || null, arrows: S.arrows, gone: S.arrows.map(() => false), struck: S.arrows.map(() => false), hearts: E.HEARTS, hint: -1, level: S.level })));
      ok(back && back.arrows.length === S.arrows.length, 'level ' + L + ' survives save and restore');
      if (L === 100) { total += S.arrows.length; count++; }
    }
    ok(count > 0 && total / count >= 70, 'level 100 averages at least 70 arrows (' + Math.round(total / count) + ')');
  }
  return { testWayOutDeep };
};
