'use strict';
// #1594 (Android TV): in Blackjack, Pass It, Dominoes, Hamlet and Word Petals the buttons take the
// arrows since #1592, but OK on one of them rebuilt it (Hit, a hand's tiles, "Next word") or
// greyed it (Take while the bots play), so the focus fell to the page: the next OK did nothing
// and every move needed the arrows again. ui.keyFocus puts the focus back after the redraw.
// Runs the core's own function on boxes that behave like those games' buttons.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const core = read('www/lib/chogan.js');
  const at = core.indexOf('  ui.keyFocus = function');
  const end = at < 0 ? -1 : core.indexOf('\n  };\n', at);
  const code = at < 0 || end < 0 ? '' : core.slice(at, end + 6);

  // buttons in a box; `click(i, detail)` fires the box's capture listener like a press does
  function world() {
    const body = { name: 'body' };
    const doc = { body, activeElement: body, scrim: false, querySelector: (s) => (s === '.ch-scrim' && doc.scrim ? {} : null) };
    const ring = [];
    const mk = (name) => ({ name, disabled: false, hidden: false, tabIndex: 0,
      getClientRects() { return this.hidden ? [] : [1]; }, focus() { doc.activeElement = this; } });
    const box = { buttons: [], listeners: {},
      querySelectorAll(sel) { return box.only ? box.buttons.filter((b) => box.only.test(b.name)) : box.buttons; },
      addEventListener(type, fn) { box.listeners[type] = fn; } };
    const set = (names) => { box.buttons = names.map(mk); return box.buttons; };
    const click = (b, detail) => box.listeners.click({ target: { closest: () => b }, detail });
    const ui = {};
    const ctx = vm.createContext({ ui, document: doc, kbFocus: (n) => { ring.push(n.name); n.focus(); } });
    let ran = code.length > 0;
    ok(ran, 'chogan.js has ui.keyFocus');
    if (ran) { try { vm.runInContext(code, ctx); } catch (e) { ran = false; ok(false, 'ui.keyFocus runs: ' + e.message); } }
    return { ui, doc, box, set, click, ring, ran, mk };
  }
  const name = (w) => (w.doc.activeElement === w.doc.body ? 'body' : w.doc.activeElement.name);

  function testTvCardsHelper() {
    head('TV remote: the focus comes back after OK rebuilt or greyed a button (#1594)');
    // Blackjack: Hit, Stand, Advice are rebuilt after every card
    let w = world();
    if (w.ran) {
      const back = w.ui.keyFocus(w.box);
      let [hit] = w.set(['Hit', 'Stand', 'Advice']);
      hit.focus(); w.click(hit, 0);
      w.set(['Hit', 'Stand', 'Advice']); w.doc.activeElement = w.doc.body;
      ok(back() === true && name(w) === 'Hit', 'OK on Hit: the new Hit has the focus after the rebuild');
      ok(w.ring.length === 1, 'the core\'s ring helper is used (old WebViews have no :focus-visible)');
      // the hand ends: one button, Next hand, in the place of three
      w.click(w.box.buttons[0], 0);
      w.set(['Next hand']); w.doc.activeElement = w.doc.body;
      ok(back() && name(w) === 'Next hand', 'the hand ends: the focus goes on to Next hand');
    }
    // a touch must not draw a ring or take the focus
    w = world();
    if (w.ran) {
      const back = w.ui.keyFocus(w.box);
      const [a] = w.set(['Hit', 'Stand']);
      w.click(a, 1);
      w.set(['Hit', 'Stand']);
      ok(back() === false && name(w) === 'body', 'a tap (a click with a pointer) gives nothing back');
      w.click(w.box.buttons[0], 0);
      w.box.listeners.pointerdown();
      w.set(['Hit', 'Stand']);
      ok(back() === false && name(w) === 'body', 'a touch after the key press clears it');
    }
    // Pass It: both buttons go grey while the bots play, and the focus comes back when they are live
    w = world();
    if (w.ran) {
      const back = w.ui.keyFocus(w.box);
      const [take, pass] = w.set(['Take', 'Pass']);
      pass.focus(); w.click(pass, 0);
      take.disabled = pass.disabled = true;
      ok(back() === false && w.doc.activeElement === pass, 'while every button is grey there is nothing to focus (and nothing is lost)');
      w.doc.activeElement = w.doc.body; // the browser drops the focus from a grey button
      take.disabled = pass.disabled = false;
      ok(back() === true, 'the focus is not on a live button: it is given back');
      ok(name(w) === 'Pass', 'on your turn it is on Pass again');
      // Pass is not allowed now: the nearest live button takes it
      w.click(pass, 0);
      pass.disabled = true; w.doc.activeElement = w.doc.body;
      ok(back() && name(w) === 'Take', 'a button greyed for good: the nearest live one');
    }
    // the focus is somewhere else, or a dialog is open: not taken
    w = world();
    if (w.ran) {
      const back = w.ui.keyFocus(w.box);
      const [a, b] = w.set(['Hit', 'Stand']);
      const gear = w.mk('Gear');
      w.click(a, 0);
      w.doc.activeElement = gear;
      ok(back() === false && name(w) === 'Gear', 'a focus the player moved to the gear is left there');
      w.doc.activeElement = w.doc.body; w.doc.scrim = true;
      ok(back() === false && name(w) === 'body', 'not while a dialog is open');
      w.doc.scrim = false; b.hidden = a.hidden = true;
      ok(back() === false, 'hidden buttons are never focused');
      a.hidden = false; w.doc.activeElement = b;
      ok(back() === true && name(w) === 'Hit', 'a hidden button that still holds the focus counts as lost');
      b.hidden = false; w.click(a, 0); w.doc.activeElement = b;
      ok(back() === false && name(w) === 'Stand', 'a live button that holds the focus keeps it');
    }
    // Word Petals: only the letters and the Next word button count, not the gear before them
    w = world();
    if (w.ran) {
      w.box.only = /^(wp-key|ch-btn)/;
      const back = w.ui.keyFocus(w.box, 'only');
      const all = w.set(['gear', 'ch-btn Next', 'wp-key Q', 'wp-key W']);
      w.click(all[1], 0);
      all[1].hidden = true; w.doc.activeElement = all[1];
      ok(back() && name(w) === 'wp-key Q', 'Next word is gone: the first letter has the focus, not the gear');
    }
  }

  function testTvCardsGames() {
    head('TV remote: Blackjack, Pass It, Dominoes, Hamlet and Petals ask for the focus after a redraw (#1594)');
    const src = (id) => read('www/games/' + id + '/index.html');
    const bj = src('blackjack'), pi = src('passit'), dm = src('dominoes'), hm = src('hamlet'), wp = src('petals');
    const cut = (s, from, to) => { const a = s.indexOf(from); const b = a < 0 ? -1 : s.indexOf(to, a); return a < 0 || b < 0 ? '' : s.slice(a, b); };
    ok(/var refocus = C\.ui\.keyFocus\(actions\);/.test(bj), 'Blackjack: the action buttons are watched');
    ok(/refocus\(\);/.test(cut(bj, 'function paintEnd', '/* ---')), 'Blackjack: the focus is given back after they were rebuilt');
    ok(/var refocus = C\.ui\.keyFocus\(acts\);/.test(pi), 'Pass It: Take and Pass are watched');
    ok(/refocus\(\);/.test(cut(pi, 'function renderSide', 'function fitSize')), 'Pass It: the focus is given back when they are live again');
    ok(/var refocus = C\.ui\.keyFocus\(hand\);/.test(dm), 'Dominoes: the hand is watched');
    ok(/if \(sel < 0\) refocus\(\);/.test(cut(dm, 'function render()', 'if (window.ResizeObserver)')),
      'Dominoes: the focus waits while a tile is lifted (the arrows choose its end then)');
    ok(/addEventListener\('click', function \(e\) \{ if \(e\.detail === 0\) kbOn = true; tapTile\(k\); \}\)/.test(dm),
      'Dominoes: OK on a tile shows the end that the next OK plays');
    ok(/var refocus = C\.ui\.keyFocus\(table\);/.test(hm), 'Hamlet: dice, buttons and rows are watched');
    ok(/refocus\(\);/.test(cut(hm, 'function render()', 'function fitSize')), 'Hamlet: the focus is given back after a row or a die went grey');
    ok(/var refocus = C\.ui\.keyFocus\(side, '\.wp-key, \.ch-btn'\);/.test(wp), 'Petals: the letters and Next word are watched');
    ok(/refocus\(\);/.test(cut(wp, 'function goNext', 'function finish')), 'Petals: the next word keeps the focus on the letters');
  }
  return { testTvCardsHelper, testTvCardsGames };
};
