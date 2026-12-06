'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // The selected tab's pill sat 4px from the bar at the top and bottom but 8px at the
  // sides, so the sides looked twice as wide (#1504).
  function testNavGap() {
    head('Bottom menu: the highlight gap is the same on every side (#1504)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const bar = (css.match(/\n\.ch-nav \{[^}]*\}/) || [''])[0];
    const item = (css.match(/\n\.ch-nav__item \{[^}]*\}/) || [''])[0];
    ok(bar.length > 0 && item.length > 0, 'the core has .ch-nav and .ch-nav__item rules');
    ok(/\n\s*padding: 4px;/.test(bar), 'the bar pads 4px on all four sides');
    const r = (re, s) => Number((s.match(re) || [0, NaN])[1]);
    // inner radius = outer radius - border - gap, so the curves are concentric
    ok(r(/border-radius: (\d+)px/, item) === r(/border-radius: (\d+)px/, bar) - 1 - 4, 'the pill radius is the bar radius minus border and gap');
  }
  return { testNavGap };
};
