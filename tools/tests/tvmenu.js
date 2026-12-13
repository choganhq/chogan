'use strict';
// #1596 (Android TV): about half the games move their own cursor with every arrow (Reversi, Go,
// Sudoku, Chess, Shogi, Maze, Darts…), so after #1592 a remote still could not reach the bar's
// Back, help or gear there. The remote's Menu key (key 'ContextMenu') now takes the focus to the
// bar and back. Runs the core's own key code on boxes laid out like a game page, with a game
// listener that takes every arrow for its cursor.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const slice = (src, from, to, after) => {
    const at = src.indexOf(from);
    const end = at < 0 ? -1 : src.indexOf(to, Math.max(at, after || 0));
    return at < 0 || end < 0 ? '' : src.slice(at, end + to.length);
  };
  // up to the end of the last touch listener of the key code, whatever it resets
  const touch = core.indexOf("  global.addEventListener('pointerdown', function () { menuOn = false;") >= 0
    ? core.indexOf("  global.addEventListener('pointerdown', function () { menuOn = false;")
    : core.indexOf("  global.addEventListener('pointerdown', function () { backKeptAt = 0;");
  const keys = touch < 0 ? '' : slice(core, '  ui.kbStep = function', '}, true);\n', touch);
  const dismiss = slice(core, '  var backStack = [];\n  Chogan.dismissTop = function () {', '\n  };\n');
  const game = slice(core, '    var walks = false, arrowFrom = null;', '\n    });\n');

  function page() {
    const body = { name: 'body', closest: () => null, blur() {} };
    const doc = { activeElement: body, body, scrim: false };
    doc.documentElement = { contains: () => true };
    const box = (name, left, top, w, h, where) => {
      const n = { name, tagName: 'BUTTON', disabled: false, tabIndex: 0, where, ring: false, clicks: 0,
        getClientRects: () => [1],
        getBoundingClientRect: () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h }),
        closest: (sel) => (sel === '.ch-gamebar' ? (where === 'bar' ? n : null) : /ch-gameroot/.test(sel) ? root : null),
        matches: () => true,
        hasAttribute: () => false,
        focus() { doc.activeElement = n; },
        blur() { if (doc.activeElement === n) doc.activeElement = body; },
        classList: { add() { n.ring = true; }, remove() { n.ring = false; } },
        addEventListener() {}, scrollIntoView() {} };
      return n;
    };
    // the bar on top: Back, Help, New game; the game's gear and a number pad under the board
    const back = box('back', 0, 0, 60, 60, 'bar'), help = box('help', 70, 0, 60, 60, 'bar');
    const fresh = box('new', 1780, 0, 60, 60, 'bar');
    const gear = box('gear', 1780, 200, 60, 60, 'main');
    const pad = box('pad', 800, 900, 60, 60, 'main');
    // a board the game focuses itself and listens on; it is not one of the controls
    const board = box('board', 600, 100, 600, 600, 'main');
    const nodes = [back, help, fresh, gear, pad];
    const main = { contains: (n) => !!n && n.where === 'main' };
    const root = { querySelectorAll: () => nodes, querySelector: () => main, contains: (n) => !!n && n.where !== undefined };
    doc.querySelector = (sel) => (sel === '.ch-scrim' && doc.scrim ? {} : null);
    doc.querySelectorAll = () => [root];
    const listeners = [];
    const global = { addEventListener: (type, fn, cap) => listeners.push({ type, fn, cap }),
      getComputedStyle: () => ({ visibility: 'visible' }) };
    const ui = {}, Chogan = {};
    let ran = keys.length > 0;
    const ctx = vm.createContext({ ui, Chogan, global, document: doc, setTimeout: (fn) => fn() });
    for (const src of [keys, dismiss, game]) {
      if (!ran || !src) continue;
      try { vm.runInContext(src, ctx); } catch (e) { ran = false; ok(false, 'the core key code runs: ' + e.message); }
    }
    // the game: every arrow moves its cursor, Enter plays a move, Escape it keeps (a selection)
    const cursor = { x: 3, y: 3, moves: 0 };
    const gameKeys = (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) { e.preventDefault(); cursor.x += d[0]; cursor.y += d[1]; }
      if (e.key === 'Enter') { e.preventDefault(); cursor.moves++; }
    };
    const play = (key, extra) => {
      const ev = Object.assign({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
        defaultPrevented: false, stopped: false,
        preventDefault() { ev.defaultPrevented = true; }, stopImmediatePropagation() { ev.stopped = true; } }, extra || {});
      // Enter on a focused button clicks it: the browser's default, which only preventDefault stops
      const click = () => { if (key === 'Enter' && !ev.defaultPrevented && doc.activeElement.clicks !== undefined) doc.activeElement.clicks++; };
      for (const l of listeners.filter((l) => l.type === 'keydown' && l.cap === true)) { l.fn(ev); if (ev.stopped) { click(); return ev; } }
      gameKeys(ev);
      listeners.filter((l) => l.type === 'keydown' && !l.cap).forEach((l) => l.fn(ev));
      click();
      return ev;
    };
    return { ui, Chogan, doc, ran, play, listeners, cursor, body, back, help, fresh, gear, pad, board };
  }
  const name = (n) => (n ? n.name : String(n));

  function testTvMenuKey() {
    head('Games: the remote\'s Menu key reaches the bar in games with their own cursor (#1596)');
    ok(keys.length > 0 && dismiss.length > 0 && game.length > 0, 'chogan.js has the key listeners, Chogan.dismissTop and the game\'s arrow handler');
    const p = page();
    ok(p.ran && typeof p.ui.menuKey === 'function' && typeof p.ui.menuBack === 'function', 'the core has ui.menuKey and ui.menuBack');

    // without the Menu key nothing changes: the cursor game keeps every arrow (#1592)
    p.play('ArrowRight');
    p.play('ArrowUp');
    ok(p.cursor.x === 4 && p.cursor.y === 2 && p.doc.activeElement === p.body, 'arrows move the game\'s cursor and the focus stays put');

    let ev = p.play('ContextMenu');
    ok(name(p.doc.activeElement) === 'back' && ev.defaultPrevented && ev.stopped, 'Menu puts the focus on the bar\'s first button, Back');
    ok(p.back.ring === true, 'with the ring on it');
    ev = p.play('ArrowRight');
    ok(name(p.doc.activeElement) === 'help' && ev.stopped && p.cursor.x === 4, 'on the bar, right goes to Help and the cursor does not move');
    ev = p.play('ArrowDown');
    ok(name(p.doc.activeElement) === 'gear' || name(p.doc.activeElement) === 'pad', 'down reaches the game\'s own buttons (' + name(p.doc.activeElement) + ')');
    p.doc.activeElement = p.help;
    p.play('ArrowRight');
    p.play('ArrowDown');
    ok(name(p.doc.activeElement) === 'gear' && p.cursor.x === 4 && p.cursor.y === 2, 'from New game down is the gear beside the board; the cursor never moved');
    // a button outside the bar keeps the arrows too: the game's own arrow does not pull them back
    ev = p.play('ArrowLeft');
    ok(ev.stopped && p.cursor.x === 4, 'on the gear, an arrow that finds nothing further stays the core\'s, not the cursor\'s');
    ev = p.play('Enter');
    ok(p.gear.clicks === 1 && p.cursor.moves === 0, 'Enter presses the gear, it plays no move');
    ev = p.play('Escape');
    // this page has no Back button of the game's (a shortcut's game); with one, Escape on the bar
    // leaves (#1596, the owner's rule of 2026-12-13, tools/tests/tvback.js)
    ok(p.doc.activeElement === p.body && ev.stopped && ev.defaultPrevented, 'with no Back button, Escape on the bar returns to the game');
    p.play('ArrowLeft');
    ok(p.cursor.x === 3 && p.doc.activeElement === p.body, 'then the arrows move the cursor again');

    // Menu again toggles back, and Down past the last control does too
    p.play('ContextMenu');
    ev = p.play('ContextMenu');
    ok(p.doc.activeElement === p.body && ev.stopped, 'a second Menu returns to the game');
    p.play('ContextMenu');
    const y = p.cursor.y;
    p.play('ArrowDown');
    ok(name(p.doc.activeElement) === 'pad', 'down from Back reaches the pad under the board');
    ev = p.play('ArrowDown');
    ok(p.doc.activeElement === p.body && ev.stopped && p.cursor.y === y, 'Down past the last button returns to the game, without a cursor step');
    p.play('ArrowDown');
    ok(p.cursor.y === y + 1, 'and the next Down is the cursor\'s');

    // Android's hardware Back asks Chogan.dismissTop first; on the bar it now leaves (#1596, the
    // owner's rule of 2026-12-13): false lets the app go back
    p.play('ContextMenu');
    const top = () => (typeof p.Chogan.dismissTop === 'function' ? p.Chogan.dismissTop() : 'missing');
    ok(top() === false, 'Android\'s Back on the bar is the app\'s: it leaves the game');

    // a game that listens on its own focused board gets that focus back
    const b = page();
    b.board.focus();
    b.play('ContextMenu');
    ok(name(b.doc.activeElement) === 'back', 'Menu from a focused board goes to the bar');
    b.play('Escape');
    ok(name(b.doc.activeElement) === 'board', 'and Escape gives the focus back to the board');

    // a dialog takes its own keys; a touch ends the bar's turn
    const d = page();
    d.doc.scrim = true;
    ev = d.play('ContextMenu');
    ok(!ev.stopped && d.doc.activeElement === d.body, 'with a dialog open Menu does nothing');
    d.doc.scrim = false;
    d.play('ContextMenu');
    d.listeners.filter((l) => l.type === 'pointerdown').forEach((l) => l.fn({}));
    d.doc.activeElement = d.body;
    d.play('ArrowRight');
    ok(d.cursor.x === 4, 'after a touch the arrows are the game\'s');
    // Escape with no Menu first is still the game's Back (#1593): one kept press stays in the game
    ev = d.play('Escape');
    ok(!ev.stopped, 'Escape without the Menu key goes on to the game and its Back as before');
  }

  return { testTvMenuKey };
};
