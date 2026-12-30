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
      ['shatranj', 'chess,janggi,junglechess,shogi,sittuyin,xiangqi'], ['Shatranj', 'chess,janggi,junglechess,shogi,sittuyin,xiangqi'], ['minrob', 'minesweeper'], ['minroob', 'minesweeper'],
      ['takhte nard', 'backgammon'], ['takhtenard', 'backgammon'], ['nard', 'backgammon'], ['noghte bazi', 'dots'],
      ['jahesh', 'hop'], ['dooz', 'morris,tictactoe'], ['manch', 'ludo'], ['mar o pele', 'snakes'], ['shatranj chini', 'xiangqi'],
      // from the start of a word only: «pasur» is not inside تپه‌سوار
      ['pasur', 'pasur'], ['qqqzz', ''],
      // h is written or left out at will (راه, قله, تخته), x is خ, and «kh» may be a suffix's k+h
      ['rahbandan', 'gridlock'], ['rah bandan', 'gridlock'], ['gozargah', 'crossing'], ['takhtehnard', 'backgammon'],
      ['xamooshi', 'lights'], ['tankha', 'tanks'], ['se tayi', 'trio'], ['setayi', 'trio']
    ];
    const bad = cases.filter(([q, want]) => find(q) !== want).map(([q, want]) => q + ' → ' + (find(q) || 'nothing') + ' (want ' + (want || 'nothing') + ')');
    ok(!bad.length, 'Finglish queries find their game (' + cases.length + ' queries)' + (bad.length ? ': ' + bad.join('; ') : ''));
    ok(/(^|,)peak(,|$)/.test(find('gheleh')) && /(^|,)peak(,|$)/.test(find('ghole')), 'قله is found as gheleh and as ghole');
    // two consonants are too few to search inside names: «gz» matches a whole word (غاز, هگز) or the
    // start of a name (گذرگاه, #1355), never a later word that merely starts with گز
    const two = games.filter((g) => sb.m(g, 'gz')).map((g) => g.id).sort();
    ok(two.join() === 'crossing,goose,hex', 'a two-letter skeleton matches a whole word or the start of a name (gz → ' + two.join(',') + ')');
    ok(!/(^|,)backgammon(,|$)/.test(find('nr')), 'a short skeleton does not match inside a later word («nr» is not تخته‌نرد)');
  }
  // #1355: typing «shatranj» letter by letter, the game vanished at sh, sha and shat and came back
  // at shatr: a skeleton under three letters only matched whole words. The start of a name is enough.
  function testMenuFinglishPrefix() {
    head('Menu: a Finglish name is found while it is being typed (#1355)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const block = (/^  function fold\(s\) \{[\s\S]*?^  function gameMatches\(g, q\) \{[\s\S]*?^  \}$/m.exec(html) || [''])[0];
    ok(block.length > 0, 'the menu matcher is found');
    const sb = {};
    try { vm.runInNewContext(block + ';this.m = gameMatches; this.f = fold;', sb); } catch (e) { ok(false, 'the matcher runs: ' + e.message); return; }
    const games = T.games();
    ok(games.length > 0, 'games listed (' + games.length + ')');
    const steps = ['s', 'sh', 'sha', 'shat', 'shatr', 'shatra', 'shatran', 'shatranj'];
    const lost = steps.filter((q) => !sb.m(games.find((g) => g.id === 'chess'), q));
    ok(!lost.length, 'شطرنج stays in the list at every step of «shatranj»' + (lost.length ? ' (lost at ' + lost.join(', ') + ')' : ''));
    const sha = games.filter((g) => sb.m(g, 'sha')).map((g) => g.id).sort().join();
    ok(sha === 'chess,janggi,junglechess,sandpour,shelem,shogi,sittuyin,xiangqi', '«sha» finds the names that start with ش (' + sha + ')');
    // the same gap one letter before sh, ch, kh: «jahes» lost جهش until «jahesh»
    const half = [['jahes', 'hop'], ['khamoos', 'lights'], ['lolekes', 'pipes'], ['ajors', 'breakout'], ['ramzs', 'mastermind'], ['mik', 'peg']];
    const gone = half.filter(([q, id]) => !sb.m(games.find((g) => g.id === id), q)).map(([q, id]) => q + ' → ' + id);
    ok(!gone.length, 'a name typed up to the first letter of sh, ch or kh is still found' + (gone.length ? ' (lost: ' + gone.join(', ') + ')' : ''));
    // a one-letter start must be typed as a sound (sh, ch, kh); doubles and vowel+consonant
    // brought a dozen unrelated games on the first draft of this change
    // a name that holds the letters as written (Italian «Battaglia», «Allunaggio») is a real hit,
    // not Finglish noise; twelve languages made «ag» a plain substring of nine names (#1406).
    // Only the transliterated hits are counted, so their ceiling is what they really are: one.
    const plain = (g, q) => [g.id].concat(Object.values(g.name), ...Object.values(g.tags || {})).some((n) => sb.f(n).indexOf(sb.f(q)) >= 0);
    const noisy = ['gg', 'pp', 'dh', 'qq', 'ag', 'ug'].map((q) => [q, games.filter((g) => sb.m(g, q) && !plain(g, q)).length]).filter(([, n]) => n > 1);
    ok(!noisy.length, 'two letters that make one consonant do not pull in every name starting with it' + (noisy.length ? ' (' + noisy.map((x) => x.join(': ')).join(', ') + ')' : ''));
  }
  return { testMenuFinglish, testMenuFinglishPrefix };
};
