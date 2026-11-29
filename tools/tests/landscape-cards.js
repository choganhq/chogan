// Beside the board the column is 240px on a landscape phone: two cards side by side cut
// "Spieler 1", and Dots' settings pushed players 3 and 4 off screen (#1343).
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testLandscapeCards() {
    head('Ludo, Dots and Boxes: player cards in the side column');
    const css = (g) => fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
    const wide = (src) => (src.match(/@container game \(min-aspect-ratio: 5 \/ 4\) \{[\s\S]*?\n {2}\}/g) || []).join('\n');
    const dots = css('dots'), ludo = css('ludo');
    ok(/\.lu-players:not\(\.lu-players--many\) \{ grid-auto-flow: row; \}/.test(wide(ludo)), 'ludo: two players get a row each');
    ok(/\.ch-nocq \.ch-gamemain\.ch-wide \.lu-players:not\(\.lu-players--many\)/.test(ludo), 'ludo: the same without container queries');
    ok(/\.dt-players:not\(\.dt-players--many\) \{ flex-direction: column; \}/.test(wide(dots)), 'dots: two players get a row each');
    ok(/\.ch-split \.dt-players \{ order: -1; \}/.test(wide(dots)), 'dots: cards come before the settings');
    ok(/\.ch-nocq \.ch-gamemain\.ch-wide \.ch-split \.dt-players \{ order: -1; \}/.test(dots), 'dots: the same order without container queries');
  }
  return { testLandscapeCards };
};
