'use strict';
// #1556: Pairs kept a light-grey card face in the dark theme because its dark symbols (black bolt,
// navy moon, brown plus) vanished on a dark face. Symbol colours now come from --pr-cN, and the dark
// theme lightens them, so the face can be dark.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function lum(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function testPairsDark() {
    head('Pairs: a dark card face with symbols that stay readable (#1556)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/pairs/index.html'), 'utf8');
    const block = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    ok(!!block, 'the dark theme block is found');
    if (!block) return;
    const face = (block[1].match(/--pr-face:\s*(#[0-9A-Fa-f]{6})/) || [])[1];
    ok(!!face && lum(face) < 0.05, 'the dark card face is dark (' + face + ')');
    if (!face) return;
    let n = 0, worst = 99;
    for (let i = 0; i < 18; i++) {
      const c = (block[1].match(new RegExp('--pr-c' + i + ':\\s*(#[0-9A-Fa-f]{6})')) || [])[1];
      ok(!!c, 'dark colour --pr-c' + i + ' is set');
      if (c) { n++; worst = Math.min(worst, contrast(c, face)); }
    }
    ok(n === 18, 'all 18 symbols have a dark colour (' + n + ')');
    ok(worst >= 4.5, 'every symbol has contrast 4.5:1 or more on the dark face (worst ' + worst.toFixed(2) + ')');
    const media = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    ok(!!media && media[1].includes('--pr-c13:') && media[1].includes(face), 'the automatic dark theme has the same face and colours');
    const art = html.slice(html.indexOf('var ART = ['), html.indexOf('function artSvg'));
    ok(!/#FBF6EC/.test(art), 'no symbol hard-codes the light face colour (the leaf vein and the fish eye take the face)');
    ok(/var\(--pr-c' \+ sym \+ '\)/.test(html), 'cards are painted from --pr-cN');
  }
  return { testPairsDark };
};
