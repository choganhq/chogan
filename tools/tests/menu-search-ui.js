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
  // #1333: the clear button sat 6px from the frame on one side while the magnifier had 14px
  // on the other; the search box pads both ends alike, so the X sits as far in as the icon
  function testMenuSearchClearInset() {
    head('Menu: the search clear button sits as far in as the icon (#1333)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const box = (/\n\.ch-search \{([^}]*)\}/.exec(css) || [])[1] || '';
    ok(box.length > 0, 'the .ch-search rule is found');
    const pad = (/(?:^|[;\s])padding:\s*([^;]+);/.exec(box) || [])[1] || '';
    const parts = pad.trim().split(/\s+/);
    const right = parts.length === 4 ? parts[1] : parts[1] || parts[0];
    const left = parts.length === 4 ? parts[3] : right;
    ok(!!pad && right === left && parseFloat(right) >= 12, 'the search box pads both ends alike, at least 12px (padding: ' + (pad || 'none') + ')');
  }
  return { testMenuSearchHidesFilters, testMenuSearchClearInset };
};
