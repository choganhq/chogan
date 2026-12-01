'use strict';
// #1424: on a phone, Pool's player card line "Listradas · Bolas restantes: 7" was wider than
// the card, and the single ellipsis cut off the count, the part a player reads it for. A
// Playwright run at 360 and 390 px found it cut in 21 of 48 language/width cases (pt, ru, fr,
// es, it, de, pl, ar). The count now sits in its own span that never shrinks; only the group
// name, which the chip ball beside it already shows, may be shortened.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testPoolCards() {
    head('Pool: the balls-left count on a player card is never cut (#1424)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/eightball/index.html'), 'utf8');
    ok(/el\('span', \{ class: 'eb-player__left', text: [^\n]*C\.t\('ballsLeft'/.test(html),
      'the count is rendered in its own eb-player__left span');
    ok(/\.eb-player__left \{ flex: none; \}/.test(html), 'the count span never shrinks');
    ok(/\.eb-player__grp \{[^}]*min-width: 0;[^}]*text-overflow: ellipsis;/.test(html),
      'only the group name may shrink, with an ellipsis');
    ok(/\.eb-player__sub--split \{ display: flex;/.test(html), 'the split line lays the two parts out side by side');
    ok(!/gname\(g\) \+ ' · ' \+ C\.t\('ballsLeft'/.test(html), 'no line joins the group and the count into one cut-able string');
  }
  return { testPoolCards };
};
