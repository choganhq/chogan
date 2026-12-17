'use strict';
// #1357: «ماشین» found none of the three driving games, because the search read only names.
// A game may list tags per language in games.json, and the search reads them like names.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  function testMenuSearchTags() {
    head('Menu: search by a game\'s tags (#1357)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const block = (/^  function fold\(s\) \{[\s\S]*?^  function gameMatches\(g, q\) \{[\s\S]*?^  \}$/m.exec(html) || [''])[0];
    ok(block.length > 0, 'the menu matcher is found');
    const sb = {};
    try { vm.runInNewContext(block + ';this.m = gameMatches;', sb); } catch (e) { ok(false, 'the matcher runs: ' + e.message); return; }
    const games = T.games();
    ok(games.length > 0, 'games listed (' + games.length + ')');
    const find = (q) => games.filter((g) => sb.m(g, q)).map((g) => g.id).sort().join(',');
    ok(find('ماشین') === 'circuit,hillrider,twinlanes', '«ماشین» finds the three driving games (' + (find('ماشین') || 'nothing') + ')');
    ok(find('خودرو') === 'circuit,hillrider,twinlanes', '«خودرو» finds them too');
    const all3 = (q) => ['circuit', 'hillrider', 'twinlanes'].every((id) => find(q).split(',').includes(id));
    ok(['машина', 'voiture', 'coche', '汽车'].every(all3), 'other languages\' words find them as well');
    // #1694: players look for these games under other words
    const has = (q, id) => find(q).split(',').includes(id);
    ok(['labyrinth', 'مارپیچ', 'ماز'].every((q) => has(q, 'maze')), 'labyrinth / مارپیچ / ماز find Maze');
    ok(['keyboard', 'organ', 'کیبرد', 'ارگ'].every((q) => has(q, 'piano')), 'keyboard / organ / کیبرد / ارگ find Piano');
    ok(['piano', 'پیانو'].every((q) => has(q, 'tiletunes')), 'piano / پیانو find TileTunes');
    // a tag list is per language, so a missing language would leave its players without it
    const tagged = games.filter((g) => g.tags);
    ok(tagged.length >= 3, 'some games carry tags (' + tagged.length + ')');
    const bad = tagged.filter((g) => LOCALE_CODES.some((l) => !Array.isArray(g.tags[l]) || !g.tags[l].length || g.tags[l].some((w) => typeof w !== 'string' || !w.trim())));
    ok(!bad.length, 'every tag list has a word in every language' + (bad.length ? ' (missing: ' + bad.map((g) => g.id).join(', ') + ')' : ''));
  }
  return { testMenuSearchTags };
};
