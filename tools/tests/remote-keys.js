'use strict';
// Remote and keyboard bugs found by playing with arrows and OK only: a grid with one tab stop
// stuck in the Menu key's walk (Word Search), the League tab where no arrow reached anything,
// and Morse Lamp dropping the focus after every OK.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const slice = (src, from, to, after) => {
    const at = src.indexOf(from);
    const end = at < 0 ? -1 : src.indexOf(to, Math.max(at, after || 0));
    return at < 0 || end < 0 ? '' : src.slice(at, end + to.length);
  };

  function testRemoteGridAfterMenu() {
    head('Games: the Menu walk hands the arrows to a grid with one tab stop');
    const core = read('www/lib/chogan.js');
    const touch = core.indexOf("  global.addEventListener('pointerdown', function () { menuOn = false;");
    const keys = slice(core, '  ui.kbStep = function', '}, true);\n', touch);
    ok(touch > 0 && keys.length > 0, 'chogan.js has the key listeners');
    const body = { closest: () => null, blur() {} };
    const doc = { activeElement: body, body, documentElement: { contains: () => true } };
    const box = (where, left, top, parent) => {
      const n = { where, tagName: 'BUTTON', disabled: false, tabIndex: 0, parentNode: parent || null,
        getClientRects: () => [1],
        getBoundingClientRect: () => ({ left, top, width: 40, height: 40, right: left + 40, bottom: top + 40 }),
        closest: (sel) => (sel === '.ch-gamebar' ? (where === 'bar' ? n : null) : null),
        matches: () => true, hasAttribute: () => false, focus() { doc.activeElement = n; },
        blur() { doc.activeElement = body; }, classList: { add() {}, remove() {} }, addEventListener() {}, scrollIntoView() {} };
      return n;
    };
    const grid = { querySelector: (sel) => (sel === 'button[tabindex="-1"]' ? {} : null) };
    const plain = { querySelector: () => null };
    const back = box('bar', 0, 0, plain), cell = box('main', 0, 200, grid), pad = box('main', 0, 400, plain);
    const root = { querySelectorAll: () => [back, cell], contains: (n) => !!n && n.where !== undefined };
    doc.querySelector = () => null;
    doc.querySelectorAll = () => [root];
    const listeners = [];
    const global = { addEventListener: (type, fn, cap) => listeners.push({ type, fn, cap }), getComputedStyle: () => ({ visibility: 'visible' }) };
    const ui = {};
    vm.runInNewContext(keys, { ui, Chogan: {}, global, document: doc, setTimeout: (fn) => fn() });
    const press = (key) => {
      const ev = { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, defaultPrevented: false,
        preventDefault() { ev.defaultPrevented = true; }, stopImmediatePropagation() { ev.stopped = true; } };
      listeners.filter((l) => l.type === 'keydown' && l.cap === true).forEach((l) => l.fn(ev));
      return ev;
    };
    const walk = () => { doc.activeElement = body; ui.menuKey(); press('ArrowDown'); };

    walk();
    ok(doc.activeElement === cell, 'the walk reaches the grid\'s tab stop');
    let ev = press('ArrowRight');
    ok(!ev.stopped && !ev.defaultPrevented, 'an arrow with nothing further goes to the grid');
    walk();
    ev = press('ArrowDown');
    ok(!ev.stopped && doc.activeElement === cell, 'down from the grid\'s tab stop goes to the grid too, the focus stays');
    // the same spot on an ordinary button keeps the walk
    root.querySelectorAll = () => [back, pad];
    walk();
    ev = press('ArrowRight');
    ok(ev.stopped && doc.activeElement === pad, 'an ordinary button keeps the arrows in the walk');
  }

  function testRemoteLeagueArrows() {
    head('Menu: arrows reach the tab bar from a tab with nothing to press');
    const handler = slice(read('www/index.html'), "  document.addEventListener('keydown', function (e) {\n    if (isFindKey(e)", '\n  });\n');
    ok(handler.length > 0, 'the menu has its key handler');
    let focused = 0, fn = null;
    const tab = { focus() { focused++; } };
    const body = {};
    vm.runInNewContext(handler, {
      document: { activeElement: body, body, addEventListener: (t, f) => { fn = f; } },
      app: { querySelector: () => null, contains: () => false },
      navIn: { querySelector: () => tab, contains: () => false },
      controls: () => [], isFindKey: () => false, tabKey: () => -1, covered: () => false, escReset: null, gamesLoaded: true
    });
    const ev = { key: 'ArrowDown', preventDefault() {} };
    fn(ev);
    ok(focused === 1, 'the first arrow lands on the chosen tab');
  }

  function testRemoteMorseFocus() {
    head('Morse Lamp: the focus follows an OK through hidden and rebuilt buttons');
    const src = read('www/games/morse/index.html');
    ok(/var refocus = C\.ui\.keyFocus\(ctx\.main, '[^']*\.mr-lesson[^']*\.mr-pick[^']*'\)/.test(src), 'it watches the lessons and the letters');
    ok(slice(src, '  function renderAnswer() {', '\n  }\n').indexOf('refocus();') > 0, 'after the answers are redrawn');
    ok(slice(src, '  function showMap() {', '\n  }\n').indexOf('refocus();') > 0, 'after the lessons are redrawn');
    ok(slice(src, '  function choose(c, b) {', '\n  }\n').indexOf('refocus();') > 0, 'after a wrong letter is disabled');
    ok(slice(src, "  document.addEventListener('keydown'", '\n  });\n').indexOf('b.click()') < 0, 'a digit key does not count as an OK on a button');
  }

  return { testRemoteGridAfterMenu, testRemoteLeagueArrows, testRemoteMorseFocus };
};
