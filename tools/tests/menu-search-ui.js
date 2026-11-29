'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1327: while a search is on, the category and players chips are hidden, not faded
  function testMenuSearchHidesFilters() {
    head('Menu: a search hides the filter chips (#1327)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok(/chips\.classList\.toggle\('ch-cats--off', !!fold\(query\)\)/.test(html) && /pchips\.classList\.toggle\('ch-cats--off', !!fold\(query\)\)/.test(html),
      'both chip rows take ch-cats--off while a search is on');
    // .ch-seg--wrap sets display: flex later in the file, so one class would lose to it
    const rule = /(^|\n)\.ch-seg\.ch-cats--off \{([^}]*)\}/.exec(css);
    ok(!!rule && /display:\s*none/.test(rule[2]), 'ch-cats--off hides the chips with a two-class rule (' + (rule ? rule[2].trim() : 'no rule') + ')');
    ok(!/\n\.ch-cats--off \{[^}]*opacity/.test(css), 'the chips are no longer only faded');
  }
  // #1333: the clear button belongs 6px in, round inside the pill's round end, as in
  // English; the padding was physical, so in Persian (RTL) the X sat 14px in instead
  function testMenuSearchClearInset() {
    head('Menu: the search clear button sits in the round end in both directions (#1333)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const pad = (re) => { const box = (re.exec(css) || [])[1] || ''; return ((/(?:^|[;\s])padding:\s*([^;]+);/.exec(box) || [])[1] || '').trim(); };
    const ltr = pad(/\n\.ch-search \{([^}]*)\}/), rtl = pad(/\n\[dir="rtl"\] \.ch-search \{([^}]*)\}/);
    ok(!!ltr, 'the .ch-search rule pads its ends (' + (ltr || 'none') + ')');
    ok(ltr === '0 6px 0 14px', 'LTR: the X (right) end has 6px, the icon (left) end 14px (' + ltr + ')');
    ok(rtl === '0 14px 0 6px', 'RTL mirrors it: the X (left) end has 6px, the icon (right) end 14px (' + (rtl || 'no rule') + ')');
    ok(!/\.ch-search \{[^}]*padding-inline/.test(css), 'no padding-inline: WebView 79 lacks it');
  }
  return { testMenuSearchHidesFilters, testMenuSearchClearInset };
};
