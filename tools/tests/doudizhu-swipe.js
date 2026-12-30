'use strict';
// #2015: cards could only be raised one tap at a time.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testDouDizhuSwipe() {
    head('Dou Dizhu: a sweep raises and lowers cards (#2015)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/doudizhu/index.html'), 'utf8');
    const m = /\/\* ==== SWIPE START ==== \*\/([\s\S]*?)\/\* ==== SWIPE END ==== \*\//.exec(html);
    ok(!!m, 'the page has the sweep block');
    if (!m) return;
    ok(/\.dz-hand \.ch-pcard \{ touch-action: none; \}/.test(html), 'a sweep on the cards is not taken for a scroll');
    ok(/if \(!\(e\.detail && sweep\.swept\(\)\)\) toggle\(c\);/.test(html), 'the click that ends a sweep does not turn a card back');
    const handlers = {};
    const on = (k, f) => { handlers[k] = f; };
    const box = { addEventListener: on }, win = { addEventListener: on };
    // five cards, each a 30 px strip; nothing above or below the row
    let picked = [], can = true;
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(m[1], ctx);
    const s = ctx.swipeSelect(box, win, {
      cardAt: (x, y) => (y >= 0 && y < 80 && x >= 0 && x < 150 ? 10 + Math.floor(x / 30) : null),
      isOn: (c) => picked.includes(c),
      set: (c, v) => { if (picked.includes(c) !== v) picked = v ? picked.concat(c) : picked.filter((x) => x !== c); },
      can: () => can
    });
    const ev = (type, x, y = 40, id = 1) => handlers[type]({ pointerId: id, clientX: x, clientY: y, button: 0, isPrimary: true });
    const sorted = () => picked.slice().sort().join();
    ev('pointerdown', 10); ev('pointermove', 14); ev('pointerup', 14);
    ok(!picked.length && !s.swept(), 'a tap with a little jitter is left to the click');
    ev('pointerdown', 10); ev('pointermove', 100); ev('pointerup', 100);
    ok(sorted() === '10,11,12,13' && s.swept(), 'one fast move raises every card on the way (' + sorted() + ')');
    ev('pointerdown', 40); ev('pointermove', 70); ev('pointermove', 40); ev('pointerup', 40);
    ok(sorted() === '10,13', 'starting on a raised card lowers the cards, and going back does not raise them again (' + sorted() + ')');
    ev('pointerdown', 10); ev('pointerup', 10);
    ok(!s.swept(), 'the next press is a tap again');
    ev('pointermove', 140);
    ok(sorted() === '10,13', 'after the finger is up, moving does nothing');
    ev('pointerdown', 40); ev('pointermove', 140, 40, 2);
    ok(sorted() === '10,13', 'a second finger does not sweep');
    ev('pointercancel', 40); ev('pointermove', 140);
    ok(sorted() === '10,13', 'a cancelled touch ends the sweep');
    let prevented = 0;
    const move = () => handlers.touchmove({ preventDefault: () => { prevented++; } });
    ev('pointerdown', 40); move(); ev('pointerup', 40); move();
    ok(prevented === 1, 'a sweep is no fling: its touch moves are taken, others are left alone (' + prevented + ')');
    can = false;
    ev('pointerdown', 40); ev('pointermove', 140); ev('pointerup', 140);
    ok(sorted() === '10,13', 'no sweep outside the play or under a window');
  }
  return { testDouDizhuSwipe };
};
