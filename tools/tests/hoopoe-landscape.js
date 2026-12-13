'use strict';
// #1597: on a landscape tablet Hoopoe drew its upright 270 x 420 sky as a phone-sized box
// between two bars. Beside the side column the sky now fills the slot at the slot's height,
// and the extra width shows only the course behind the bird: the bird keeps its distance to
// the right edge, so no screen sees a gate sooner than an upright phone does, best scores and
// the daily flight stay comparable, and turning the device mid-flight changes nothing ahead.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  function testHoopoeLandscape() {
    head('Hoopoe: a landscape sky that shows no more ahead (#1597)');
    const E = loadEngine('hoopoe', 'HoopoeEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/hoopoe/index.html'), 'utf8');
    const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
    ok(typeof E.frame === 'function', 'the engine says how a box shows the view (frame)');
    if (typeof E.frame !== 'function') return;
    const VW = E.VW, VH = E.VH, near = (a, b) => Math.abs(a - b) < 1e-9;

    // upright, and any box in the stacked layout: the old fit, scaled and centred
    const upright = [[390, 600], [270, 420], [800, 1100], [600, 500], [1280, 700], [390, 800], [800, 1280]];
    let same = 0, want = 0;
    upright.forEach(([W, H]) => [false, true].forEach((wide) => {
      const F = E.frame(W, H, wide), k = Math.min(W / VW, H / VH);
      if (wide && W / H > VW / VH) return;
      want++;
      if (near(F.k, k) && near(F.tx, (W - VW * k) / 2) && near(F.ty, (H - VH * k) / 2) && F.ox === 0 && F.vw === VW) same++;
    }));
    ok(want >= 6 && same === want, 'an upright or stacked box shows the view exactly as before (' + same + '/' + want + ' shapes)');
    let stacked = 0;
    upright.forEach(([W, H]) => { const F = E.frame(W, H, false); if (F.ox === 0 && near(F.k, Math.min(W / VW, H / VH))) stacked++; });
    ok(stacked === upright.length, 'without the landscape layout even a wide box keeps the upright view');

    // landscape: filled at the box's height, wider only behind the bird
    const wides = [[892, 715], [568, 302], [1500, 600], [1000, 900], [3000, 500]];
    let filled = 0, ahead = 0, capped = 0;
    wides.forEach(([W, H]) => {
      const F = E.frame(W, H, true);
      if (near(F.k, H / VH) && F.ty === 0 && F.ox > 0 && near(F.vw, VW + F.ox)) filled++;
      // the view's right edge, in pixels, is the upright frame's right edge
      const right = F.tx + VW * F.k, left = F.tx - F.ox * F.k;
      if (near(right - left, F.vw * F.k) && near(left, W - right) && (VW - E.BX) * F.k <= W) ahead++;
      if (F.vw <= VH * E.WIDE_MAX + 1e-9 && (W / H > E.WIDE_MAX || near(F.vw * F.k, W))) capped++;
    });
    ok(filled === wides.length, 'a landscape box is filled at its height, the view widened behind the frame (' + filled + '/' + wides.length + ')');
    ok(ahead === wides.length, 'the bird keeps the same ' + (VW - E.BX) + ' units to the right edge on every landscape box');
    ok(capped === wides.length, 'a very wide box stops at ' + E.WIDE_MAX + ' heights of view and centres it');

    // the gates the bird sees ahead are the same, wide or not; behind it, more are shown
    let sameAhead = 0, moreBehind = 0, tries = 0;
    for (let sd = 1; sd <= 20; sd++) {
      const S = E.fromSeed(sd * 31);
      for (let n = 0; n < 900 && !S.over; n++) {
        let i = Math.max(0, S.score - 1);
        while (S.gates[i].x + E.GW - S.x < E.BX - E.R) i++;
        if (S.y > S.gates[i].c + 12 && S.vy >= 0) E.flap(S);
        E.step(S);
        if (n % 90) continue;
        tries++;
        const a = E.near(S), b = E.near(S, 560);
        const fwd = (L) => JSON.stringify(L.filter((t) => t.x > E.BX));
        if (fwd(a) === fwd(b)) sameAhead++;
        if (b.length >= a.length && b.every((t) => t.x + E.GW > -10 - 560) && a.every((t) => b.some((u) => u.i === t.i && u.x === t.x))) moreBehind++;
      }
    }
    ok(tries > 100 && sameAhead === tries, 'the gates ahead of the bird are the same in both views (' + sameAhead + '/' + tries + ')');
    ok(moreBehind === tries, 'the wide view adds the passed gates behind the bird and drops none');
    const S = E.fromSeed(3); S.x = E.FIRST + 4 * E.SPACING; S.score = 5; E.ensure(S, 12);
    ok(E.near(S).length < E.near(S, 560).length, 'far behind the bird the wide view still finds passed gates');

    // the page: the landscape layout tells the drawing, in both CSS paths
    const cq = (css.match(/@container game \(min-aspect-ratio: 5 \/ 4\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
    ok(/\.hd-wrap > \.ch-fit\s*\{\s*--fit-ar:\s*2;/.test(cq) && /\.ch-fit > \.hd-box\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*--hd-wide:\s*1;/.test(cq),
      'beside the side column the slot is wide and the box fills it, marked --hd-wide');
    ok(/\.ch-nocq \.ch-gamemain\.ch-wide \.hd-wrap > \.ch-fit\s*\{\s*--fit-ar:\s*2;/.test(css) && /\.ch-nocq \.ch-gamemain\.ch-wide \.ch-fit > \.hd-box\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*--hd-wide:\s*1;/.test(css),
      'WebViews without container queries get the same wide sky (#610)');
    ok(/E\.frame\(W, H, getComputedStyle\(box\)\.getPropertyValue\('--hd-wide'\)\.trim\(\) === '1'\)/.test(html), 'the drawing reads the layout from the box');
    ok(/function paintShare[\s\S]*?scene\(g, P, 0\);/.test(html), 'the share card keeps the upright picture');
    ok(/E\.near\(S, ox\)/.test(html), 'the towers drawn include the ones behind the bird in a wide view');
  }
  return { testHoopoeLandscape };
};
