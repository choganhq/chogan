'use strict';
// #1511: an option that draws the nine digits as nine colour tokens. Only the drawing
// changes; the engine, saves and keyboard still deal in the digits 1 to 9.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/sudoku/index.html'), 'utf8');
  const fn = (name) => {
    const m = html.match(new RegExp('\\n  function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}\\n'));
    return m ? m[0] : '';
  };
  const oneLine = (name) => { const m = html.match(new RegExp('\\n  function ' + name + '\\([^)]*\\) \\{[^\\n]*\\}\\n')); return m ? m[0] : ''; };
  const block = (re) => { const m = html.match(re); return m ? m[0] : ''; };
  const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lab = (h) => {
    const [r, g, b] = rgb(h).map(lin);
    const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  };
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

  function load() {
    const src = [block(/\n  var TOKENS = \[[\s\S]*?\n  \];\n/), block(/\n  var TOKEN_SHAPES = \{[\s\S]*?\n  \};\n/), fn('tokenSvg'), oneLine('coloursOn'), fn('tokenEl')].join('');
    const box = { el: (tag, a) => { const n = { tag, cls: (a && a.class) || '', innerHTML: '', kids: [] }; return n; } };
    vm.createContext(box);
    try { vm.runInContext(src + '\nthis.api = { TOKENS: typeof TOKENS === "undefined" ? null : TOKENS, tokenSvg: typeof tokenSvg === "undefined" ? null : tokenSvg, coloursOn: typeof coloursOn === "undefined" ? null : coloursOn };', box); } catch (e) { return null; }
    return box.api;
  }

  function testSudokuColours() {
    head('Sudoku: colours instead of digits (#1511)');
    const api = load();
    ok(!!api && Array.isArray(api.TOKENS) && typeof api.tokenSvg === 'function' && typeof api.coloursOn === 'function', 'the token table and its helpers are in the Sudoku page');
    if (api && api.TOKENS) {
    const T9 = api.TOKENS;
    ok(T9.length === 9, 'nine tokens, one per digit (' + T9.length + ')');
    ok(T9.every((t) => /^#[0-9A-F]{6}$/i.test(t.color)), 'every token colour is a six-digit hex');
    ok(new Set(T9.map((t) => t.shape)).size === 9, 'the nine shapes are pairwise distinct');
    ok(new Set(T9.map((t) => t.color.toUpperCase())).size === 9, 'the nine colours are pairwise distinct');
    // colour alone must separate them too, for the shapes may be small on a phone
    let min = 1e9, pair = '';
    for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) { const d = dE(T9[i].color, T9[j].color); if (d < min) { min = d; pair = (i + 1) + '/' + (j + 1); } }
    ok(min >= 22, 'every two token colours differ by at least dE 22 (closest ' + pair + ' ' + min.toFixed(1) + ')');
    const svgs = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => api.tokenSvg(v));
    ok(new Set(svgs).size === 9, 'the nine drawn tokens are pairwise distinct markup');
    ok(svgs.every((s, i) => s.indexOf('fill="' + T9[i].color + '"') >= 0 && /<(circle|rect|path)/.test(s)), 'each drawing carries its colour and a shape');
    ok(svgs.every((s) => s.indexOf('aria-hidden="true"') >= 0), 'drawings are hidden from readers; the cell and pad button carry the digit label');

    // the preference reads as off unless it is exactly true
    const bad = [undefined, null, 0, 1, 'true', 'on', 'yes', [], {}, NaN];
    ok(api.coloursOn(undefined) === false && api.coloursOn(null) === false && api.coloursOn({}) === false, 'no pref, no saved prefs: off');
    ok(bad.every((v) => api.coloursOn({ colours: v }) === false), 'an unknown saved value falls back to off (' + bad.length + ' values tried)');
    ok(api.coloursOn({ colours: true }) === true, 'a saved true turns it on');
    ok(!/prefs = ctx\.store\.get\('prefs', \{[^}]*colours: true/.test(html), 'it is off by default');

    // the engine does not know about it, and painting never changes the game
    const eng = (html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//) || [])[1] || '';
    ok(eng.length > 1000 && !/colou?r|token/i.test(eng), 'the engine block never mentions colours or tokens');
    const E = loadEngine('sudoku', 'SudokuEngineFactory');
    const mk = (s) => { let a = s; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };
    const names = ['paint', 'padState', 'hlMarks', 'isPeer', 'notesOf', 'coloursOn', 'tokenSvg', 'tokenEl'];
    const srcs = names.map(fn).concat([oneLine('coloursOn')]);
    ok(names.every((n, i) => (n === 'coloursOn' ? oneLine(n) : srcs[i]).length > 0), 'paint and its helpers are found');
    const run = (colours) => {
      const p = E.makePuzzle(mk(7), 'easy');
      const grid = p.puzzle.slice();
      const notes = []; for (let i = 0; i < 81; i++) notes.push([]);
      const e0 = grid.findIndex((x) => !x); notes[e0] = [p.solution[e0], (p.solution[e0] % 9) + 1];
      const cells = []; for (let i = 0; i < 81; i++) cells.push({ className: '', innerHTML: '', kids: [], attrs: {}, appendChild(k) { this.kids.push(k); return k; }, setAttribute(k, v) { this.attrs[k] = v; }, hasAttribute(k) { return k in this.attrs; }, removeAttribute(k) { delete this.attrs[k]; } });
      const pads = []; for (let v = 1; v <= 9; v++) pads.push({ v, colours: false, btn: { attrs: {}, setAttribute(k, x) { this.attrs[k] = x; }, removeAttribute(k) { delete this.attrs[k]; } }, left: {}, lab: { innerHTML: '', kids: [], textContent: '', appendChild(k) { this.kids.push(k); return k; } } });
      const el = (tag, a) => ({ tag, cls: (a && a.class) || '', text: (a && a.text) || '', innerHTML: '', kids: [], appendChild(k) { this.kids.push(k); return k; } });
      const S = { grid, solution: p.solution, notes, struck: notes.map(() => []), hinted: {}, puzzle: p.puzzle, mistakes: 0 };
      const box = { E, el, cells, pads, selected: -1, fillDigit: 0, lit: 0, Math, Object, document: { createTextNode: (t) => ({ text: t }) }, S, prefs: { highlight: 'peers', showErrors: false, colours }, C: { num: String }, ctx: { setStat() {} }, mistakesBox: {}, hintBtn: {}, cageHtml: [], fillBtn: { setAttribute() {} }, isKiller: () => false };
      vm.createContext(box);
      vm.runInContext(srcs.join('') + [html.match(/\n  var TOKENS = \[[\s\S]*?\n  \];\n/)[0], html.match(/\n  var TOKEN_SHAPES = \{[\s\S]*?\n  \};\n/)[0]].join('') + '\npaint();', box);
      return { S, cells, pads, e0, solved: E.solve(p.puzzle), puzzle: p.puzzle };
    };
    // turning the option off again must not leave the pad labels behind (found in review)
    ok(/if \(colours\) p\.btn\.setAttribute\('aria-label'[^\n]*else p\.btn\.removeAttribute\('aria-label'\)/.test(html), 'switching the option off removes the pad button labels again');
    let off, on;
    try { off = run(false); on = run(true); } catch (e) { ok(false, 'paint() ran with the option on and off: ' + e.message); off = null; }
    if (off && on) {
    ok(JSON.stringify(off.S) === JSON.stringify(on.S), 'the game state is identical after painting with the option on and off');
    ok(JSON.stringify(off.solved) === JSON.stringify(on.solved) && off.solved.join('') === on.S.solution.join(''), 'the engine solves to the same grid with the option on and off');
    const given = on.puzzle.findIndex((x) => x);
    const tokCell = (r, i) => r.cells[i].kids[0];
    ok(tokCell(off, given) && tokCell(off, given).text === String(on.puzzle[given]), 'off: a filled cell shows its digit');
    ok(tokCell(on, given) && /sd-tok/.test(tokCell(on, given).cls) && tokCell(on, given).innerHTML.indexOf('fill="' + T9[on.puzzle[given] - 1].color + '"') >= 0, 'on: the same cell shows the token of that digit');
    ok(on.cells[given].attrs['aria-label'] === String(on.puzzle[given]) && !('aria-label' in off.cells[given].attrs), 'on: the cell label names the digit; off: no label added');
    const noteGrid = on.cells[on.e0].kids.find((k) => k.cls === 'sd-notes');
    ok(noteGrid && noteGrid.kids.filter((k) => k.kids.length === 1 && /sd-tok/.test(k.kids[0].cls)).length === 2, 'on: the two notes are drawn as tokens');
    ok(on.pads.every((p) => p.btn.attrs['aria-label'] === String(p.v) && p.lab.kids.length === 1) && off.pads.every((p) => !('aria-label' in p.btn.attrs) && p.lab.kids.length === 0), 'on: every pad button shows a token and names its digit; off: unchanged');

    }
    }

    // keyboard digits and Killer sums are untouched by the option
    ok(/if \(k >= '1' && k <= '9'\) \{ enter\(\+k\)/.test(html), 'the keyboard still enters digits');
    ok(/class="sd-sum">' \+ C\.num\(first\[i\]\)/.test(html), 'Killer cage sums stay numbers');

    // the gear row and the strings
    ok(/C\.t\('colourDigits'\)[\s\S]{0,200}coloursOn\(prefs\)/.test(html), 'the gear has a switch for it');
    const missing = LOCALE_CODES.filter((l) => !new RegExp('\\n      ' + l + ": \\{[\\s\\S]*?colourDigits: '[^']{3,}'").test(html));
    ok(LOCALE_CODES.length === 14 && !missing.length, 'the option is labelled in all 14 languages' + (missing.length ? ' (missing ' + missing.join(', ') + ')' : ''));
  }
  return { testSudokuColours };
};
