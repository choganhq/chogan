'use strict';
// #1899: Maze can show the core arrow pad to a finger too, behind its gear, off by default.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testMazePad1899() {
    head('Maze: optional on-screen arrows behind the gear (#1899)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/maze/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    ok(/\.ch-pad--on\s*\{\s*display:\s*grid/.test(css), 'the core pad has a forced-on class');
    ok(/'aria-label': C\.t\('settings'\)[^\n]*C\.icon\('gear'/.test(html) && /gear\.addEventListener\('click', showSettings\)/.test(html), 'Maze has a gear button');
    ok(/C\.ui\.switch\(!!prefs\.pad/.test(html) && /toggle\('ch-pad--on', !!prefs\.pad\)/.test(html), 'the switch reads and applies prefs.pad');
    ok(/ctx\.store\.set\('prefs', prefs\)/.test(html), 'the choice is stored with the prefs');
    ok(/prefs = \{ n: 8, pad: /.test(html) && !/prefs = \{ n: 8 \}/.test(html), 'default prefs are off and keep pad');
    const langs = ['fa', 'en', 'pl', 'fr', 'ar', 'hi', 'ru', 'pt', 'it', 'el', 'ca', 'zh', 'de', 'es'];
    ok((html.match(/\n        mzPad: '/g) || []).length === langs.length, 'mzPad exists in all ' + langs.length + ' locales');
  }
  return { testMazePad1899 };
};
