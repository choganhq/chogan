'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1301: a tower's upgrade panel was a modal that blurred the board, the gold count and
  // the range it was selling. It now takes the tower bar's place and the board stays in view.
  function testTdTowerPanelInline() {
    head('Tower Defence: the tower panel sits in the tower bar\'s slot, not in a modal (#1301)');
    const src = fs.readFileSync(path.join(ROOT, 'www/games/tower-defence/index.html'), 'utf8');
    const panel = (src.match(/function towerPanel\(t\) \{([\s\S]*?)\n  \}\n/) || [])[1] || '';
    ok(panel.length > 0, 'towerPanel found');
    ok(!/C\.ui\.modal\(/.test(panel), 'towerPanel opens no modal');
    ok(/slot\.classList\.add\('td-slot--tower'\)/.test(panel), 'towerPanel shows itself in the tower bar\'s slot');
    ok(/var slot = el\('div', \{ class: 'td-slot' \}, \[dock, note, tp\]\)/.test(src), 'the bar, its note line and the panel share one slot');
    // the slot keeps the bar's height, so the board does not move between two taps
    ok(/\.td-tp \{\s*position: absolute; top: 0; right: 0; bottom: 0; left: 0;/.test(src), 'the panel lies over the bar instead of growing the side');
    ok(/\.td-slot--tower \.td-dock, \.td-slot--tower \.td-note \{ visibility: hidden; \}/.test(src), 'the hidden bar and note keep their room');
    ok(/nst = E\.towerStats\(selected\.kind, selected\.level \+ 1\)/.test(src), 'the board draws the range after the upgrade');
    ok(/else \{ closePanel\(\); notEnough\(up\); \}/.test(panel), 'a refused upgrade closes the panel so the note line under it can show why');
    ok(/E\.upgrade\(S, t\)\) \{[^\n]*towerPanel\(t\); \}/.test(panel), 'the panel stays open after an upgrade');
  }
  return { testTdTowerPanelInline };
};
