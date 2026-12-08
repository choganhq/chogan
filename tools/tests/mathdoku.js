'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;

  function testMathdoku() {
    const games = T.games();
    head('Mathdoku');
    const t0 = process.hrtime.bigint();
    const ms = () => Number((process.hrtime.bigint() - t0) / 1000000n);
    const file = path.join(ROOT, 'www/games/mathdoku/index.html');
    ok(fs.existsSync(file), 'the Mathdoku page exists');
    const E = loadEngine('mathdoku', 'MathdokuEngineFactory');
    const html = fs.readFileSync(file, 'utf8');

    ok(E.MIN_N === 4 && E.MAX_N === 9, 'board sizes span 4x4 to 9x9');
    ok(E.DIFFS.join(',') === 'easy,medium,hard,expert', 'four difficulties: easy, medium, hard, expert');

    function mulberry32(a) {
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    // Arithmetic evaluation
    ok(E.evalCage([5], '', 5) && !E.evalCage([4], '', 5), 'single-cell cage evaluation');
    ok(E.evalCage([2, 3, 4], '+', 9) && !E.evalCage([2, 3, 4], '+', 10), 'addition cage evaluation');
    ok(E.evalCage([2, 3, 4], '*', 24) && !E.evalCage([2, 3, 4], '*', 20), 'multiplication cage evaluation');
    ok(E.evalCage([2, 6], '-', 4) && E.evalCage([6, 2], '-', 4) && !E.evalCage([2, 6], '-', 3), 'subtraction cage evaluation (order-independent)');
    ok(E.evalCage([2, 6], '/', 3) && E.evalCage([6, 2], '/', 3) && !E.evalCage([2, 5], '/', 2), 'division cage evaluation (exact integer quotient)');

    // Latin square validity across sizes 4..9
    let latinOk = true;
    for (let n = 4; n <= 9; n++) {
      const g = E.generateLatin(n, mulberry32(n * 97 + 13));
      if (g.length !== n * n || Object.keys(E.conflicts(n, g)).length !== 0) { latinOk = false; break; }
      for (let i = 0; i < g.length; i++) if (g[i] < 1 || g[i] > n) latinOk = false;
    }
    ok(latinOk, 'Latin square generator produces valid grids for every size 4..9');

    // DLX solver detects multiple solutions on an under-constrained 4x4 board
    const looseCages = [
      { id: 0, cells: [0, 1], op: '+', target: 3 },
      { id: 1, cells: [2, 3], op: '+', target: 7 },
      { id: 2, cells: [4, 5], op: '+', target: 7 },
      { id: 3, cells: [6, 7], op: '+', target: 3 },
      { id: 4, cells: [8, 9], op: '+', target: 3 },
      { id: 5, cells: [10, 11], op: '+', target: 7 },
      { id: 6, cells: [12, 13], op: '+', target: 7 },
      { id: 7, cells: [14, 15], op: '+', target: 3 }
    ];
    const looseRes = E.solveDLX(4, looseCages, 2, 100000);
    ok(looseRes.count === 2, 'DLX solver detects multiple solutions on an ambiguous board');

    // Generate and verify uniqueness across all sizes (4..9) and all 4 difficulties
    const badGen = [];
    for (let n = 4; n <= 9; n++) {
      for (const diff of E.DIFFS) {
        const p = E.makePuzzle(n, diff, mulberry32(n * 1009 + diff.length * 53 + 7));
        const res = E.solveDLX(n, p.cages, 2, 200000);
        const solved = E.isSolved(n, p.solution, p.cages);
        if (res.count !== 1 || res.gaveUp || !solved) badGen.push(n + 'x' + n + '/' + diff);
        if (res.count === 1 && res.solutions[0].join(',') !== p.solution.join(',')) badGen.push(n + 'x' + n + '/' + diff + ':mismatch');
      }
    }
    ok(!badGen.length, 'all 24 size x difficulty combinations generate a valid puzzle with a unique solution' + (badGen.length ? ' (fails: ' + badGen.join(', ') + ')' : ''));

    // Deterministic seeding (for daily challenges)
    const d1 = E.makePuzzle(6, 'hard', mulberry32(20261208));
    const d2 = E.makePuzzle(6, 'hard', mulberry32(20261208));
    const d3 = E.makePuzzle(6, 'hard', mulberry32(20261209));
    ok(JSON.stringify(d1) === JSON.stringify(d2) && JSON.stringify(d1) !== JSON.stringify(d3), 'same seed builds the same puzzle, different seed builds another');

    // Difficulty progression: expert uses larger cages / multiplication than easy
    const pEasy = E.makePuzzle(7, 'easy', mulberry32(444));
    const pExp = E.makePuzzle(7, 'expert', mulberry32(444));
    const maxCage = (p) => Math.max(...p.cages.map((c) => c.cells.length));
    ok(maxCage(pEasy) <= 2 && maxCage(pExp) >= 3, 'expert builds larger cages than easy (' + maxCage(pEasy) + ' vs ' + maxCage(pExp) + ')');
    ok(pEasy.cages.every((c) => c.op !== '*'), 'easy avoids multiplication cages');

    // Conflict, cageConflict, wrongCells, candidates, and win detection
    const p6 = E.makePuzzle(6, 'medium', mulberry32(1234));
    const g6 = p6.solution.slice();
    ok(E.isSolved(6, g6, p6.cages), 'solution grid passes isSolved');
    const savedVal = g6[0];
    g6[0] = (savedVal % 6) + 1;
    ok(!E.isSolved(6, g6, p6.cages), 'altered grid fails isSolved');
    ok(E.wrongCells(6, g6, p6.solution)[0] === 1, 'wrongCells flags the wrong cell');
    ok(Object.keys(E.conflicts(6, g6)).length >= 2, 'conflicts flags duplicate row/column values');
    g6[0] = 0;
    const candMask = E.candidates(6, g6, p6.cages, 0);
    ok((candMask & (1 << savedVal)) !== 0, 'candidates includes the true solution digit for an empty cell');

    // Save validation
    const goodSave = { n: 6, grid: new Array(36).fill(0), solution: p6.solution, cages: p6.cages };
    ok(E.validSave(goodSave), 'valid save passes validSave');
    ok(!E.validSave(null) && !E.validSave({ n: 3, grid: [], solution: [], cages: [] }) && !E.validSave({ n: 6, grid: [1], solution: p6.solution, cages: p6.cages }), 'malformed saves are rejected');

    // Strings: every locale has all own keys
    const strBlock = html.slice(html.indexOf('strings: {'), html.indexOf('\n  /* ------------------------------------------------------------ state'));
    const ownKeys = ['mistakes', 'hints', 'notes', 'erase', 'move', 'autoNotes', 'clearNotes', 'clearBtn', 'notesCleared', 'notesBack', 'showErrors', 'highlight', 'hlPeers', 'hlDigit', 'newPuzzle', 'boardSize', 'solvedIn', 'noMoreEmpty', 'dailyMathdoku', 'thLabel', 'thDefault', 'thPaper', 'thContrast', 'thSage', 'thOcean', 'thNight', 'tutTitle0', 'tutText0', 'tutTitle1', 'tutText1', 'tutTitle2', 'tutText2', 'tutTitle3', 'tutText3'];
    const missing = [];
    for (const loc of LOCALE_CODES) {
      const m = strBlock.match(new RegExp('\\n      ' + loc + ': \\{([\\s\\S]*?)\\n      \\}'));
      if (!m) { missing.push(loc + ':*'); continue; }
      for (const k of ownKeys) if (!new RegExp('(^|[\\s,{])' + k + ": '[^']+'").test(m[1])) missing.push(loc + ':' + k);
    }
    ok(!missing.length, 'every string is present in all ' + LOCALE_CODES.length + ' locales' + (missing.length ? ' (missing: ' + missing.slice(0, 8).join(', ') + ')' : ''));

    // games.json & icon.svg & awards & core rules
    const gm = games.find((g) => g.id === 'mathdoku');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'Mathdoku is listed in games.json as a 1-player puzzle with all locales');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'page and games.json agree on the game name in every locale');

    const icon = fs.readFileSync(path.join(ROOT, 'www/games/mathdoku/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('fill="' + gm.soft + '"') > 0, 'icon uses the game soft tint');

    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest/.test(html), 'no direct localStorage, history mutation, or network calls');
    ok(/C\.undoKey\(e\)/.test(html) && /C\.daily\('mathdoku', dailyDate\)/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html), 'uses core undoKey, daily seed, and tutorial');

    const choganJs = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const awardsJs = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    ok(['md-win', 'md-expert', 'md-clean', 'md-large'].every((id) => html.indexOf("'" + id + "'") > 0 && choganJs.indexOf("id: '" + id + "'") > 0 && awardsJs.indexOf("id: '" + id + "'") > 0) && /md: 'mathdoku'/.test(choganJs), 'all four awards are registered in chogan.js and awards.js and unlocked by the page');

    const coreCss = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const used = [...new Set([...html.matchAll(/var\((--c-[a-z0-9-]+)/g)].map((m) => m[1]))];
    const unknown = used.filter((v) => coreCss.indexOf(v + ':') < 0);
    ok(used.length > 0 && !unknown.length, 'every core CSS token used exists in chogan.css');

    ok(ms() < 6000, 'Mathdoku tests finish in under 6s (' + ms() + 'ms)');
  }

  return { testMathdoku };
};
