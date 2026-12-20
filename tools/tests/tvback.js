'use strict';
// #1596 (Android TV, the owner's rule of 2026-12-13): most remotes have no Menu key, so in the
// games that keep every arrow for their cursor the bar stayed out of reach. Now Back the game
// has nothing to close for puts the focus on the bar's Back button, and Back there leaves: two
// presses always leave. Android forwards the remote's Menu key, which Chromium keeps from the
// page. Runs the core's own key code, and the game's Back shortcut, on boxes laid out like a
// game page, with a game listener that takes every arrow and Enter for its cursor.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const java = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/io/github/choganhq/chogan/MainActivity.java'), 'utf8');
  const slice = (src, from, to, after) => {
    const at = src.indexOf(from);
    const end = at < 0 ? -1 : src.indexOf(to, Math.max(at, after || 0));
    return at < 0 || end < 0 ? '' : src.slice(at, end + to.length);
  };
  // the core's key code up to its last touch listener (main's ends one listener earlier)
  const lastTouch = ["touchLast = e.pointerType !== 'mouse'; }, true);\n", 'menuOn = false; menuFrom = null; }, true);\n']
    .map((m) => core.indexOf(m)).filter((i) => i >= 0)[0];
  const keys = lastTouch === undefined ? '' : slice(core, '  ui.kbStep = function', '}, true);\n', lastTouch);
  const dismiss = slice(core, '  var backStack = [];\n  Chogan.dismissTop = function () {', '\n  };\n');
  const arrows = slice(core, '    var walks = false, arrowFrom = null;', '\n    });\n');
  // the game bar's Escape and Backspace shortcut (#206, #1593)
  const back = slice(core, "    global.addEventListener('keydown', function (e) {\n      if (standalone) return;", '\n    });\n');

  function page(o) {
    o = o || {};
    const body = { name: 'body', tagName: 'BODY', closest: () => null, blur() {} };
    const doc = { activeElement: body, body, scrim: false };
    doc.documentElement = { contains: () => true };
    const box = (name, left, top, w, h, where, tag) => {
      const n = { name, tagName: tag || 'BUTTON', disabled: false, tabIndex: 0, where, ring: false, clicks: 0, shown: true,
        getClientRects: () => (n.shown ? [1] : []),
        getBoundingClientRect: () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h }),
        closest: (sel) => (sel === '.ch-gamebar' ? (where === 'bar' ? n : null) : /ch-gameroot/.test(sel) ? root : null),
        matches: () => true,
        hasAttribute: () => false,
        focus() { doc.activeElement = n; },
        blur() { if (doc.activeElement === n) doc.activeElement = body; },
        click() { n.clicks++; },
        classList: { add() { n.ring = true; }, remove() { n.ring = false; } },
        addEventListener() {}, scrollIntoView() {} };
      return n;
    };
    // the bar on top: Back, Help, New game; the game's gear and a number pad under the board
    const backBtn = box('back', 0, 0, 60, 60, 'bar'), help = box('help', 70, 0, 60, 60, 'bar');
    const fresh = box('new', 1780, 0, 60, 60, 'bar');
    const gear = box('gear', 1780, 200, 60, 60, 'main');
    const pad = box('pad', 800, 900, 60, 60, 'main');
    const field = box('field', 400, 900, 200, 60, 'main', 'INPUT');
    // a board the game focuses itself and listens on; it is not one of the controls
    const board = box('board', 600, 100, 600, 600, 'main');
    const nodes = [backBtn, help, fresh, gear, pad].concat(o.field ? [field] : []);
    const main = { contains: (n) => !!n && n.where === 'main' };
    const root = { querySelectorAll: () => nodes.filter((n) => n.shown), querySelector: () => main, contains: (n) => !!n && n.where !== undefined };
    doc.querySelector = (sel) => (sel === '.ch-scrim' && doc.scrim ? {} : null);
    doc.querySelectorAll = () => [root];
    const listeners = [];
    const global = { addEventListener: (type, fn, cap) => listeners.push({ type, fn, cap }),
      getComputedStyle: () => ({ visibility: 'visible' }) };
    if (!o.web) global.Capacitor = {};
    if (o.coarse !== undefined) global.matchMedia = (q) => ({ matches: q === '(pointer: coarse)' && o.coarse });
    const ui = {}, Chogan = {};
    let ran = keys.length > 0 && back.length > 0;
    const ctx = vm.createContext({ ui, Chogan, global, document: doc, setTimeout: (fn) => fn(),
      standalone: !!o.standalone, backBtn });
    for (const src of [keys, dismiss, arrows]) {
      if (!ran || !src) continue;
      try { vm.runInContext(src, ctx); } catch (e) { ran = false; ok(false, 'the core key code runs: ' + e.message); }
    }
    // Chogan.game hands its Back button to the core; then the game bar's Back shortcut
    if (ran) {
      try {
        if (!o.standalone) vm.runInContext('gameBack = backBtn;', ctx);
        vm.runInContext(back, ctx);
      } catch (e) { ran = false; ok(false, 'the game bar\'s Back shortcut runs: ' + e.message); }
    }
    // the game: every arrow moves its cursor, Enter plays a move; `keeps` says which Back it keeps
    const cursor = { x: 3, y: 3, moves: 0, kept: 0 };
    let keeps = o.keeps || (() => false);
    const gameKeys = (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) { e.preventDefault(); cursor.x += d[0]; cursor.y += d[1]; }
      if (e.key === 'Enter') { e.preventDefault(); cursor.moves++; }
      if ((e.key === 'Escape' || e.key === 'Backspace') && keeps(e)) { e.preventDefault(); cursor.kept++; }
    };
    const play = (key, extra) => {
      const ev = Object.assign({ key, target: doc.activeElement, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
        defaultPrevented: false, stopped: false,
        preventDefault() { ev.defaultPrevented = true; }, stopImmediatePropagation() { ev.stopped = true; } }, extra || {});
      // Enter on a focused button clicks it: the browser's default, which only preventDefault stops
      const click = () => { if (key === 'Enter' && !ev.defaultPrevented && doc.activeElement.click) doc.activeElement.click(); };
      for (const l of listeners.filter((l) => l.type === 'keydown' && l.cap === true)) { l.fn(ev); if (ev.stopped) { click(); return ev; } }
      gameKeys(ev);
      listeners.filter((l) => l.type === 'keydown' && !l.cap).forEach((l) => l.fn(ev));
      click();
      return ev;
    };
    const touch = (type) => listeners.filter((l) => l.type === 'pointerdown').forEach((l) => l.fn({ pointerType: type || 'touch' }));
    const top = () => (typeof Chogan.dismissTop === 'function' ? Chogan.dismissTop() : 'missing');
    return { ui, Chogan, doc, ran, play, touch, top, cursor, body, back: backBtn, help, fresh, gear, pad, field, board,
      keep: (fn) => { keeps = fn; } };
  }
  const name = (n) => (n ? n.name : String(n));

  function testTvBackToBar() {
    head('Games: the first Back puts the focus on the bar, the second leaves (#1596)');
    ok(keys.length > 0 && dismiss.length > 0 && arrows.length > 0 && back.length > 0,
      'chogan.js has the key listeners, Chogan.dismissTop, the game\'s arrow handler and its Back shortcut');
    const p = page();
    ok(p.ran && typeof p.ui.backToBar === 'function', 'the core has ui.backToBar');

    // a cursor game with nothing to close: Escape goes to the bar, not out
    p.play('ArrowRight');
    let ev = p.play('Escape');
    ok(name(p.doc.activeElement) === 'back' && p.back.ring === true, 'Escape puts the focus ring on the bar\'s Back button');
    ok(p.back.clicks === 0, 'the first Escape does not leave');
    ev = p.play('ArrowRight');
    ok(name(p.doc.activeElement) === 'help' && ev.stopped && p.cursor.x === 4, 'then the arrows walk the bar, the cursor stays');
    p.doc.activeElement = p.fresh;
    p.play('ArrowDown');
    ok(name(p.doc.activeElement) === 'gear', 'down from the bar reaches the gear beside the board');
    p.play('Enter');
    ok(p.gear.clicks === 1 && p.cursor.moves === 0, 'Enter presses the gear, it plays no move');
    ev = p.play('Escape');
    ok(p.back.clicks === 1 && ev.stopped && p.cursor.kept === 0, 'Escape on the bar presses Back: the game is left');

    // #1779: on the web one Escape leaves at once
    const w = page({ web: true });
    w.play('ArrowRight');
    w.play('Escape');
    ok(w.back.clicks === 1, 'on the web a single Escape leaves the game (#1779)');
    const wb = page({ web: true });
    wb.play('Backspace');
    ok(wb.back.clicks === 1, 'on the web a single Backspace leaves too (#1779)');

    // Back, Back, from a fresh game page
    const f = page();
    f.play('Escape');
    f.play('Escape');
    ok(f.back.clicks === 1, 'Escape, Escape leaves');
    const s = page();
    s.play('Backspace');
    ok(name(s.doc.activeElement) === 'back' && s.back.clicks === 0, 'Backspace goes to the bar first too');
    s.play('Backspace');
    ok(s.back.clicks === 1, 'and a second Backspace leaves');

    // a game that keeps every Back (Pet Game pops a critter) still leaves on the second (#1593)
    const k = page({ keeps: () => true });
    k.play('Escape');
    ok(k.back.clicks === 0 && k.doc.activeElement === k.body && k.cursor.kept === 1, 'a Back the game kept stays in the game and does not move the focus');
    k.play('Escape');
    ok(k.back.clicks === 1, 'the second press leaves anyway: two presses always leave');
    // a game that closes a selection with the first Back, then has nothing to close
    let sel = true;
    const c = page({ keeps: () => { const was = sel; sel = false; return was; } });
    c.play('Escape');
    ok(c.back.clicks === 0 && c.cursor.kept === 1, 'Back closes the game\'s selection first');
    c.play('Escape');
    ok(c.back.clicks === 1, 'a second Back right after it leaves, as before (#1593)');

    // the bar hands the focus back
    const d = page();
    d.board.focus();
    d.play('Escape');
    ok(name(d.doc.activeElement) === 'back', 'from a focused board Escape also goes to the bar');
    d.play('ArrowDown');
    d.play('ArrowDown');
    ok(name(d.doc.activeElement) === 'board', 'Down past the last control gives the focus back to the board');
    d.play('ArrowLeft');
    ok(d.cursor.x === 2, 'and the arrows are the cursor\'s again');
    d.play('Escape');
    ok(name(d.doc.activeElement) === 'back' && d.back.clicks === 0, 'the next Escape goes to the bar again, not out');
    d.play('ContextMenu');
    ok(name(d.doc.activeElement) === 'board' && d.back.clicks === 0, 'the Menu key on the bar returns to the game');
    d.play('Escape');
    d.touch('touch');
    d.doc.activeElement = d.body;
    d.play('ArrowRight');
    ok(d.cursor.x === 3 && d.back.clicks === 0, 'a touch ends the bar\'s turn');

    // a held Back does not leave by its repeats
    const h = page();
    h.play('Escape');
    ev = h.play('Escape', { repeat: true });
    ok(h.back.clicks === 0 && ev.stopped && name(h.doc.activeElement) === 'back', 'a held Escape stays on the bar; its repeats do nothing');

    // dialogs, a hidden bar, a shortcut's game, a text field
    const g = page();
    g.doc.scrim = true;
    g.play('Escape');
    ok(g.doc.activeElement === g.body && g.back.clicks === 0, 'with a dialog open Escape is the dialog\'s');
    const x = page();
    x.back.shown = false;
    x.play('Escape');
    ok(x.back.clicks === 1, 'with the Back button off screen the first Escape leaves, as before');
    const t = page({ field: true });
    t.play('Escape');
    t.field.focus();
    ev = t.play('Backspace');
    ok(t.back.clicks === 0 && !ev.stopped, 'Backspace in a text field the bar walk reached is the field\'s');
  }

  function testTvBackAndroid() {
    head('Android: the hardware Back goes to the bar first on a TV, and leaves at once on a phone (#1596)');
    // MainActivity asks Chogan.dismissTop(): true keeps the app where it is, false goes back
    const p = page();
    ok(p.top() === true && name(p.doc.activeElement) === 'back' && p.back.ring, 'a remote\'s Back with nothing open puts the focus on the bar\'s Back');
    ok(p.top() === false && p.back.clicks === 0, 'the second Back is the app\'s: it leaves the game');
    ok(p.top() === true, 'and the mode is over: a later Back would go to the bar again');
    const w = page();
    w.play('ArrowRight');
    w.play('ArrowRight');
    ok(w.top() === true && w.cursor.x === 5, 'after the board cursor moved, Back goes to the bar');
    // a phone: Back leaves at once, as it did before
    const ph = page({ coarse: true });
    ok(ph.top() === false && ph.doc.activeElement === ph.body, 'on a touch screen, before any input, Back leaves at once');
    const tv = page({ coarse: false });
    ok(tv.top() === true, 'without a touch screen (a TV) it goes to the bar');
    const tt = page();
    tt.touch('touch');
    ok(tt.top() === false, 'after a touch Back leaves at once');
    tt.play('ArrowDown');
    ok(tt.top() === true, 'after a D-pad key it goes to the bar again');
    const ms = page();
    ms.touch('mouse');
    ok(ms.top() === true, 'a mouse click does not count as a touch');
    const sa = page({ standalone: true });
    ok(sa.top() === false, 'a game opened from a shortcut has no Back button: Back leaves as before');
    const dl = page();
    dl.doc.scrim = true;
    ok(dl.top() === false && dl.doc.activeElement === dl.body, 'a dialog that cannot be dismissed keeps Back as it was');
  }

  function testTvMenuKeyAndroid() {
    head('Android: the remote\'s Menu key reaches the page (#1596)');
    ok(/^\s*Chogan\.ui = ui;/m.test(core), 'the core makes Chogan.ui public');
    const code = java.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    ok(/^import android\.view\.KeyEvent;$/m.test(code), 'MainActivity imports KeyEvent');
    const m = code.match(/@Override\s+public boolean dispatchKeyEvent\(KeyEvent event\) \{([\s\S]*?)\n {4}\}\n/);
    ok(!!m, 'MainActivity overrides dispatchKeyEvent');
    const body = m ? m[1] : '';
    ok(/if \(event\.getKeyCode\(\) == KeyEvent\.KEYCODE_MENU\b/.test(body), 'it looks at KEYCODE_MENU only');
    ok(/event\.getAction\(\) == KeyEvent\.ACTION_UP[\s\S]*?evaluateJavascript\(\s*"window\.Chogan && Chogan\.ui && Chogan\.ui\.menuKey && Chogan\.ui\.menuKey\(\)", null\)/.test(body),
      'on key up it calls Chogan.ui.menuKey in the page');
    ok(/KEYCODE_MENU[\s\S]*?return true;\s*\}\s*return super\.dispatchKeyEvent\(event\);\s*$/.test(body), 'it keeps the Menu key and hands every other key on');
    ok((body.match(/evaluateJavascript/g) || []).length === 1, 'nothing else is sent to the page');
    // the file still balances: one stray brace breaks the CI build, which this laptop cannot run
    const bare = code.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
    const opens = (bare.match(/\{/g) || []).length, closes = (bare.match(/\}/g) || []).length;
    ok(opens > 0 && opens === closes, 'MainActivity\'s braces balance (' + opens + ' / ' + closes + ')');
    const parens = (bare.match(/\(/g) || []).length;
    ok(parens > 0 && parens === (bare.match(/\)/g) || []).length, 'and its parentheses too');
    // the call it makes works in the page: Menu from a cursor game goes to the bar
    const p = page();
    ok(typeof p.ui.menuKey === 'function' && p.ui.menuKey() === true && name(p.doc.activeElement) === 'back', 'Chogan.ui.menuKey() puts the focus on the bar');
  }

  // Shogi and Xiangqi kept every Escape (it hid the cursor), so a remote's Back never reached the bar
  function testTvBackBoardGames() {
    head('Games: Shogi and Xiangqi keep Escape only to drop a selection (#1596)');
    const cases = [
      ['shogi', "    if (k === 'Escape') {", ' return; }', null, { f: 0, r: 0 }],
      ['xiangqi', "    if (k === 'Escape') {", '\n      return;\n    }', -1, 40],
    ];
    for (const [id, from, to, none, picked] of cases) {
      const src = fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
      const code = slice(src, from, to);
      ok(code.length > 0, id + '\'s Escape branch was found');
      const press = (sel) => {
        const ev = { prevented: false, preventDefault() { ev.prevented = true; } };
        const box = { k: 'Escape', e: ev, sel, kbOn: true, targets: [1], render() {} };
        try { vm.runInNewContext('(function () {' + code + '})(); out = { sel: sel, kbOn: kbOn };', box); } catch (err) { ok(false, id + '\'s Escape branch runs: ' + err.message); }
        return { prevented: ev.prevented, out: box.out || {} };
      };
      const idle = press(none);
      ok(!idle.prevented, id + ': Escape with nothing picked is not kept, so it goes to the bar');
      ok(idle.out.kbOn === false, id + ': it still hides the board cursor');
      const drop = press(picked);
      ok(drop.prevented, id + ': Escape with a piece picked is kept (it drops the selection)');
      ok(drop.out.sel === none, id + ': and the selection is dropped');
    }
  }

  return { testTvBackToBar, testTvBackAndroid, testTvMenuKeyAndroid, testTvBackBoardGames };
};
