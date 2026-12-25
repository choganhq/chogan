'use strict';
// #1927: while a wire is dragged, every part it would join is ringed. The engine says which parts those are
// (joins), the page draws them, and the help states the rule in every language.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/wireup/index.html'), 'utf8');
  function testWireJoinPreview() {
    head('Wire Up: the parts a dragged wire would join are shown (#1927)');
    const E = loadEngine('wireup', 'WireUpEngineFactory');
    ok(typeof E.joins === 'function', 'the engine has joins()');
    if (typeof E.joins !== 'function') return;
    // level 4: lamps 1 (row 2 col 3), 2 (row 4 col 3) and 3 (row 4 col 5), a wall row between
    const L = E.parse(E.LEVELS[3]);
    const at = (col, row) => (row - 1) * L.w + (col - 1);
    ok(L.g0.charAt(at(3, 4)) === 'L' && L.g0.charAt(at(5, 4)) === 'L' && L.g0.charAt(at(3, 2)) === 'L', 'level 4 has its lamps where the report says');
    let g = L.g0;
    const put = (c, r) => { g = g.substring(0, at(c, r)) + 'w' + g.substring(at(c, r) + 1); };
    put(4, 4);
    const j = E.joins(L, g, [at(4, 4)]).sort((a, b) => a - b);
    ok(j.length === 2 && j[0] === at(3, 4) && j[1] === at(5, 4), 'a wire between lamps 2 and 3 joins both, got ' + j.join(','));
    ok(E.joins(L, L.g0, [at(4, 4)]).length === 0, 'a cell with no wire joins nothing');
    put(1, 5);
    ok(E.joins(L, g, [at(1, 5)]).length === 0, 'a wire away from every part joins nothing');
    // a wall never joins, and a gate joins only through a port
    const G = E.parse({ r: ['.....', 'B1..L', '.....'], t: ['1', '0'], tools: 'wN', budget: 6 });
    let h = G.g0; const idx = 1 * G.w + 4 - 1; // the cell left of L
    h = h.substring(0, idx) + 'w' + h.substring(idx + 1);
    ok(E.joins(G, h, [idx]).length === 1, 'a wire beside the lamp joins the lamp');
    // voltage levels: the supply, the ground and the probe conduct too, and the first version left them out
    const V = E.parse(E.VOLT[4]); // the first voltage level with a wire: "S.V.Z" on top
    const one = (i) => E.joins(V, V.g0.substring(0, i) + 'w' + V.g0.substring(i + 1), [i]).sort((a, b) => a - b).join(',');
    ok(V.g0.substring(0, 5) === 'S.V.Z' && V.tools.indexOf('w') >= 0, 'voltage level 5 has a wire and its supply, probe and ground where the test expects them');
    ok(one(1) === '0,2', 'a wire between the supply and the probe joins both, got ' + one(1));
    ok(one(3) === '2,4', 'a wire between the probe and the ground joins both, got ' + one(3));
    // the page ringing them and keeping a ring-and-mark, not colour alone
    ok(/E\.joins\(L, S\.g, down\.laid\)/.test(html) && /drawJoinPreview\(g, P, c, L\);\s*\n\s*drawCursor/.test(html), 'the page draws the preview from the cells laid in this drag');
    ok(/down\.laid\.push\(t\)/.test(html), 'each cell laid by the drag is remembered');
    ok(LOCALE_CODES.length > 0 && (html.match(/\bwuJoin: '/g) || []).length === LOCALE_CODES.length, 'the help rule wuJoin exists in all ' + LOCALE_CODES.length + ' languages');
    ok(html.indexOf("C.t('wuJoin')") > 0, 'the help shows it');
  }
  return { testWireJoinPreview };
};
