// Colouring Book (#2113): every drawing must be finishable by tapping.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

  function testColouring() {
    head('Colouring Book');
    const E = loadEngine('colouring', 'ColouringEngineFactory');
    ok(E.IDS.length === 12 && new Set(E.IDS).size === 12, 'twelve different drawings (' + E.IDS.length + ')');
    for (const id of E.IDS) {
      const pic = E.picture(id), n = pic.areas.length, poles = E.poles(pic.areas);
      const bad = poles.map((q, i) => (q && q.r >= E.MIN_R && E.at(pic.areas, q.x, q.y) === i ? null : i)).filter((i) => i !== null);
      ok(n >= 10 && poles.length === n && !bad.length, id + ': all ' + n + ' areas have a spot a finger can hit' + (bad.length ? ' (not: ' + bad.join(', ') + ')' : ''));
      // finish it the way a player does: tap each spot
      const f = E.blank(id), undo = [];
      let refused = 0;
      poles.forEach((q, i) => { const m = E.fill(f, E.at(pic.areas, q.x, q.y), i % E.COLOURS.length); if (m) undo.push(m); else refused++; });
      ok(!refused && E.left(f) === 0 && E.clean(id, f).join() === f.join(), id + ': tapping every area finishes it');
      while (undo.length) E.undo(f, undo);
      ok(E.left(f) === n, id + ': undo goes all the way back to blank');
    }
    const pic = E.picture('fox'), f = E.blank('fox');
    ok(E.fill(f, 0, 3) && E.fill(f, 0, 3) === null && E.fill(f, -1, 3) === null, 'the same colour twice and a tap outside change nothing');
    ok(!!E.fill(f, 0, E.EMPTY) && E.left(f) === pic.areas.length, 'the eraser empties an area');
    ok(E.clean('fox', [99, 'x']).every((c) => c === E.EMPTY) && E.clean('fox', null).length === pic.areas.length, 'a damaged save is cleaned');

    // the keyboard cursor can reach every area with the arrows
    for (const id of E.IDS) {
      const P = E.poles(E.picture(id).areas), seen = new Set([0]), todo = [0];
      while (todo.length) { const i = todo.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = E.step(P, i, dx, dy); if (!seen.has(j)) { seen.add(j); todo.push(j); } } }
      ok(seen.size === P.length, id + ': arrows reach ' + seen.size + ' of ' + P.length + ' areas');
    }

    const html = read('www/games/colouring/index.html');
    const blocks = [...html.matchAll(/\n      (\w\w): \{\n([\s\S]*?)\n      \}/g)].filter((m) => /\btxt1:/.test(m[2]));
    const keys = (b) => (b.match(/\b[A-Za-z]\w*(?=: ')/g) || []).sort().join();
    ok(blocks.map((m) => m[1]).sort().join() === LOCALE_CODES.slice().sort().join(), 'strings in every language (' + blocks.length + ')');
    ok(blocks.length > 0 && blocks.every((m) => keys(m[2]) === keys(blocks[0][2])), 'every language has the same keys');
    ok(blocks.length > 0 && E.IDS.every((id) => keys(blocks[0][2]).split(',').includes('p_' + id)), 'every drawing has a name');

    const g = JSON.parse(read('www/games.json')).games.find((x) => x.id === 'colouring');
    ok(!!g && g.cat === 'puzzle' && g.daily === false && LOCALE_CODES.every((l) => g.name[l] && g.summary[l]), 'in the catalogue, named everywhere, not a daily game');
    const aw = ['clg-first', 'clg-six', 'clg-all', 'clg-rainbow'];
    const core = read('www/lib/chogan.js'), rows = read('www/lib/awards.js');
    ok(aw.every((a) => html.includes("'" + a + "'") && core.includes("id: '" + a + "'") && rows.includes("id: '" + a + "'")), 'four awards are unlocked, listed and named');
  }

  return { testColouring };
};
