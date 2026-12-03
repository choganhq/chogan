'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1465: sliding over cells crosses them out. A drag must never remove or replace
  // anything, and the whole stroke has to be one undo step.
  function testTerritoriesDrag() {
    head('Territories: dragging crosses cells out (#1465)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    const E = new Function(html.split('/* ==== ENGINE START ==== */')[1].split('/* ==== ENGINE END ==== */')[0] + ';return TerritoriesEngineFactory();')();
    const g = [E.EMPTY, E.CROSS, E.ANIMAL];
    ok(typeof E.paint === 'function' && E.paint(g, 0) === true && g[0] === E.CROSS, 'a drag crosses an empty cell');
    ok(typeof E.paint === 'function' && !E.paint(g, 1) && !E.paint(g, 2) && g[1] === E.CROSS && g[2] === E.ANIMAL, 'and leaves a cross or an animal as it is');
    ok(/if \(!stroke\.stored\) \{ S\.stack\.push\(\[-1, before\]\); stroke\.stored = true; \}/.test(html), 'the grid is stored once per stroke, so one undo takes it all back');
    ok((html.match(/dragRule: '[^']+'/g) || []).length === 13, 'the help says so in every language');
  }
  return { testTerritoriesDrag };
};
