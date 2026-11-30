'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1330: Esc in the menu search also puts the category and players filters back to All,
  // in the saved settings and in the chips that show them
  function testMenuEscResetsFilters() {
    head('Menu: Esc in the search resets the filters (#1330)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    // the reset lives in one function since #1354, shared by the search field and the page
    const h = (/escReset = function \(\) \{([\s\S]*?)\n    \};/.exec(html) || [])[1] || '';
    ok(h.length > 0, 'the games list has one Esc reset');
    ok(/searchIn\.value \|\| cat !== 'all' \|\| people !== 'all'/.test(h) && /return false;/.test(h), 'Esc acts when either filter is set, even with no text');
    ok(/cat = people = C\.state\.settings\.gameCat = C\.state\.settings\.gamePeople = 'all'/.test(h) && /C\.store\.set\('settings'/.test(h), 'Esc sets both filters to all and saves them');
    ok(/\[chips, pchips\]\.forEach/.test(h) && /aria-selected', i === 0/.test(h), 'Esc selects the first chip (All) in both rows');
    ok(/\['all'\]\.concat\(CATS\)/.test(html) && /var PEOPLE = \['all',/.test(html), 'All is the first chip of both rows');
    const field = (/searchIn\.addEventListener\('keydown', function \(e\) \{([\s\S]*?)\n    \}\);/.exec(html) || [])[1] || '';
    ok(/e\.key === 'Escape' && escReset\(\)/.test(field), 'Esc in the search field runs the reset');
  }
  // #1354: with the focus on a chip, a card or nothing, Esc did nothing; only the search field
  // listened. The page's own key handler now runs the same reset.
  function testMenuEscAnywhere() {
    head('Menu: Esc resets the search and filters from anywhere (#1354)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const doc = (/document\.addEventListener\('keydown', function \(e\) \{\n    if \(isFindKey\(e\)([\s\S]*?)\n  \}\);/.exec(html) || [])[1] || '';
    ok(doc.length > 0, 'the page has its own key handler');
    const esc = doc.indexOf("e.key === 'Escape' && escReset");
    ok(esc > 0, 'the page handler runs the reset on Esc');
    ok(esc > doc.indexOf('covered())) return;'), 'not while a dialog covers the menu');
    ok(/var typing = [^;]*isContentEditable[^;]*TEXTAREA\|SELECT[^;]*checkbox\|radio\|range[^;]*;/.test(doc) && /e\.key === 'Escape' && escReset && !typing/.test(doc),
      'a field you type in keeps its own Esc; a checkbox, slider or button does not block it');
    ok(/document\.activeElement === document\.body\) escFocus\(\)/.test(doc.slice(esc)) && /escFocus = function \(\) \{ if \(searchIn\.isConnected\) searchIn\.focus\(/.test(html),
      'when the redrawn list drops the focused card, the keyboard lands in the search field');
    ok(/if \(!searchIn\.isConnected/.test(html), 'once the games list is gone (another tab), Esc does nothing');
  }
  return { testMenuEscResetsFilters, testMenuEscAnywhere };
};
