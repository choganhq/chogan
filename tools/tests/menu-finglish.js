'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1326: on a desktop whose keyboard won't switch to Persian, a player typed «shatranj» and
  // found nothing. The menu search reads Persian names written in Latin letters.
  function testMenuFinglish() {
    head('Menu: search Persian names typed in Latin letters (#1326)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const block = (/^  function fold\(s\) \{[\s\S]*?^  function gameMatches\(g, q\) \{[\s\S]*?^  \}$/m.exec(html) || [''])[0];
    ok(block.length > 0, 'the menu matcher is found');
    const sb = {};
    try { vm.runInNewContext(block + ';this.m = gameMatches;', sb); } catch (e) { ok(false, 'the matcher runs: ' + e.message); return; }
    const games = T.games();
    ok(games.length > 0, 'games listed (' + games.length + ')');
    const find = (q) => games.filter((g) => sb.m(g, q)).map((g) => g.id).sort().join(',');
    const cases = [
      ['shatranj', 'chess,shogi,xiangqi'], ['Shatranj', 'chess,shogi,xiangqi'], ['minrob', 'minesweeper'], ['minroob', 'minesweeper'],
      ['takhte nard', 'backgammon'], ['takhtenard', 'backgammon'], ['nard', 'backgammon'], ['noghte bazi', 'dots'],
      ['jahesh', 'hop'], ['dooz', 'morris'], ['manch', 'ludo'], ['mar o pele', 'snakes'], ['shatranj chini', 'xiangqi'],
      // from the start of a word only: «pasur» is not inside تپه‌سوار
      ['pasur', 'pasur'], ['qqqzz', ''],
      // h is written or left out at will (راه, قله, تخته), x is خ, and «kh» may be a suffix's k+h
      ['rahbandan', 'gridlock'], ['rah bandan', 'gridlock'], ['gozargah', 'crossing'], ['takhtehnard', 'backgammon'],
      ['xamooshi', 'lights'], ['tankha', 'tanks'], ['se tayi', 'trio'], ['setayi', 'trio']
    ];
    const bad = cases.filter(([q, want]) => find(q) !== want).map(([q, want]) => q + ' → ' + (find(q) || 'nothing') + ' (want ' + (want || 'nothing') + ')');
    ok(!bad.length, 'Finglish queries find their game (' + cases.length + ' queries)' + (bad.length ? ': ' + bad.join('; ') : ''));
    ok(/(^|,)peak(,|$)/.test(find('gheleh')) && /(^|,)peak(,|$)/.test(find('ghole')), 'قله is found as gheleh and as ghole');
    // two consonants are too few to search inside names: «gz» must not pull in every word that starts with گز
    const two = games.filter((g) => sb.m(g, 'gz')).map((g) => g.id).sort();
    ok(two.join() === 'goose,hex', 'a two-letter skeleton matches only the rest of a name from a word on (gz → ' + two.join(',') + ')');
  }
  return { testMenuFinglish };
};
