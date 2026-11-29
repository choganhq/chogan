'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1325: the keyboard cursor was a 3px outline in the game's slate accent, which reads at
  // under 2:1 on the brown dark squares, so a player moving with the arrows lost it.
  // Every square colour needs a cursor ring colour at 3:1 or more (WCAG non-text contrast).
  function lum(hex) {
    const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function testChessCursor() {
    head('Chess: the keyboard cursor shows on light and dark squares (#1325)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/chess/index.html'), 'utf8');
    const vars = {};
    for (const m of html.matchAll(/--(cs-[a-z]+|game):\s*(#[0-9A-Fa-f]{6})/g)) vars[m[1]] = m[2];
    const g = T.games().find((x) => x.id === 'chess');
    ok(!!g, 'chess is in games.json');
    if (g) vars.game = g.color;
    const squares = [vars['cs-light'], vars['cs-dark']];
    ok(squares.every(Boolean), 'both square colours are found (' + squares.join(', ') + ')');
    const rules = [...html.matchAll(/\.cs-sq--cur[^{]*\{([^}]*)\}/g)].map((m) => m[1]).join(';');
    ok(rules.length > 0, 'there is a cursor rule');
    const rings = [...rules.matchAll(/(#[0-9A-Fa-f]{6})|var\(--([a-z-]+)\)/g)].map((m) => m[1] || vars[m[2]]).filter(Boolean);
    ok(rings.length > 0, 'the cursor rule names at least one colour (' + rings.join(', ') + ')');
    for (const sq of squares.filter(Boolean)) {
      const best = rings.length ? Math.max(...rings.map((r) => contrast(r, sq))) : 0;
      ok(best >= 3, 'a cursor ring reads at 3:1 or more on ' + sq + ' (best ' + best.toFixed(2) + ':1)');
    }
  }
  return { testChessCursor };
};
