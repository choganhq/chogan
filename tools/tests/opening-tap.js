'use strict';
// #1640: Shogi opens its promotion choice on pointerdown, so the same touch's click arrived on
// the new dialog and closed it (or pressed a button). Runs the core's own guard and ui.modal on
// a stub DOM and plays the events in the order a browser sends them.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testOpeningTap() {
    head('A dialog ignores the click of the tap that opened it (#1640)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const guard = core.match(/ {2}var presses = 0[\s\S]*?ui\.openingPress = [^\n]*\n/);
    const from = core.indexOf('  ui.modal = function');
    const modal = from < 0 ? '' : core.slice(from, core.indexOf('\n  };\n', from) + 6);
    ok(!!modal, 'chogan.js has ui.modal to run');
    ok(!!guard, 'chogan.js has the opening-press guard');
    if (!modal || !guard) return;

    const onWindow = {};
    const node = () => ({
      style: {}, classList: { add() {} }, parentNode: null, on: {},
      appendChild() {}, focus() {}, querySelector() { return null; },
      addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); },
      closest(s) { return s === '.ch-scrim' ? this.scrim || null : null; }
    });
    let scrim = null;
    const ctx = {
      Chogan: { t: (k) => k, feedback() {}, icon: node }, ui: {}, backStack: [], setTimeout: () => 0,
      el: (tag, a) => { const n = node(); if (a && a.class === 'ch-scrim') { scrim = n; n.scrim = n; } return n; },
      global: { addEventListener: (t, f) => (onWindow[t] = onWindow[t] || []).push(f) },
      readingNext: false, readingOpen() {}, readingClosed() {},
      document: { body: node(), addEventListener() {}, removeEventListener() {} }
    };
    vm.createContext(ctx);
    vm.runInContext(guard[0] + modal, ctx);

    const fire = (type, target, detail) => {
      let stopped = false;
      const e = { target, detail, preventDefault() {}, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; } };
      (onWindow[type] || []).forEach((f) => f(e));
      if (!stopped && target.on) (target.on[type] || []).forEach((f) => f(e));
      return !stopped;
    };
    const board = node();
    let closed = null;
    const open = () => { closed = null; ctx.ui.modal({ onClose: (v) => { closed = v; } }); return scrim; };
    const button = (s) => { const b = node(); b.scrim = s; return b; };

    fire('pointerdown', board);
    let s = open();
    fire('click', s, 1);
    ok(closed === null, 'the opening tap\'s click does not close it from the backdrop');
    fire('pointerdown', s);
    fire('click', s, 1);
    ok(closed === 'backdrop', 'a new tap on the backdrop still closes it');

    fire('pointerdown', board);
    s = open();
    ok(fire('click', button(s), 1) === false, 'nor does it press a button under the finger');
    ok(fire('click', button(s), 0) === true, 'a key or remote click (detail 0) passes');
    fire('pointerdown', s);
    ok(fire('click', button(s), 1) === true, 'and so does the next tap');

    fire('pointerdown', board);
    fire('click', board, 1);
    s = open(); // opened by a click handler or a timer: that press has had its click
    ok(fire('click', button(s), 1) === true, 'a dialog opened after the click guards nothing');
    fire('pointerdown', board);
    fire('pointercancel', board);
    s = open();
    ok(fire('click', button(s), 1) === true, 'nor does one after a cancelled press');
  }
  return { testOpeningTap };
};
