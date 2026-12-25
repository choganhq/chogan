// #1924: Wire Up win text per pack, Carrot Code singular and one merged help text, and the clipped first row.
// Each check fails on the page before the change.
'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  const read = (g) => fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
  const wu = read('wireup'), cc = read('carrotcode');
  const getter = (html) => {
    const block = (l) => (html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')) || [])[1] || '';
    return (l, k) => { const m = block(l).match(new RegExp('\\b' + k + ": (?:'((?:[^'\\\\]|\\\\.)*)'|\"((?:[^\"\\\\]|\\\\.)*)\")")); return m ? (m[1] !== undefined ? m[1] : m[2]) : null; };
  };

  function testPolish1924WireUp() {
    head('Wire Up (#1924): the blink and voltage packs have their own win text');
    const get = getter(wu);
    ok(LOCALE_CODES.length === 14, 'fourteen languages are checked');
    const bad = [];
    LOCALE_CODES.forEach((l) => ['wuPassTime', 'wuPassVolt'].forEach((k) => { const v = get(l, k); if (!v || !v.trim() || v === get(l, 'wuPass')) bad.push(l + ':' + k); }));
    ok(bad.length === 0, 'both texts exist in every language and differ from the logic-level text' + (bad.length ? ' (' + bad.slice(0, 5).join(', ') + ')' : ''));
    ok(get('en', 'wuPassTime') === 'The LED blinks as wanted!' && get('en', 'wuPassVolt') === 'The reading hits the goal!', 'the English texts name the LED and the reading');
    ok(/C\.t\(pk === 1 \? 'wuPassTime' : pk === 2 \? 'wuPassVolt' : 'wuPass'\)/.test(wu), 'the win dialog picks the text by pack: logic, blink, voltage');
  }

  function testPolish1924Carrot() {
    head('Carrot Code (#1924): one carrot left reads correctly, one merged help text');
    const get = getter(cc);
    const bad = [];
    LOCALE_CODES.forEach((l) => { const v = get(l, 'bsLeft1'); if (!v || !v.trim() || /\d|\{n\}/.test(v) || v === get(l, 'bsLeftC')) bad.push(l); });
    ok(bad.length === 0, 'a singular text exists in every language, without a digit or a count' + (bad.length ? ' (' + bad.join(', ') + ')' : ''));
    ok(get('en', 'bsLeft1') === 'Garden not cleared, one carrot left.', 'English says one carrot');
    ok(/res\.left === 1 \? C\.t\('bsLeft1'\)/.test(cc), 'a run that leaves one carrot uses the singular text');
    ok(!/bsRules2/.test(cc), 'the second help paragraph and its key are gone');
    const old = [];
    LOCALE_CODES.forEach((l) => { const v = get(l, 'bsRules'); if (!v || v.indexOf(get(l, 'bsReplace')) < 0 || v.indexOf(get(l, 'bsMove')) < 0 || v.indexOf('×') < 0) old.push(l); });
    ok(old.length === 0, 'the one help text names Replace, Move and the × button in every language' + (old.length ? ' (' + old.join(', ') + ')' : ''));
    ok(LOCALE_CODES.every((l) => get(l, 'bsRules').length < 900), 'the merged help stays short');
    ok(/\.cc-script \{[^}]*position: relative/.test(cc), 'the script panel is positioned, so a row\'s offsetTop is measured from the panel and the open line is not scrolled half out of view');
  }

  return { testPolish1924WireUp, testPolish1924Carrot };
};
