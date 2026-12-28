'use strict';
// Pool's player card put "Group · N balls left" on one nowrap, ellipsised line, so in Portuguese
// («Listradas · Bolas restantes: 7»), Russian and others the number was the part cut off (#1424).
// The group name and the count are now separate spans; only the name may shrink.
module.exports = function (T) {
  const { ok, fs, path, ROOT } = T;
  function testPoolRemaining() {
    const src = fs.readFileSync(path.join(ROOT, 'www/games/eightball/index.html'), 'utf8');
    const sub = src.match(/\.eb-player__sub \{[^}]*\}/);
    ok(!!sub, 'pool: the player card has a sub-line rule');
    ok(sub && !/white-space:\s*nowrap/.test(sub[0]) && /flex-wrap:\s*wrap/.test(sub[0]),
      'pool: the sub-line wraps instead of cutting its end');
    ok(/\.eb-player__grp \{[^}]*text-overflow:\s*ellipsis/.test(src), 'pool: only the group name may be ellipsised');
    ok(!/\.eb-player__cnt \{[^}]*(text-overflow|overflow:\s*hidden)/.test(src), 'pool: the count is never ellipsised');
    ok(/class: i \|\| nine\(\) \? 'eb-player__cnt' : 'eb-player__grp'/.test(src), 'pool: the card draws the name and the count as separate spans');
  }
  return { testPoolRemaining };
};
