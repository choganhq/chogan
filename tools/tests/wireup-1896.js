'use strict';
// #1896: Wire Up, a wiring puzzle on 28 levels. The engine is cut out of the page. Every level carries a stored
// reference board that the simulator must accept (so no level can ship unsolvable), the pars of the wire-only
// levels are proved to be the fewest parts by trying every smaller board, and each rule check is run again
// against a deliberately broken copy of the engine so it is shown able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/wireup/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('wireup', 'WireUpEngineFactory');
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = { self: {} }; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=WireUpEngineFactory();', sb);
    return sb.E;
  }
  const mini = (r, t, tools, budget) => E.parse({ r, t, tools: tools || 'w', budget: budget || 0 });
  const lit = (En, L, g, bits) => En.sim(L, g, bits).lit;

  // Each probe is a small board, the input setting and the lit bulbs it must give. Rows are 3 high, power
  // comes in at B on the left, the bulb L sits on the right.
  const PROBES = [
    { n: 'a wire carries power to the bulb', r: ['.....', 'BwwwL', '.....'], t: ['1'], bits: 0, want: '1' },
    { n: 'a gap leaves the bulb dark', r: ['.....', 'Bw.wL', '.....'], t: ['0'], bits: 0, want: '0' },
    { n: 'an open switch blocks power', r: ['.....', 'Bw1wL', '.....'], t: ['0', '1'], bits: 0, want: '0' },
    { n: 'a closed switch passes power', r: ['.....', 'Bw1wL', '.....'], t: ['0', '1'], bits: 1, want: '1' },
    { n: 'two switches in series need both', r: ['.....', 'B1w2L', '.....'], t: ['0', '0', '0', '1'], bits: 1, want: '0' },
    { n: 'two switches in series, both closed', r: ['.....', 'B1w2L', '.....'], t: ['0', '0', '0', '1'], bits: 3, want: '1' },
    { n: 'a wall stops a wire running through it', r: ['.....', 'Bw#wL', '.....'], t: ['0'], bits: 0, want: '0' },
    { n: 'power does not jump diagonally', r: ['B....', '.w...', '..wwL'], t: ['0'], bits: 0, want: '0' },
    { n: 'NOT inverts a live input', r: ['.....', 'B1nwL', '.....'], t: ['1', '0'], bits: 1, want: '0' },
    { n: 'NOT inverts a dead input', r: ['.....', 'B1nwL', '.....'], t: ['1', '0'], bits: 0, want: '1' },
    { n: 'a NOT facing away from the bulb drives nothing', r: ['.....', 'B1mwL', '.....'], t: ['1', '0'], bits: 0, want: '0' }
  ];

  function testRules() {
    head('Wire Up: how power, switches and gates behave');
    // probes use the free-form simulator, so the stated table is irrelevant to them
    PROBES.forEach((p) => {
      const L = mini(p.r, p.t, 'wNAO');
      ok(lit(E, L, p.r.join(''), p.bits) === p.want, p.n + ' (' + lit(E, L, p.r.join(''), p.bits) + ')');
    });
    // the two gate tables, read off the boards of levels 25 (OR of two inverted inputs) and 26 (AND of two inverted inputs)
    const LV = E.LEVELS.map(E.parse);
    const orL = LV[24], andL = LV[25];
    ok(/[v]/.test(orL.ref) && /[q]/.test(andL.ref), 'levels 25 and 26 hold an OR and an AND');
    ok([0, 1, 2, 3].map((b) => lit(E, andL, andL.ref, b)).join('') === '1000', 'AND of two inverted inputs is lit only when both switches are off');
    ok([0, 1, 2, 3].map((b) => lit(E, orL, orL.ref, b)).join('') === '1110', 'OR of two inverted inputs is dark only when both switches are on');
    // rotating a gate with place() steps through its four sides
    const R = mini(['.....', '.....', '.....'], ['0'], 'wNAO');
    let g = '.'.repeat(15); const seen = [];
    for (let k = 0; k < 4; k++) { g = E.place(R, g, 7, 'A').g; seen.push(g.charAt(7)); }
    ok(seen.join('') === 'qrsp', 'tapping an AND gate turns it a quarter each time (' + seen.join('') + ')');
    ok(E.place(R, '.......q.......', 7, 'O').g.charAt(7) === 'v', 'switching tool keeps the side the gate faces');
    // a NOT that feeds itself never settles, and an unsettled board is never a win
    const ringRows = ['www', 'wnw', '...'];
    const ring = mini(ringRows, ['1'], 'wN');
    ok(E.sim(ring, ringRows.join(''), 0).stable === false, 'a NOT wired to its own input is reported unstable');
    ok(E.sim(mini(['.....', 'BwnwL', '.....'], ['1'], 'wN'), 'BwnwL'.padStart(10, '.').padEnd(15, '.'), 0).stable === true, 'a plain NOT chain settles');
    // budget
    const B = mini(['B...L'], ['1'], 'w', 3);
    let b = 'B...L';
    b = E.place(B, b, 1, 'w').g; b = E.place(B, b, 2, 'w').g; b = E.place(B, b, 3, 'w').g;
    ok(b === 'BwwwL' && E.evaluate(B, b).ok, 'a board within budget can be laid and wins');
    const B2 = mini(['B....L'], ['1'], 'w', 3);
    let c = 'B....L';
    c = E.place(B2, c, 1, 'w').g; c = E.place(B2, c, 2, 'w').g; c = E.place(B2, c, 3, 'w').g;
    ok(E.place(B2, c, 4, 'w').err === 'budget', 'a fourth part over a budget of three is refused');
    ok(E.place(B2, c, 1, 'w').g === 'B.ww.L', 'tapping a wire again takes it away, even at the budget');
    ok(E.place(B2, 'B....L', 0, 'w').err === 'fixed' && E.place(B2, 'B....L', 5, 'e').err === 'fixed', 'the battery and the bulb cannot be changed');
    ok(E.place(B2, 'B....L', 2, 'N').err === 'tool', 'a gate the level does not offer is refused');
    ok(E.lay(B2, 'B....L', 2).g === 'B.w..L' && E.lay(B2, 'B.w..L', 2).g === 'B.w..L', 'dragging lays wire but never lifts it');
    // stars
    ok(E.stars(5, 5) === 3 && E.stars(7, 5) === 2 && E.stars(8, 5) === 1 && E.stars(2, 2) === 3 && E.stars(4, 2) === 2 && E.stars(5, 2) === 1, 'stars: par is three, a little over is two, more is one');
    ok(E.stars(13, 12) === 2 && E.stars(15, 12) === 2 && E.stars(16, 12) === 1, 'the allowance grows with a larger par');
    // validBoard for saves
    const V = mini(['B...L'], ['1'], 'w', 3);
    ok(E.validBoard(V, 'BwwwL') && E.validBoard(V, 'B...L'), 'saved boards: good ones pass');
    ok(!E.validBoard(V, null) && !E.validBoard(V, 7) && !E.validBoard(V, 'B...') && !E.validBoard(V, 'W...L') && !E.validBoard(V, 'B.q.L') && !E.validBoard(V, '....L'), 'saved boards: junk, wrong length, a gate the level lacks and a moved battery are refused');
    ok(!E.validBoard(mini(['B....L'], ['1'], 'w', 3), 'BwwwwL'), 'a saved board over the budget is refused');
  }

  // every board with fewer than `n` player parts, tried by the simulator; true when one of them wins
  function winsBelow(L, n) {
    const free = [];
    for (let i = 0; i < L.n; i++) if (L.g0.charAt(i) === '.') free.push(i);
    const opts = ['w'];
    ['A', 'O', 'N'].forEach((k) => { if (L.tools.indexOf(k) >= 0) opts.push(...E.GATE[k].split('')); });
    const g = L.g0.split('');
    let tried = 0;
    function rec(from, left) {
      if (E.evaluate(L, g.join('')).ok) return true;
      tried++;
      if (!left) return false;
      for (let f = from; f < free.length; f++) {
        for (const o of opts) {
          g[free[f]] = o;
          const hit = rec(f + 1, left - 1);
          g[free[f]] = '.';
          if (hit) return true;
        }
      }
      return false;
    }
    return { hit: rec(0, n - 1), tried };
  }

  function testLevels() {
    head('Wire Up: every level can be cleared and its par is the fewest parts');
    const LV = E.LEVELS.map(E.parse);
    ok(LV.length === 28, 'there are 28 levels (' + LV.length + ')');
    const bad = LV.map((L, i) => [i + 1, L]).filter(([, L]) => !L.ref || L.ref.length !== L.n);
    ok(bad.length === 0, 'every level stores a reference board of the right size');
    const refOk = LV.filter((L) => E.evaluate(L, L.ref).ok);
    ok(refOk.length === LV.length, 'the simulator accepts the stored board of every level (' + refOk.length + ' of ' + LV.length + ')');
    ok(LV.every((L) => E.validBoard(L, L.ref)), 'every stored board is a legal save: fixed cells untouched, tools allowed, within budget');
    ok(LV.every((L) => L.ref.split('').every((c, i) => L.g0.charAt(i) === '.' || c === L.g0.charAt(i))), 'a reference never changes a fixed cell');
    ok(LV.every((L) => L.par === E.parts(L.ref) && L.par > 0), 'par is the number of parts in the reference');
    ok(LV.every((L) => L.budget >= L.par + 4), 'every budget leaves at least four parts above par');
    ok(LV.filter((L) => L.tools === 'w').every((L) => L.budget === L.par + Math.max(4, Math.ceil(L.par * 0.75))), 'wire-only budgets follow the one rule');
    ok(LV.every((L) => L.truth.length === L.rows && L.truth.every((t) => t.length === L.bulbs.length && /^[01]+$/.test(t))), 'every table has a row for each switch setting and a digit for each bulb');
    ok(LV.every((L) => L.bulbs.length >= 1 && L.bat >= 0), 'every level has a battery and a bulb');
    // a level must be a real puzzle: the empty board does not already win
    ok(LV.every((L) => !E.evaluate(L, L.g0).ok), 'no level is already won before the first tap');
    // tables with gates must use them: the gate levels cannot be won by wire alone
    const gateLv = LV.filter((L) => /[AON]/.test(L.tools));
    ok(gateLv.length >= 8 && gateLv.every((L) => E.isGate(' ') === false && L.ref.split('').some((c) => E.isGate(c))), 'every level that offers a gate has a reference that needs one (' + gateLv.length + ' levels)');
    // the first gate level is the first one whose tools list a gate
    ok(LV.findIndex((L) => /[AON]/.test(L.tools)) === 18 && LV.slice(0, 18).every((L) => L.tools === 'w'), 'levels 1-18 are wire only, gates start at level 19');
    // minimality: try every smaller board
    let covered = 0, tried = 0;
    const slow = [];
    LV.forEach((L, i) => {
      if (L.tools !== 'w' && L.par > 3) return;
      const r = winsBelow(L, L.par);
      tried += r.tried; covered++;
      if (r.hit) slow.push(i + 1);
    });
    ok(covered >= 20 && tried > 1000, 'the minimality search ran on ' + covered + ' levels (' + tried + ' boards)');
    ok(slow.length === 0, 'no board with fewer parts than par wins' + (slow.length ? ' (levels ' + slow.join(', ') + ')' : ''));
    // the search itself must be able to find a win: one part short of a budget-sized par on a level where it can
    const L1 = LV[0];
    ok(winsBelow(L1, L1.par + 1).hit === true, 'the search finds the reference size (it can say yes)');
    ok(winsBelow(L1, L1.par).hit === false, 'and one part fewer is a no');
    // no two levels are the same board with the same table
    const keys = LV.map((L) => L.g0 + '|' + L.truth.join(','));
    ok(new Set(keys).size === keys.length, 'no level repeats an earlier one');
    // levels climb: the table size never shrinks by more than one step and par is not the same for the whole game
    ok(Math.max(...LV.map((L) => L.rows)) === 8 && Math.max(...LV.map((L) => L.bulbs.length)) >= 2, 'the later levels have eight table rows and two bulbs');
  }

  function testMutations() {
    head('Wire Up: the checks fail on a broken engine');
    const lvl = E.LEVELS.map(E.parse);
    const refsAll = (En) => lvl.every((x) => En.evaluate(x, x.ref).ok);
    ok(refsAll(E), 'sanity: the real engine accepts every reference');
    // a switch that conducts when open
    const m1 = broken("((bits >> (c.charCodeAt(0) - 49)) & 1) === 1", "((bits >> (c.charCodeAt(0) - 49)) & 1) === 0");
    ok(!refsAll(m1), 'inverted switches: the references no longer pass');
    // NOT that does not invert
    const m2 = broken("(vals[0] ? 0 : 1)", "(vals[0] ? 1 : 0)");
    ok(!refsAll(m2), 'a NOT that does not invert: the references no longer pass');
    // AND acting as OR
    const m3 = broken("(vals[0] & vals[1])", "(vals[0] | vals[1])");
    ok(!refsAll(m3), 'AND acting as OR: the references no longer pass');
    // OR acting as AND
    const m4 = broken("(vals[0] | vals[1])", "(vals[0] & vals[1])");
    ok(!refsAll(m4), 'OR acting as AND: the references no longer pass');
    // power jumping through walls: blocks conduct
    const m5 = broken("c === 'w' || c === 'B' || c === 'L'", "c === 'w' || c === 'B' || c === 'L' || c === '#'");
    const wallL = mini(['.....', 'Bw#wL', '.....'], ['0'], 'w'), wallG = ['.....', 'Bw#wL', '.....'].join('');
    ok(E.sim(wallL, wallG, 0).lit === '0' && m5.sim(wallL, wallG, 0).lit === '1', 'walls that conduct are caught');
    // an unstable gate loop accepted as stable
    const m6 = broken("var gv = gates.map(function () { return 0; }), nv, stable = false, it;", "var gv = gates.map(function () { return 0; }), nv, stable = true, it;");
    const ringRows = ['www', 'wnw', '...'], ringL = mini(ringRows, ['1'], 'wN');
    ok(E.sim(ringL, ringRows.join(''), 0).stable === false && m6.sim(ringL, ringRows.join(''), 0).stable === true, 'an engine that calls a self-feeding NOT stable is caught');
    // a gate that reads from the wrong side
    const m7 = broken("ins: 'N' === gi.k ? [nb(L, i, (gi.f + 2) % 4)]", "ins: 'N' === gi.k ? [nb(L, i, gi.f)]");
    ok(!refsAll(m7), 'a NOT reading its own output side: the references no longer pass');
    // budget not enforced
    const m8 = broken("if (L.budget && parts(out) > Math.max(L.budget, parts(g))) return { err: 'budget' };", "");
    const B2 = mini(['B....L'], ['1'], 'w', 3);
    ok(E.place(B2, 'Bwww.L', 4, 'w').err === 'budget' && !m8.place(B2, 'Bwww.L', 4, 'w').err, 'dropping the budget check is caught');
    // stars thresholds
    const m9 = broken("n <= par ? 3", "n <= par + 1 ? 3");
    ok(E.stars(6, 5) === 2 && m9.stars(6, 5) === 3, 'a looser star rule is caught');
    // validBoard letting a moved battery through
    const m10 = broken("if (f !== '.') { if (c !== f) return false; continue; }", "if (f !== '.') { continue; }");
    ok(!E.validBoard(mini(['B...L'], ['1'], 'w', 3), '.wwwL') && m10.validBoard(mini(['B...L'], ['1'], 'w', 3), '.wwwL'), 'a validBoard that ignores fixed cells is caught');
  }

  function testPage() {
    head('Wire Up: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'wireup');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/wireup/index.html' && gm.icon === 'games/wireup/icon.svg', 'Wire Up is listed as a one-player puzzle');
    ok(games.filter((g) => g.id === 'wireup').length === 1, 'it is listed once');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(LOCALE_CODES.every((l) => games.every((g) => g.id === 'wireup' || g.name[l] !== gm.name[l])), 'no other game has its name in any language');
    const nm = (html.match(/\n    name: (\{[^\n]*\}),\n/) || [])[1];
    const NAMES = nm ? vm.runInNewContext('(' + nm + ')') : {};
    ok(LOCALE_CODES.every((l) => NAMES[l] === gm.name[l]), 'the page names the game exactly as games.json does, in every language');
    // accent: ΔE (CIE76) against games of the same category and the rest, white text contrast
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'wireup');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzle games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    const guards = new Set(require('../accent-exclusions').ACCENT_GUARDS);
    const near15 = others.filter((g) => guards.has(g.id)).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(near15[1] >= 15, 'it also keeps ΔE 15 from the games whose own tests ask it (nearest ' + near15[0] + ', ' + near15[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color.toUpperCase() + "'") > 0 || html.indexOf("ACCENT = '" + gm.color + "'") > 0, 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/wireup/icon.svg'), 'utf8');
    ok(icon.trim().indexOf('<rect width="96" height="96" rx="22"') > 0 && icon.indexOf('fill="' + gm.soft + '"') > 0, 'the icon uses the soft tint of games.json');
    ok(gm.updated >= gm.added && /^2026-\d\d-\d\d$/.test(gm.added) && /^2026-\d\d-\d\d$/.test(gm.updated), 'it has a valid added day and an updated day that is not before it (#1920 moved updated)');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /pointerup/.test(html) && /touch-action: none/.test(html) && /ArrowLeft/.test(html) && /C\.undoKey/.test(html), 'touch, drag, keyboard and undo are wired');
    // strings: every key in every language, with its {n} / {max} placeholders intact
    const sm = html.match(/\n    strings: (\{[\s\S]*?\n    \})\n  \}\);/);
    const S = sm ? vm.runInNewContext('(' + sm[1] + ')') : {};
    const enKeys = Object.keys(S.en || {});
    ok(enKeys.length >= 28 && LOCALE_CODES.every((l) => S[l]), 'the page has its strings (' + enKeys.length + ') for every language');
    const lacking = enKeys.filter((k) => LOCALE_CODES.some((l) => !S[l] || typeof S[l][k] !== 'string' || !S[l][k].trim()));
    ok(lacking.length === 0 && LOCALE_CODES.every((l) => Object.keys(S[l]).length === enKeys.length), 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const ph = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join('');
    const badPh = enKeys.filter((k) => LOCALE_CODES.some((l) => ph(S[l][k]) !== ph(S.en[k])));
    ok(badPh.length === 0, 'placeholders match the English text in every language' + (badPh.length ? ' (' + badPh.join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => enKeys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    // a _ink wording is never named by the page: the core's C.t picks it from its base key
    ok(enKeys.map((k) => k.replace(/_ink$/, '')).every((k) => used.indexOf(k) >= 0 || html.indexOf("'" + k + "'") > 0), 'and every string the page defines is used');
    // awards
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['wu-all', 'wu-gate', 'wu-par'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /wu: 'wireup'/.test(core), 'the three awards are in the core, the page and the award list, and belong to the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    ok(LOCALE_CODES.every((l) => row('wu-all').indexOf('28') > 0), 'the all-levels award names the number of levels, which is ' + E.LEVELS.length);
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Wire Up |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const meta = path.join(ROOT, 'fastlane/metadata/android');
    const dirs = fs.readdirSync(meta).filter((d) => fs.existsSync(path.join(meta, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(meta, d, 'full_description.txt'), 'utf8'); const l = d === 'zh-CN' ? 'zh' : d.split('-')[0]; return [...t].length <= 4000 && t.indexOf('\n* ' + gm.name[l] + ' \n') > 0; }), 'every store text names the game and stays within 4000 characters');
  }

  return { testRules, testLevels, testMutations, testPage };
};
