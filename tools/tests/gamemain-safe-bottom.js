'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // #1564: 8-Ball and Snooker overrode .ch-gamemain with `padding-block`, which also reset
  // the core's bottom padding (it holds --safe-b). In the Android app, drawn edge to edge,
  // the power bar and the buttons then sat under the 3-button navigation bar.
  function testGamemainSafeBottom() {
    head('A game that restyles .ch-gamemain keeps the bottom inset (#1564)');
    const dir = path.join(ROOT, 'www/games');
    let checked = 0;
    for (const id of fs.readdirSync(dir)) {
      const f = path.join(dir, id, 'index.html');
      if (!fs.existsSync(f)) continue;
      const css = fs.readFileSync(f, 'utf8');
      const rules = css.match(/(^|[\s}])\.ch-gamemain\s*\{[^}]*\}/g) || [];
      for (const r of rules) {
        if (!/padding(-block|-bottom)?\s*:/.test(r)) continue;
        checked++;
        const bottom = /padding-bottom\s*:[^;}]*--safe-b/.test(r);
        ok(bottom && !/padding-block\s*:/.test(r) && !/[^-]padding\s*:/.test(r),
          id + ': .ch-gamemain padding sets the bottom with --safe-b');
      }
    }
    ok(checked >= 2, 'at least 8-Ball and Snooker restyle the padding (' + checked + ')');
  }
  return { testGamemainSafeBottom };
};
