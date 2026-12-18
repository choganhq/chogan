'use strict';
// #1671: an optional thin bar above the games, off by default.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  function testSlimBar() {
    head('Slim top bar setting (#1671)');
    const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
    const core = read('www/lib/chogan.js'), menu = read('www/index.html'), css = read('www/lib/chogan.css').replace(/\/\*[\s\S]*?\*\//g, '');
    ok(/slimBar: false,/.test(core), 'the setting is off for everyone by default');
    ok(/Chogan\.applySlimBar = function[\s\S]*?data-slimbar/.test(core) && /Chogan\.applyPattern\(\);\s*Chogan\.applySlimBar\(\);/.test(core), 'the core applies it at boot');
    ok(/label: C\.t\('slimBar'\)[^\n]*s\.slimBar = v[^\n]*C\.applySlimBar\(\)/.test(menu), 'the Profile has a switch that applies it at once');
    ok(Array.isArray(LOCALE_CODES) && LOCALE_CODES.length >= 14, 'the language list was read');
    ok((menu.match(/\n\s+slimBar: '[^']+',/g) || []).length === LOCALE_CODES.length, 'the label exists in every language (' + LOCALE_CODES.length + ')');
    const rule = (css.match(/html\[data-slimbar\] \.ch-gamebar \{([^}]*)\}/) || [])[1] || '';
    ok(/padding-top: calc\(2px \+ var\(--safe-t\)\)/.test(rule) && /padding-bottom: 2px/.test(rule), 'the slim bar keeps the safe-area inset and trims the padding');
    ok(/html\[data-slimbar\] \.ch-gamebar__title \{[^}]*color: transparent/.test(css), 'the title stays as the bar spring, only its text hides');
    ok(!/html\[data-slimbar\][^{]*\{[^}]*(display: none|height: \d+px)/.test(css), 'no button is hidden or shrunk');
  }
  return { testSlimBar };
};
