'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  const page = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
  // the narrowest side column of the core's wide layout
  const sideMin = () => +((fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').match(/--side-w: clamp\((\d+)px/) || [])[1]);

  // #1632: at 844x390 the side column is 240px wide and about 300px tall. Start wave wrapped
  // onto its own line and ended below the fold.
  function testTdShortSideColumn() {
    head('Tower Defence: Start wave stays above the fold on a short landscape screen (#1632)');
    const src = page('tower-defence');
    const block = (src.match(/@container game \(min-aspect-ratio: 5 \/ 4\) and \(max-height: 420px\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
    ok(block.length > 0, 'a rule for the short side column');
    ok(/\.td-bottom > \.ch-btn--primary \{ flex: 1; min-width: 0; \}/.test(block), 'Start wave takes the room left beside Auto and speed instead of a line of its own');
    ok(/\.td-bottom > \.ch-btn \{ padding-inline: var\(--s-2\); \}/.test(block), 'the three buttons are narrow enough to share the line');
    ok(/\.ch-nocq \.ch-gamemain\.ch-wide \.td-bottom > \.ch-btn--primary \{ flex: 1;/.test(src), 'the same where container queries are missing');
  }

  // #1632: two pills side by side in the 240px column left each name 45px: "Play…"
  function testAirHockeyNamesInSideColumn() {
    head('Air Hockey: the player pills do not cut the names in a narrow side column (#1632)');
    const src = page('airhockey');
    const basis = +((src.match(/\.ah-player \{ flex: 1 1 (\d+)px;/) || [])[1]);
    ok(sideMin() > 0, 'the core\'s narrowest side column found');
    ok(/\.ah-players \{ flex-wrap: wrap; \}/.test(src), 'the pills may wrap');
    ok(basis > 0 && basis * 2 + 8 > sideMin(), 'two pills do not fit side by side in the narrowest column (' + basis + 'px each in ' + sideMin() + 'px)');
  }

  return { testTdShortSideColumn, testAirHockeyNamesInSideColumn };
};
