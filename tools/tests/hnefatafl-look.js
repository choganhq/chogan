'use strict';
// #1630 play-test: the side dot on a player's card must read as that side's piece
module.exports = function (T) {
  const { ok, head, fs, path } = T;

  function testHnefataflDot() {
    head('Hnefatafl: the side dots (#1630)');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/hnefatafl/index.html'), 'utf8');
    const rule = (html.match(/\.hn-player__dot \{([^}]*)\}/) || [])[1] || '';
    const dark = (html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/) || [])[1] || '';
    const tok = (name) => (dark.match(new RegExp('--hn-' + name + ': (#[0-9A-Fa-f]{6})')) || [])[1];
    const lum = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255)
      .map((c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
      .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    ok(!!rule && !!tok('p1') && !!tok('cell'), 'the dot rule and the dark theme tokens are found');
    // the near-black dark piece on the near-black card was an empty ring; on a patch of board
    // it stands out as it does on the board itself
    ok(/box-shadow: 0 0 0 \dpx var\(--hn-cell\)/.test(rule), 'the dot sits on a ring of board colour');
    ok(!!tok('p1') && ratio(tok('p1'), tok('cell')) >= 2, 'the dark piece stands apart from the board in the dark theme (' + (tok('p1') && ratio(tok('p1'), tok('cell')).toFixed(2)) + ':1)');
  }
  return { testHnefataflDot };
};
