'use strict';
// #1424: on a phone, Pool's player card line "Listradas · Bolas restantes: 7" was wider than
// the card, and the single ellipsis cut off the count, the part a player reads it for. A
// Playwright run at 360 and 390 px found it cut in 21 of 48 language/width cases (pt, ru, fr,
// es, it, de, pl, ar). The count now sits in its own span: the group name, which the chip ball
// beside it already shows, gives way first, and at 320 px, where even "Bolas restantes: 7" is
// too wide, the count wraps to a second line instead of being cut (min-width stays auto, so
// no word of it is ever clipped).
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testPoolCards() {
    head('Pool: the balls-left count on a player card is never cut (#1424)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/eightball/index.html'), 'utf8');
    ok(/el\('span', \{ class: 'eb-player__left', text: [^\n]*C\.t\('ballsLeft'/.test(html),
      'the count is rendered in its own eb-player__left span');
    const left = (html.match(/\.eb-player__left \{([^}]*)\}/) || [])[1] || '';
    ok(/flex: none; max-width: 100%; box-sizing: border-box;[^}]*white-space: normal;/.test(left) && !/min-width: 0|overflow: hidden|text-overflow/.test(left),
      'the count wraps when it must, and no part of it is ever clipped');
    ok(/\.eb-player__grp \{ flex: 0 1 auto; min-width: 0;[^}]*text-overflow: ellipsis;/.test(html),
      'the group name gives way first, with an ellipsis');
    ok(/\.eb-player__sub--split \{ display: flex;/.test(html), 'the split line lays the two parts out side by side');
    ok(!/gname\(g\) \+ ' · ' \+ C\.t\('ballsLeft'/.test(html), 'no line joins the group and the count into one cut-able string');
  }
  return { testPoolCards };
};
