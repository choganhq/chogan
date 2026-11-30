'use strict';
// The menu showed "1 wins" and "played 1 times" (#1353): a count of one takes each
// language's singular, in every language so the English fallback never shows.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testMenuSingular() {
    head('Menu: a count of one is singular (#1353)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const blocks = html.split(/\n {4}(?=[a-z]{2}: \{\n)/).slice(1).filter((b) => /winsN: '/.test(b));
    ok(blocks.length >= 11, 'the menu has a string table per language (' + blocks.length + ')');
    for (const key of ['winsOne', 'solvedOne', 'clearedOne', 'playedOnce']) {
      const have = blocks.filter((b) => new RegExp(key + ": '[^']+'").test(b)).length;
      ok(blocks.length >= 11 && have === blocks.length, key + ' exists in every language (' + have + ' of ' + blocks.length + ')');
    }
    const en = blocks.find((b) => b.startsWith('en:')) || '';
    const val = (k) => (en.match(new RegExp(k + ": '([^']*)'")) || [])[1];
    ok(val('winsOne') === '{n} win' && val('playedOnce') === 'played once', 'English reads "1 win" and "played once"');
    const fn = html.match(/function countT\(many, one, n\) \{([^\n]+)\}/);
    ok(!!fn && /n === 1 \? one : many/.test(fn[1]), 'one picks the singular, any other count the plural');
    ok(!/C\.t\('(winsN|solvedN|clearedN|playedTimes)'/.test(html), 'no count is shown without the singular check');
    ok((html.match(/countT\('(winsN|solvedN|clearedN|playedTimes)', '(winsOne|solvedOne|clearedOne|playedOnce)'/g) || []).length === 4, 'all four counts go through it');
  }
  return { testMenuSingular };
};
