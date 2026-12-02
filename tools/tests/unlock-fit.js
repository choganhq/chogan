'use strict';
// #1437 (VasilisKos): on a phone the label under an unlocked character or palette ran past its
// tile in Greek («Ξεκλειδωμένο»), and measured the same way in German, Spanish, Portuguese and
// Polish. A tile is only 50-67px wide inside, so the fix is in the layout, plus the reporter's
// shorter Greek word.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  function testUnlockFit() {
    head('Profile: unlock tile labels stay inside their tile (#1437)');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const from = menu.indexOf('function unlockShop() {');
    const to = menu.indexOf('\n  }\n', from);
    const src = from > 0 && to > from ? menu.slice(from, to) : '';
    ok(src.length > 0, 'unlockShop found in the menu');
    const state = /var FIT_STATE = (\{[^}]*\});/.exec(src);
    ok(!!state && /'white-space': 'nowrap'/.test(state[1]) && /overflow: 'hidden'/.test(state[1]) &&
      /'text-overflow': 'ellipsis'/.test(state[1]), 'the state line stays one line and ends in an ellipsis');
    ok(/var FIT_NAME = \{ 'overflow-wrap': 'anywhere' \};/.test(src), 'a name may wrap inside the tile');
    const names = src.match(/class: 'ch-xs ch-bold', style: FIT_NAME/g) || [];
    const states = src.match(/class: 'ch-xs ch-faint', style: FIT_STATE/g) || [];
    ok(names.length === 2 && states.length === 2, 'both rows, characters and palettes, use them (' + names.length + ', ' + states.length + ')');
    ok(/owned: 'Ξεκλείδωτο'/.test(core) && core.indexOf('Ξεκλειδωμένο') < 0, 'Greek uses the shorter «Ξεκλείδωτο»');
  }
  return { testUnlockFit };
};
