'use strict';
// #1658: the shared controls were 30 to 40px to tap, under the 44px NEW_GAME.md asks for.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testTouchTargets() {
    head('Shared controls have a 44px hit area');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const tangram = fs.readFileSync(path.join(ROOT, 'www/games/tangram/index.html'), 'utf8');
    const hit = (src, sel) => {
      const rules = src.match(/[^{}]+\{[^{}]*\}/g) || [];
      return rules.some((r) => {
        const [names, body] = r.split('{');
        return names.split(',').some((n) => n.trim() === sel + '::after') &&
          /content:/.test(body) && /position: absolute/.test(body) && /height: 44px/.test(body) &&
          /top: 50%/.test(body) && /margin-top: -22px/.test(body);
      });
    };
    ok(hit(css, 'button.ch-badge'), 'the tappable badge takes taps over 44px');
    ok(hit(css, '.ch-seg button'), 'a segmented button takes taps over 44px');
    ok(hit(tangram, '.tg-lvbtn'), "Tangram's level button takes taps over 44px");
    ok(/\n\.ch-badge \{[^}]*position: relative;/.test(css), 'the badge holds its own hit area');
    // 38px buttons need 6px between wrapped rows, or the areas overlap
    ok(/\.ch-seg--wrap \{ row-gap: 6px; \}/.test(css), 'wrapped rows leave room for the hit areas');
    ok(/\.ch-seg\.ch-langs \{[^}]*gap: 6px 1px;/.test(css), 'language rows leave room for the hit areas');
  }
  return { testTouchTargets };
};
