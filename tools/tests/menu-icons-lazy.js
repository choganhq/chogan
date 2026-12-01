'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // #1390: every game icon is an SVG <img>, and Chrome builds a separate SVG document for each one.
  // With ~100 games the menu built them all before its first paint, which under 6x CPU throttling
  // took about 1 s of the 2 s start (v0.4.2 had 20 games). Icons drawn in a list of games load lazily.
  function testMenuIconsLazy() {
    head('Game icons in lists load lazily (#1390)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const imgs = html.match(/el\('img',\s*\{[^}]*src:\s*g\.icon[^}]*\}/g) || [];
    ok(imgs.length >= 4, 'found the game-icon images in index.html (' + imgs.length + ', expected at least 4: menu, daily, stats, sheet)');
    const eager = imgs.filter((s) => !/loading:\s*'lazy'/.test(s));
    ok(imgs.length > 0 && !eager.length, 'every game-icon image is loading: lazy' + (eager.length ? '; eager: ' + eager.join(' | ') : ''));
    const card = imgs.find((s) => /width:\s*62\b/.test(s));
    ok(!!card && /loading:\s*'lazy'/.test(card) && /decoding:\s*'async'/.test(card), 'the menu card icon is lazy and decodes off the first paint');
  }

  return { testMenuIconsLazy };
};
