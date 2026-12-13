'use strict';
// #1210 (xmha97, Android TV): a remote has arrows and OK but no Tab. The menu's arrows moved
// between game cards only, so the tab bar, sort, search and settings could not be reached.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testMenuRemote() {
    head('Menu: a TV remote reaches every control (#1210)');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const from = menu.indexOf('function kbStep(');
    const to = menu.indexOf('// #1102:', from);
    const src = from > 0 && to > from ? menu.slice(from, to) : '';
    ok(src.indexOf('function kbMove(from, key)') > 0, 'the menu has kbMove beside kbStep');
    ok(/button, select, input/.test(src) && /!n\.disabled && n\.getClientRects\(\)\.length > 0/.test(src),
      'arrows move over buttons, lists and fields that are shown and enabled');

    const box = (name, left, top, w, h) => ({ name, disabled: false, getClientRects: () => [1],
      getBoundingClientRect: () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h }) });
    // the step itself is the core's ui.kbStep since #1592, shared with the games
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const stepAt = core.indexOf('  ui.kbStep = function');
    const stepSrc = stepAt < 0 ? '' : core.slice(stepAt, core.indexOf('\n  };\n', stepAt) + 6);
    ok(stepSrc.length > 0 && /return C\.ui\.kbStep\(from, key, nodes \|\| app\.querySelectorAll\('\.ch-kbnav'\)\);/.test(src),
      'the menu steps with the core\'s ui.kbStep');
    const C = { ui: {} };
    try { vm.runInNewContext(stepSrc, { ui: C.ui }); } catch (e) { ok(false, 'ui.kbStep runs: ' + e.message); }
    const run = (page, tabs) => {
      const app = { querySelectorAll: () => page };
      const navIn = { querySelectorAll: () => tabs, contains: (n) => tabs.indexOf(n) >= 0 };
      try {
        return vm.runInNewContext('(function (app, navIn, window, C) { ' + src + ' return kbMove; })', {})(app, navIn, { innerHeight: 700 }, C);
      } catch (e) { return () => ({ name: 'threw ' + e.message }); }
    };
    const name = (n) => (n ? n.name : 'none');

    // phone: a floating bar at the bottom, a second row of cards below the screen
    const sort = box('sort', 20, 40, 200, 40), a = box('a', 20, 500, 100, 100), b = box('b', 140, 500, 100, 100);
    const low = box('low', 20, 800, 100, 100);
    const home = box('home', 20, 630, 100, 60), daily = box('daily', 140, 630, 100, 60);
    home.getAttribute = () => 'false'; daily.getAttribute = () => 'true';
    let move = run([sort, a, b, low], [home, daily]);
    ok(name(move(sort, 'ArrowDown')) === 'a', 'down from the sort list reaches the cards');
    ok(name(move(a, 'ArrowDown')) === 'low', 'the next row off screen wins over the floating bar');
    ok(name(move(low, 'ArrowDown')) === 'daily', 'down past the last row reaches the chosen tab, even from under the bar');
    ok(name(move(home, 'ArrowRight')) === 'daily', 'right moves along the tabs');
    ok(name(move(daily, 'ArrowRight')) === 'none', 'and stops at the last one');
    ok(name(move(daily, 'ArrowUp')) === 'b', 'up from the bar returns to what is on screen');
    ok(name(move(a, 'ArrowLeft')) === 'none', 'left at the start of a row does not jump to the bar');

    // TV / landscape: a rail on the left
    const t1 = box('t1', 0, 100, 60, 60), t2 = box('t2', 0, 170, 60, 60);
    const chip = box('chip', 80, 20, 60, 30), c = box('c', 100, 120, 100, 100), d = box('d', 220, 120, 100, 100);
    move = run([chip, c, d], [t1, t2]);
    ok(name(move(d, 'ArrowLeft')) === 'c', 'rail: left moves along the row');
    ok(name(move(c, 'ArrowLeft')) === 't1' || name(move(c, 'ArrowLeft')) === 't2', 'rail: left from the first card reaches the tabs, not a control above');
    ok(name(move(t1, 'ArrowDown')) === 't2', 'rail: down moves along the tabs');
    ok(name(move(t2, 'ArrowRight')) === 'c', 'rail: right returns to the page');

    // #1434: a search field as wide as the list, four results below; down went to the card
    // under the field's middle (the last result), not the first
    const searchField = (n, l, t, w, h) => Object.assign(box(n, l, t, w, h), { classList: { contains: (c) => c === 'ch-search__input' } });
    const find = searchField('find', 20, 100, 1300, 60);
    const r1 = box('r1', 20, 200, 170, 170), r2 = box('r2', 210, 200, 170, 170),
      r3 = box('r3', 400, 200, 170, 170), r4 = box('r4', 590, 200, 170, 170);
    move = run([find, r1, r2, r3, r4], [home, daily]);
    ok(name(move(find, 'ArrowDown')) === 'r1', 'down from the search field reaches the first result (#1434)');
    // right to left: the first result is on the right, and first in the page's order
    const q1 = box('q1', 590, 200, 170, 170), q2 = box('q2', 400, 200, 170, 170);
    move = run([find, q1, q2], [home, daily]);
    ok(name(move(find, 'ArrowDown')) === 'q1', 'right to left too: the first result in reading order');
    // as measured on a 390px phone: the field sits between its icon and clear button, so the
    // first and last cards of the row stick out past it
    const field = searchField('field', 57, 13, 266, 44);
    const p1 = box('p1', 16, 70, 113, 136), p2 = box('p2', 139, 70, 112, 136), p3 = box('p3', 261, 70, 113, 136);
    move = run([field, p1, p2, p3], [home, daily]);
    ok(name(move(field, 'ArrowDown')) === 'p1', 'the first result is reached even where it sticks out past the field');
    // a chip as wide as two cards keeps the nearest card below it (the first #1434 draft
    // sent it to the first card it overlapped, skipping the one under it)
    const chip2 = Object.assign(box('chip2', 849, 20, 222, 40), { classList: { contains: () => false } });
    const k1 = box('k1', 710, 100, 112, 112), k2 = box('k2', 836, 100, 112, 112), k3 = box('k3', 962, 100, 112, 112);
    move = run([chip2, k1, k2, k3], [home, daily]);
    ok(name(move(chip2, 'ArrowDown')) === 'k3', 'down from a chip keeps the card nearest under it');
    move = run([find, r1, r2, r3, r4], [home, daily]);
    ok(name(move(r4, 'ArrowLeft')) === 'r3' && name(move(r1, 'ArrowUp')) === 'find', 'moves between cards are unchanged');

    // #1436: right from the last card of a full row jumped to the layout button at the top,
    // which sits a little further right than the last column; the row below is shorter
    const layout = box('layout', 1022, 300, 42, 42);
    const g1 = box('g1', 338, 450, 94, 94), g2 = box('g2', 968, 450, 94, 94);
    const h1 = box('h1', 338, 590, 94, 94), h2 = box('h2', 653, 590, 94, 94);
    move = run([layout, g1, g2, h1, h2], [home, daily]);
    ok(name(move(g2, 'ArrowRight')) === 'none', 'right at the end of a row stays put, not the button above (#1436)');
    ok(name(move(h2, 'ArrowRight')) === 'none', 'right at the end of a short last row stays put too');
    ok(name(move(g1, 'ArrowRight')) === 'g2' && name(move(g2, 'ArrowLeft')) === 'g1', 'left and right still move along a row');
    ok(name(move(g2, 'ArrowUp')) === 'layout' && name(move(g2, 'ArrowDown')) === 'h2', 'up and down are unchanged');

    const handler = menu.slice(to);
    ok(/var next = kbMove\(cur, e\.key\);/.test(handler), 'the arrow keys use it');
    ok(/e\.defaultPrevented \|\| e\.ctrlKey/.test(handler), 'a key another control used is left alone');
    ok(/\/Left\|Right\/\.test\(e\.key\) && \/\^\(INPUT\|TEXTAREA\)\$\//.test(handler), 'left and right stay in a text field or slider');
    ok(/if \(held && tab === t\.id\) b\.focus\(\);/.test(menu), 'the chosen tab keeps the focus after the bar is redrawn');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    ok(/#app :is\(button, input, select, \.ch-kbnav\):focus-visible \{ scroll-margin-block: 72px 104px; \}/.test(css),
      'a focused control is scrolled clear of the floating bar');
  }
  return { testMenuRemote };
};
