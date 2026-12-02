'use strict';
// #1439 (xmha97): in the tips, help and game-over dialogs only Tab moved between buttons; the
// arrow keys did nothing, so a keyboard or TV remote could not get from Skip to Next or from
// Menu to New run. Runs the core's own ui.dialogStep and ui.modal key handler on boxes laid
// out as the reporter's screenshots.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testDialogArrows() {
    head('Dialogs: arrow keys move between their buttons (#1439)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const part = (from) => {
      const at = core.indexOf(from);
      const end = at < 0 ? -1 : core.indexOf('\n  };\n', at);
      return at < 0 || end < 0 ? '' : core.slice(at, end + 6);
    };
    const step = part('  ui.dialogStep = function');
    const modal = part('  ui.modal = function');
    ok(step.length > 0, 'chogan.js has ui.dialogStep');
    ok(modal.length > 0, 'chogan.js has ui.modal');

    const box = (name, left, top, w, h, extra) => Object.assign({ name, disabled: false, tabIndex: 0, getClientRects: () => [1],
      getBoundingClientRect: () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h }) }, extra || {});
    const holder = (items, first) => ({ querySelectorAll: () => items, querySelector: () => first || null });
    const ui = {};
    try { vm.runInNewContext(step, { ui }); } catch (e) { ok(false, 'ui.dialogStep runs: ' + e.message); }
    const go = (items, at, key, first) => {
      const n = ui.dialogStep ? ui.dialogStep(holder(items, first), at, key) : undefined;
      return n ? n.name : String(n);
    };

    // game over, as in the screenshot: close at the top, "See the board", then three buttons
    const x = box('close', 500, 40, 40, 40), see = box('see', 200, 600, 200, 40);
    const share = box('share', 50, 690, 150, 60), menu = box('menu', 210, 690, 150, 60), again = box('again', 370, 690, 180, 60);
    const over = [x, see, share, menu, again];
    ok(go(over, menu, 'ArrowRight') === 'again' && go(over, menu, 'ArrowLeft') === 'share', 'left and right move along the button row');
    ok(go(over, again, 'ArrowRight') === 'null' && go(over, share, 'ArrowLeft') === 'null', 'at the end of the row the key is left alone');
    ok(go(over, again, 'ArrowUp') === 'see' && go(over, see, 'ArrowUp') === 'close', 'up reaches "See the board", then the close button');
    ok(go(over, see, 'ArrowDown') === 'menu', 'down returns to the button under it');
    // the close button sits far right, above "See the board" and "New run": the next row wins
    const seeLeft = box('see', 30, 160, 200, 40), x2 = box('close', 500, 40, 40, 40);
    ok(go([x2, seeLeft, share, menu, again], x2, 'ArrowDown') === 'see', 'down goes to the next row, not past it');
    ok(go(over, again, 'ArrowDown') === 'null', 'down below the last row is left alone');

    // the tips: Skip and Next; in Persian Next is on the left
    const skip = box('skip', 30, 500, 240, 60), next = box('next', 280, 500, 240, 60);
    ok(go([skip, next], skip, 'ArrowRight') === 'next' && go([skip, next], next, 'ArrowLeft') === 'skip', 'tips: Skip and Next are reached by arrows');
    const skipFa = box('skip', 280, 500, 240, 60), nextFa = box('next', 30, 500, 240, 60);
    ok(go([skipFa, nextFa], skipFa, 'ArrowLeft') === 'next', 'right to left: the arrow follows the screen, not the order');

    // help: one Done button under a long list of keys; up keeps scrolling the list
    const done = box('done', 30, 900, 480, 60);
    ok(go([done], done, 'ArrowUp') === 'null', 'with nothing above, up keeps its own job');
    ok(go([done], null, 'ArrowRight', done) === 'done', 'focus outside the dialog comes back to its button');
    ok(go([], null, 'ArrowRight') === 'null', 'a dialog without controls takes no arrow');

    // the real key handler of ui.modal
    const listeners = [];
    const made = [];
    const node = (tag, attrs) => {
      const n = { tag, attrs: attrs || {}, style: {}, children: [], classList: { add() {} },
        appendChild(c) { this.children.push(c); }, addEventListener() {}, focus() {},
        querySelector() { return null; }, querySelectorAll() { return []; } };
      made.push(n);
      return n;
    };
    let active = null;
    const doc = {
      body: node('body'),
      addEventListener: (t, f) => { if (t === 'keydown') listeners.push(f); },
      removeEventListener() {},
      querySelectorAll: () => made.filter((n) => n.attrs.class === 'ch-scrim'),
      get activeElement() { return active; }
    };
    const ctx = {
      Chogan: { t: (k) => k, feedback() {}, icon: node }, ui, el: node, setTimeout: () => 0, global: {},
      backStack: [], readingNext: false, readingOpen() {}, readingClosed() {}, document: doc
    };
    let m = null;
    try {
      vm.createContext(ctx);
      vm.runInContext(modal, ctx);
      m = ui.modal({ title: 'Out of lives', closeButton: true, actions: [{ label: 'Menu' }, { label: 'New run', kind: 'primary' }] });
    } catch (e) { ok(false, 'ui.modal runs: ' + e.message); }
    ok(!!m && listeners.length === 1, 'the dialog listens for keys');
    if (!m || listeners.length !== 1) return;
    let focused = null;
    const a = box('a', 30, 500, 240, 60, { focus() { focused = 'a'; active = a; } });
    const b = box('b', 280, 500, 240, 60, { focus() { focused = 'b'; active = b; } });
    m.box.querySelectorAll = () => [a, b];
    m.box.querySelector = () => a;
    m.box.contains = (n) => n === a || n === b;
    const press = (key, target, extra) => {
      let prevented = false;
      listeners[0](Object.assign({ key, target: target || active, preventDefault() { prevented = true; } }, extra || {}));
      return prevented;
    };
    active = a;
    ok(press('ArrowRight') && focused === 'b', 'ArrowRight in the dialog moves the focus to the next button');
    ok(press('ArrowLeft') && focused === 'a', 'ArrowLeft moves it back');
    focused = null;
    ok(!press('ArrowLeft') && focused === null, 'at the row\'s end the key is not taken');
    ok(!press('ArrowRight', { tagName: 'INPUT' }) && focused === null, 'a text field keeps its arrows');
    ok(!press('ArrowRight', a, { ctrlKey: true }) && focused === null, 'Ctrl+arrow is left alone');
    ok(!press('ArrowRight', a, { defaultPrevented: true }) && focused === null, 'an arrow another handler took is left alone');
    made.push({ attrs: { class: 'ch-scrim' } });
    ok(!press('ArrowRight') && focused === null, 'only the top dialog moves the focus');

    // a game's document key handler registered before the dialog must step aside while a dialog
    // is open, or it takes the arrows first (Chinese chess, found by the independent check)
    const xq = fs.readFileSync(path.join(ROOT, 'www/games/xiangqi/index.html'), 'utf8');
    const kd = xq.indexOf("document.addEventListener('keydown', function (e) {");
    const arrow = xq.indexOf("k === 'ArrowLeft'", kd);
    const guard = xq.indexOf("if (document.querySelector('.ch-scrim')) return;", kd);
    ok(kd > 0 && guard > kd && guard < arrow, 'Chinese chess leaves the keys to an open dialog');
  }
  return { testDialogArrows };
};
