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
  return { testMenuSearchHidesFilters };
};
