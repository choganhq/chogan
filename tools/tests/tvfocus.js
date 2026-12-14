'use strict';
// #1592 and #1593 (Android TV): inside a game the arrows never left the board, so a remote could
// not reach the back button, the gear or a game's own buttons, and OK did not press them. Five
// games kept Back for themselves (a pause, a selection, Pet Game every key), so a remote player
// could not leave. Runs the core's own key code on boxes laid out like a game page.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
  const pet = fs.readFileSync(path.join(ROOT, 'www/games/petgame/index.html'), 'utf8');
  const slice = (src, from, to) => {
    const at = src.indexOf(from);
    const end = at < 0 ? -1 : src.indexOf(to, at);
    return at < 0 || end < 0 ? '' : src.slice(at, end + to.length);
  };
  // ui.kbStep through the capture listeners: the step, the controls, Back's memory and the keys
  const keys = slice(core, '  ui.kbStep = function', "global.addEventListener('pointerdown', function () { backKeptAt = 0; kbOwned = null; }, true);");

  // a page: the bar's four buttons on top, a row of two buttons in the game, a gear beside them
  function page() {
    const doc = { activeElement: null, scrim: false };
    const box = (name, left, top, w, h, where) => {
      const n = { name, tagName: 'BUTTON', disabled: false, tabIndex: 0, where, ring: false,
        getClientRects: () => [1],
        getBoundingClientRect: () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h }),
        closest: (sel) => (sel === '.ch-gamebar' ? (where === 'bar' ? n : null) : /ch-gameroot/.test(sel) ? root : null),
        matches: () => true,
        hasAttribute: () => false,
        focus() { doc.activeElement = n; },
        blur() { doc.activeElement = null; },
        classList: { add() { n.ring = true; }, remove() { n.ring = false; } },
        addEventListener() {}, scrollIntoView() {} };
      return n;
    };
    const help = box('help', 0, 0, 60, 60, 'bar'), back = box('back', 70, 0, 60, 60, 'bar');
    const fresh = box('new', 1700, 0, 60, 60, 'bar'), full = box('full', 1780, 0, 60, 60, 'bar');
    const easy = box('easy', 400, 200, 200, 60, 'main'), hard = box('hard', 620, 200, 200, 60, 'main');
    const gear = box('gear', 1780, 200, 60, 60, 'main');
    const nodes = [help, back, fresh, full, easy, hard, gear];
    const main = { contains: (n) => !!n && n.where === 'main' };
    const root = { querySelectorAll: () => nodes, querySelector: () => main, contains: (n) => nodes.indexOf(n) >= 0 };
    doc.querySelector = (sel) => (sel === '.ch-scrim' && doc.scrim ? {} : null);
    doc.querySelectorAll = () => [root];
    const listeners = [];
    const global = { addEventListener: (type, fn, cap) => listeners.push({ type, fn, cap }),
      getComputedStyle: () => ({ visibility: 'visible' }) };
    const ui = {};
    let ran = keys.length > 0;
    // setTimeout runs at once: the game's listeners have already run when the bubble handler does
    const ctx = vm.createContext({ ui, global, document: doc, setTimeout: (fn) => fn() });
    if (ran) {
      try { vm.runInContext(keys, ctx); } catch (e) { ran = false; ok(false, 'the core key code runs: ' + e.message); }
    }
    // Chogan.game's own arrow handler, which reads what the game's listeners did
    const game = slice(core, '    var walks = false, arrowFrom = null;', '\n    });\n');
    if (ran && game) {
      try { vm.runInContext(game, ctx); } catch (e) { ok(false, 'the game\'s arrow handler runs: ' + e.message); }
    }
    const press = (key, type) => {
      const ev = { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
        prevented: false, defaultPrevented: false, stopped: false,
        preventDefault() { ev.prevented = ev.defaultPrevented = true; }, stopImmediatePropagation() { ev.stopped = true; } };
      listeners.filter((l) => l.type === (type || 'keydown') && l.cap === true).forEach((l) => l.fn(ev));
      return ev;
    };
    // a key through the capture listeners, then the game's own listener, then the bubble ones
    const play = (key, gameKeys) => {
      const ev = press(key);
      if (ev.stopped) return ev;
      if (gameKeys) gameKeys(ev);
      listeners.filter((l) => l.type === 'keydown' && !l.cap).forEach((l) => l.fn(ev));
      return ev;
    };
    return { ui, doc, ran, press, play, game, listeners, help, back, fresh, full, easy, hard, gear, root };
  }
  const name = (n) => (n ? n.name : String(n));

  function testTvFocusStep() {
    head('Games: the arrows a game leaves alone move over its buttons (#1592)');
    ok(keys.length > 0, 'chogan.js has ui.kbStep, ui.gameStep, ui.backAgain and their key listeners');
    const p = page();
    ok(typeof p.ui.gameStep === 'function' && typeof p.ui.gameControls === 'function', 'the core has ui.gameStep and ui.gameControls');
    const step = (from, key) => (typeof p.ui.gameStep === 'function' ? name(p.ui.gameStep([p.root], from, key)) : 'missing');
    ok(step(null, 'ArrowDown') === 'easy', 'the first arrow lands on the game\'s first button, not the bar');
    ok(step(p.easy, 'ArrowRight') === 'hard' && step(p.hard, 'ArrowLeft') === 'easy', 'left and right move along a row of buttons');
    ok(step(p.easy, 'ArrowUp') === 'back', 'up from the game reaches the nearest bar button');
    ok(step(p.hard, 'ArrowRight') === 'gear', 'the gear at the end of the row is reached sideways');
    ok(step(p.gear, 'ArrowRight') === 'null', 'right at the end of a row stays, it does not jump up to the bar');
    ok(step(p.help, 'ArrowRight') === 'back', 'the bar is walked from Help to Back');
    ok(step(p.back, 'ArrowDown') === 'easy', 'down from the bar comes back to the game');
    p.easy.disabled = true;
    ok(step(p.back, 'ArrowDown') === 'hard', 'a disabled button is passed over');

    // the bar's own arrows run first, in the capture phase: Breakout steers with left and right
    const q = page();
    q.doc.activeElement = q.help;
    let ev = q.press('ArrowRight');
    ok(name(q.doc.activeElement) === 'back' && ev.prevented && ev.stopped, 'in the bar, right goes to Back and the game never sees the key');
    ok(q.back.ring === true, 'the focused button gets the ring class for WebViews without :focus-visible');
    ev = q.press('ArrowDown');
    ok(name(q.doc.activeElement) === 'easy', 'in the bar, down goes to the game\'s button under it');
    // Minesweeper sends every arrow to its board: on a button the core reached, the core goes first
    ev = q.press('ArrowRight');
    ok(ev.stopped && name(q.doc.activeElement) === 'hard', 'on a button the arrows reached, the next arrow is the core\'s, before the game\'s');
    ev = q.press('ArrowDown');
    ok(!ev.prevented && !ev.stopped && name(q.doc.activeElement) === 'hard', 'with nothing further that way the arrow goes back to the game');
    ev = q.press('ArrowLeft');
    ok(!ev.stopped, 'and the ones after it stay the game\'s');
    q.doc.activeElement = null;
    q.press('ArrowUp');
    q.easy.focus();
    ev = q.press('ArrowRight');
    ok(!ev.stopped, 'a button the game or the mouse focused keeps the game\'s arrows');
    q.doc.activeElement = q.back;
    q.press('ArrowDown');
    q.press('Enter');
    ev = q.press('ArrowRight');
    ok(name(q.doc.activeElement) === 'easy' && !ev.stopped, 'after OK pressed it, the button gives the arrows back (Ping Pong starts and steers)');
    q.doc.activeElement = q.full;
    q.doc.scrim = true;
    ev = q.press('ArrowLeft');
    ok(!ev.prevented && name(q.doc.activeElement) === 'full', 'with a dialog open the bar takes no arrow; the dialog has its own');

    // after the game's listeners: what they did with the arrow decides
    const g = page();
    ok(g.game.length > 0, 'Chogan.game has the arrow handler that runs after the game\'s listeners');
    g.play('ArrowDown');
    ok(name(g.doc.activeElement) === 'easy', 'an arrow no game listener used moves the focus to the game\'s first button');
    g.play('ArrowRight');
    ok(name(g.doc.activeElement) === 'hard', 'and on along the row');
    // Chess and Sudoku draw their own cursor and take every arrow: the focus never moves
    const c = page();
    c.play('ArrowUp', (e) => e.preventDefault());
    c.play('ArrowLeft', (e) => e.preventDefault());
    ok(c.doc.activeElement === null, 'a game that takes the arrows for its own cursor keeps them');
    // a canvas game started from its button jumps with up: the focus stays on that button
    const j = page();
    j.easy.focus();
    j.play('ArrowUp', (e) => e.preventDefault());
    ok(name(j.doc.activeElement) === 'easy', 'a game that took the arrow without ever moving the focus keeps it, even on a button');
    // Minesweeper walks the real focus over its cells and stops at the top row
    const w = page();
    const walk = (to) => (e) => { e.preventDefault(); if (to) to.focus(); };
    w.play('ArrowDown', walk(w.easy));
    ok(name(w.doc.activeElement) === 'easy', 'a game that walks the focus itself is followed, not overruled');
    w.play('ArrowRight', walk(w.hard));
    ok(name(w.doc.activeElement) === 'hard', 'the game\'s own step stays the game\'s');
    w.play('ArrowUp', walk(null));
    ok(name(w.doc.activeElement) === 'back', 'at the edge of its walk, up goes on to the game bar');
    w.play('ArrowDown');
    ok(name(w.doc.activeElement) === 'easy', 'down from the bar comes back to the board');
    const ev2 = w.play('ArrowRight', walk(w.hard));
    ok(name(w.doc.activeElement) === 'hard' && !ev2.stopped, 'a cell the game walked to is the game\'s again, not the core\'s');
  }

  function testTvFocusEnter() {
    head('Games: OK presses the button the arrows reached (#1592)');
    const p = page();
    ok(p.listeners.some((l) => l.type === 'keydown' && l.cap === true), 'the core listens to keys in the capture phase, before any game');
    p.doc.activeElement = p.easy;
    let ev = p.press('Enter');
    ok(ev.stopped && !ev.prevented, 'Enter on a focused game button goes to the button, not to the game (its click still happens)');
    p.doc.activeElement = p.back;
    ev = p.press('Enter');
    ok(ev.stopped, 'Enter on the bar\'s Back is the button\'s too');
    p.doc.scrim = true;
    ev = p.press('Enter');
    ok(!ev.stopped, 'with a dialog open Enter is the dialog\'s');
    p.doc.scrim = false;
    p.doc.activeElement = null;
    ev = p.press('Enter');
    ok(!ev.stopped, 'with no button focused Enter stays the game\'s (a move, a launch)');
    p.doc.activeElement = p.easy;
    ev = p.press(' ');
    ok(!ev.stopped, 'Space stays the game\'s: canvas games jump and launch with it');
    ok(/\.ch-kbfocus\s*\{[^}]*outline:\s*3px solid var\(--c-accent\)/.test(css), 'chogan.css draws the ring for .ch-kbfocus (no :focus-visible before Chrome 86)');
  }

  function testTvBackAgain() {
    head('Games: a second Back leaves a game that kept the first (#1593)');
    const p = page();
    const again = p.ui.backAgain;
    ok(typeof again === 'function', 'the core has ui.backAgain');
    const go = (kept, now) => (typeof again === 'function' ? again(kept, now) : 'missing');
    ok(go(false, 1000) === true, 'Back the game did not keep leaves at once');
    ok(go(true, 1000) === false, 'Back the game kept (a pause, a selection) stays in the game');
    ok(go(true, 2200) === true, 'a second Back 1.2 s later leaves');
    ok(go(true, 5000) === false && go(true, 6600) === false, 'a second Back after more than 1.5 s counts as a first one again');
    go(false, 9000);
    go(true, 10000);
    p.press('ArrowRight');
    ok(go(true, 10300) === false, 'a move between two erases starts over: Sudoku erase, move, erase stays');
    go(true, 11000);
    p.press('pointerdown', 'pointerdown');
    ok(go(true, 11200) === false, 'a touch between two Backs starts over too');
    go(false, 11900);
    go(true, 12000);
    p.press('Escape');
    ok(go(true, 12400) === true, 'Back itself does not reset the count');
    ok(/if \(ui\.backAgain\(e\.defaultPrevented, Date\.now\(\)\)\) backBtn\.click\(\);/.test(core), 'the game\'s Back shortcut asks ui.backAgain whether to leave');

    // Pet Game swallowed every key in a capture listener, so the core never heard Back
    const petKeys = slice(pet, "  window.addEventListener('keydown', function (e) {\n    if (document.querySelector('.ch-scrim')) return;", '\n  }, true);\n');
    ok(petKeys.length > 0, 'Pet Game\'s key listener was found');
    let fn = null;
    try {
      vm.runInNewContext(petKeys, { window: { addEventListener: (t, f) => { fn = f; } }, document: { querySelector: () => null }, S: null });
    } catch (e) { ok(false, 'Pet Game\'s key listener runs: ' + e.message); }
    const petPress = (key) => {
      const ev = { key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, stopped: false, prevented: false,
        stopImmediatePropagation() { ev.stopped = true; }, preventDefault() { ev.prevented = true; } };
      if (fn) fn(ev);
      return ev;
    };
    ok(fn && !petPress('Escape').stopped && !petPress('Backspace').stopped, 'Pet Game lets Escape and Backspace reach the core');
    const a = petPress('a');
    ok(fn && a.stopped && a.prevented, 'Pet Game still keeps every other key (a paw pops a critter)');
    ok(fn && petPress('Escape').prevented, 'Pet Game\'s Back still pops a critter, so the core sees it as kept');
  }

  // the menu's own step over the cards (#206), moved here from tools/test.js with #1592: the
  // menu now calls the core's ui.kbStep
  function testTvMenuStep() {
    head('Keyboard: the menu steps over its cards with the core\'s ui.kbStep (#206, #1592)');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const stepAt = core.indexOf('  ui.kbStep = function');
    ok(stepAt > 0, 'ui.kbStep found in the core');
    const C = { ui: {} };
    try { vm.runInNewContext(core.slice(stepAt, core.indexOf('\n  };\n', stepAt) + 6), { ui: C.ui }); }
    catch (e) { ok(false, 'ui.kbStep did not run: ' + e.message); }
    const at = menu.indexOf('function kbStep(from, key) {');
    ok(at > 0, 'kbStep found in the menu');
    let depth = 0, end = at;
    for (let i = menu.indexOf('{', at); at > 0 && i < menu.length; i++) {
      if (menu[i] === '{') depth++;
      else if (menu[i] === '}' && --depth === 0) { end = i + 1; break; }
    }
    // A two-column grid of 100x80 cards, plus a wide hero above it
    const box = (name, left, top, w, h) => ({ name, getBoundingClientRect: () => ({ left, top, width: w, height: h }) });
    const hero = box('hero', 0, 0, 210, 60);
    const a = box('a', 0, 100, 100, 80), b = box('b', 110, 100, 100, 80);
    const c = box('c', 0, 190, 100, 80), d = box('d', 110, 190, 100, 80);
    const all = [hero, a, b, c, d];
    const app = { querySelectorAll: () => all };
    let kbStep = () => undefined;
    try { if (at > 0) kbStep = vm.runInNewContext('(function (app, C) { ' + menu.slice(at, end) + ' return kbStep; })', {})(app, C); }
    catch (e) { ok(false, 'kbStep did not run: ' + e.message); }
    const name = (n) => (n ? n.name : 'none');
    ok(name(kbStep(a, 'ArrowRight')) === 'b', 'right from the first card is its row neighbour');
    ok(name(kbStep(b, 'ArrowLeft')) === 'a', 'left goes back along the row');
    ok(name(kbStep(a, 'ArrowDown')) === 'c', 'down stays in the same column');
    ok(name(kbStep(d, 'ArrowUp')) === 'b', 'up stays in the same column');
    ok(name(kbStep(a, 'ArrowUp')) === 'hero', 'up from the top row reaches the daily card');
    ok(name(kbStep(c, 'ArrowDown')) === 'none', 'down from the last row stays put');
  }

  return { testTvFocusStep, testTvFocusEnter, testTvBackAgain, testTvMenuStep };
};
