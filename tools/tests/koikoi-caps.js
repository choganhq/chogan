'use strict';
// Koi-Koi's captured piles were 18-20px cards on a phone, too small to read (#1352):
// the piles grow with the board, and a tap opens one side's captures at full size.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testKoiKoiCaps() {
    head('Koi-Koi: captured cards can be read (#1352)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/koikoi/index.html'), 'utf8');
    // the portrait pile size: a floor of 26px (it was 18px on a 360px phone), height-bound on short screens
    const kw = html.match(/\.kk-wrap \{ --cw: [^;]+; --tw: [^;]+; --kw: clamp\((\d+)px, ([^;]+), (\d+)px\);/);
    ok(!!kw && +kw[1] >= 26, 'portrait piles are at least 26px wide (' + (kw ? kw[1] : 'none') + ')');
    ok(!!kw && /100cqh/.test(kw[2]), 'portrait piles shrink on a short screen, so the hand stays on it');
    // the first draft reserved 560px for bigger piles and shrank the desktop hand from 84px to 70px
    ok(/\.kk-wrap \{ --cw: clamp\(40px, min\(11\.5cqw, \(100cqh - 400px\) \/ 2\.2\), 84px\);/.test(html) && !!kw && +kw[3] <= 32, 'the hand keeps its size: piles stop at 32px, as on a desktop before');
    // a tap or Enter opens the captures at full size, with a close button
    const fn = html.match(/function showCaps\(p\) \{[\s\S]*?\n  \}/);
    ok(!!fn, 'a function shows one side\'s captured cards');
    ok(!!fn && /closeButton: true/.test(fn[0]) && /C\.t\('capsTitle'/.test(fn[0]), 'they open in a window with a title and a close button');
    ok(!!fn && /M\.G\.caps\[p\]/.test(fn[0]) && /madeLine\(p\)/.test(fn[0]), 'the window lists that side\'s cards by rank and what they make');
    ok(/addEventListener\('click', function \(\) \{ showCaps\(p\); \}\)/.test(html) && /e\.key === 'Enter' \|\| e\.key === ' '/.test(html), 'a tap, Enter or Space opens it');
    ok(/caps\.setAttribute\('aria-label', C\.t\('capsShow'\)\)/.test(html), 'the piles are named for a screen reader');
    const langs = html.match(/\n {6}[a-z]{2}: \{\n/g) || [];
    const labelled = (html.match(/capsTitle: '[^']*\{who\}[^']*', capsShow: '[^']+'/g) || []).length;
    ok(langs.length >= 11 && labelled === langs.length, 'the labels exist in every language (' + labelled + ' of ' + langs.length + ')');
  }
  return { testKoiKoiCaps };
};
