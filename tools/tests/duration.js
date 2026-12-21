'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1835: the play time showed whole hours only, so 1 h 59 min read as "1 hour".
  function testDurationMinutes() {
    head('Core: play time shows hours and minutes (#1835)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const block = (/  Chogan\.duration = function \(ms\) \{[^]*?\n  \};\n/.exec(src) || [''])[0];
    ok(block.length > 0, 'the core has Chogan.duration');
    const sb = { Chogan: { num: (x) => String(x), t: (k) => k } };
    vm.createContext(sb);
    try { vm.runInContext(block, sb); } catch (e) { /* checks below fail */ }
    if (typeof sb.Chogan.duration !== 'function') { ok(false, 'duration runs on its own'); return; }
    const d = (min) => sb.Chogan.duration(min * 60000);
    ok(d(0) === '0 minutes', '0 minutes stays short: ' + d(0));
    ok(d(59) === '59 minutes', 'under an hour is minutes only: ' + d(59));
    ok(d(60) === '1 hours', 'a round hour has no minutes tail: ' + d(60));
    ok(d(119) === '1 hours 59 minutes', '1 h 59 min keeps its minutes: ' + d(119));
    ok(d(135) === '2 hours 15 minutes', '2 h 15 min: ' + d(135));
  }
  // #1837: a setting hides the clock of the timed puzzle games.
  function testShowTimer() {
    head('Core: the timer can be hidden (#1837)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok(/showTimer: true,/.test(core), 'the default shows the timer');
    ok(/key === 'time' && Chogan\.state\.settings\.showTimer === false\) box\.style\.display = 'none'/.test(core), 'only the stat named time is hidden');
    ok(/label: C\.t\('showTimer'\), get: function \(\) \{ return s\.showTimer !== false; \}/.test(menu), 'the menu has a switch for it');
    for (const g of ['trio', 'maze']) {
      const h = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok(/C\.state\.settings\.showTimer !== false\) (status\.appendChild|parts\.push)\(.*C\.time\(/.test(h), g + ' leaves its live clock out when the timer is hidden');
    }
    const n = (menu.match(/^\s*showTimer: '/gm) || []).length;
    const langs = (core.match(/^\s*\{ code: '[a-z]{2}'/gm) || []).length;
    ok(langs > 0 && n === langs, 'every language has the label: ' + n + ' of ' + langs);
  }
  // #1839: games can be hidden from the menu; pinning and hiding undo each other.
  function testHiddenGames() {
    head('Core: games can be hidden from the menu (#1839)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const pick = (re) => (re.exec(src) || [''])[0];
    const code = pick(/  Chogan\.pins = \{[^]*?\n  \};\n/) + pick(/  Chogan\.hidden = \{[^]*?\n  \};\n/);
    ok(code.includes('Chogan.pins') && code.includes('Chogan.hidden'), 'the core has pins and hidden');
    const saved = [];
    const sb = { Chogan: {}, state: { settings: { pinned: [], hidden: [] } }, appStore: { set: (k, v) => saved.push(k) } };
    vm.createContext(sb);
    try { vm.runInContext(code, sb); } catch (e) { ok(false, 'pins and hidden run on their own: ' + e.message); return; }
    const C = sb.Chogan, st = sb.state.settings;
    ok(C.hidden.toggle('sudoku') === true && C.hidden.has('sudoku'), 'hiding a game records it');
    ok(C.pins.toggle('sudoku') === true && !C.hidden.has('sudoku') && C.pins.has('sudoku'), 'pinning a hidden game shows it again');
    ok(C.hidden.toggle('sudoku') === true && !C.pins.has('sudoku') && C.hidden.has('sudoku'), 'hiding a pinned game unpins it');
    ok(C.hidden.toggle('sudoku') === false && C.hidden.list().length === 0, 'a second toggle shows it again');
    C.hidden.toggle('a'); C.hidden.toggle('b'); C.hidden.clear();
    ok(st.hidden.length === 0 && saved.length > 0, 'clear brings every game back and saves');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const draw = (/function drawGames\(\) \{[^]*?\n    \}\n    drawGames\(\);/.exec(menu) || [''])[0];
    ok(draw.length > 0, 'the menu has drawGames');
    ok(/GAMES\.filter\(function \(g\) \{ return gameMatches/.test(draw), 'search looks through every game, hidden ones too');
    ok(!/GAMES\.filter\(function \(g\) \{ return (g\.cat|\(cat)/.test(draw) && /OPEN\.filter/.test(draw), 'the category lists leave hidden games out');
    const n = (menu.match(/^\s*hideGame: '/gm) || []).length;
    ok(n === 14, 'every language has the hide labels: ' + n + ' of 14');
  }
  // #1841: the list a select opens showed system colours on the themed page.
  function testSelectPopup() {
    head('Core: select lists use the app colours (#1841)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    ok(/\.ch-sort option[^{]*\{[^}]*background: var\(--c-surface\)[^}]*color: var\(--c-text\)/.test(css), 'options take the surface and text colours');
    ok(/option:checked[^{]*\{[^}]*background:/.test(css), 'the selected option has its own background');
  }
  return { testDurationMinutes, testShowTimer, testHiddenGames, testSelectPopup };
};
