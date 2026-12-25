'use strict';
// #1927: dragging a wire on a level whose part budget is already used up blanked the whole board. place()
// answers a full budget with { err } and no board, the drag handler stored that missing board in S.g, and
// every later draw threw. Dragging must keep the board and stop laying wire at the budget.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, vm } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/wireup/index.html'), 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  function engineWith(src) {
    const sb = { self: {} }; vm.createContext(sb);
    vm.runInContext(src + ';this.E=WireUpEngineFactory();', sb);
    return sb.E;
  }
  function testDragAtBudget() {
    head('Wire Up: a drag past the part budget keeps the board (#1927)');
    const E = loadEngine('wireup', 'WireUpEngineFactory');
    const L = E.parse({ r: ['.....', 'B...L', '.....'], t: ['1'], tools: 'w', budget: 3 });
    // drag over every free cell in turn, the way a finger does, and check the board after each step
    let g = L.g0, steps = 0, bad = 0;
    for (let i = 0; i < L.n; i++) {
      const r = E.lay(L, g, i);
      steps++;
      if (typeof r.g !== 'string' || r.g.length !== L.n) { bad++; continue; }
      g = r.g;
    }
    ok(steps === L.n && steps > 0, 'the drag visited every cell');
    ok(bad === 0, 'lay() always returns a board of the right size, even when the budget is full');
    ok(E.parts(g) === 3, 'the drag stopped at the budget of 3 parts, got ' + E.parts(g));
    const free = g.split('').indexOf('.');
    const full = E.lay(L, g, free); // a free cell, but the budget is gone
    ok(free >= 0, 'a free cell is left to try');
    ok(full.g === g && full.err === 'budget', 'a full budget keeps the board and reports the budget');
    // the page must read the answer through the board it already has
    ok(/E\.lay\([^\n]*\);[^\n]*\n[^\n]*\n\s*else if \(r\.err === 'budget' && !down\.full\)/.test(html), 'the drag handler tells the player the budget is full');
    // the same drag against the old lay() (returns place() as is) is shown to give no board
    const old = engineWith(engineSrc.replace(/var r = place\(L, g, i, 'w'\);\s*return r\.err \? \{ g: g, err: r\.err \} : r;/, "return place(L, g, i, 'w');"));
    const Lo = old.parse({ r: ['.....', 'B...L', '.....'], t: ['1'], tools: 'w', budget: 3 });
    let go = Lo.g0, missing = 0;
    for (let i = 0; i < Lo.n; i++) { const r = old.lay(Lo, go, i); if (typeof r.g !== 'string') missing++; else go = r.g; }
    ok(missing > 0, 'the check can fail: the old lay() returned no board at a full budget');
  }
  return { testDragAtBudget };
};
