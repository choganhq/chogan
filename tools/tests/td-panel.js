'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1301: tapping a tower opened a core modal; its scrim blurred the board and the gold count,
  // and the upgrade's longer range was only a number. The tower's panel now takes the tower
  // bar's place below the board, and the board shows the upgraded range as a dashed ring.
  function testTdTowerPanelInline() {
    head('Tower Defence: the tower panel replaces the tower bar, no modal (#1301)');
    const src = fs.readFileSync(path.join(ROOT, 'www/games/tower-defence/index.html'), 'utf8');
    const panel = (src.match(/function towerPanel\(t\) \{([\s\S]*?)\n  \}\n/) || [])[1] || '';
    ok(panel.length > 0, 'towerPanel found');
    ok(!/C\.ui\.modal\(/.test(panel), 'towerPanel opens no modal, so nothing covers the board or the gold');
    ok(/var deck = el\('div', \{ class: 'td-deck' \}, \[dock, tpanel\]\)/.test(src), 'the panel and the tower bar share one slot');
    ok(/\.td-deck > \* \{ grid-area: 1 \/ 1; \}/.test(src), 'both sit in the same grid cell, so the slot keeps its height and the board does not resize');
    ok(/el\('div', \{ class: 'ch-side' \}, \[top, deck, note, bottom\]\)/.test(src), 'the slot is in the side column where the tower bar was');
    const draw = (src.match(/\/\/ برد برج انتخاب‌شده([\s\S]*?)\/\/ پیش‌نمایش برد پیش از خرید/) || [])[1] || '';
    ok(draw.length > 0, 'the selected-range drawing found');
    ok(/E\.towerStats\(selected\.kind, selected\.level \+ 1\)/.test(draw) && /setLineDash/.test(draw),
      'the board draws the next level\'s range as a dashed ring');
  }
  return { testTdTowerPanelInline };
};
