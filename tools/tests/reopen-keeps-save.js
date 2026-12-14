'use strict';
// A reopened game has no undo history. Eight two-player games saved only while the history
// was not empty, so the first pause after "Continue" emptied the slot and lost the game.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testReopenKeepsSave() {
    head('A reopened game stays in its save slot');
    // the restore and autosave of each shipped page, run with the screen stubbed out
    ['apiary', 'corners', 'corridor', 'fourfold', 'fourrow', 'hex', 'linkup', 'pushout'].forEach((id) => {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
      const block = (from, to) => {
        const i = html.indexOf(from), j = html.indexOf(to, i);
        return i < 0 || j < 0 ? '' : html.slice(i, j + to.length);
      };
      const restore = block('  function restore(g) {', '\n  }');
      const autosave = block('  ctx.autosave(function () {', '\n  });');
      const started = (html.match(/^ {2}function started\(\) \{.*\}$/m) || [''])[0];
      let save = null;
      const box = {
        C: { now: () => 1000 }, E: { FLAGS: {}, posHash: () => 0 }, ctx: { autosave: (fn) => { save = fn; } },
        render: () => {}, maybeBot: () => {}, turnStart: () => {}
      };
      let out = null;
      if (restore && autosave) {
        vm.createContext(box);
        vm.runInContext('var G, sel, anim, fx, cur, mode, preview, msg;\n' + [started, autosave, restore].join('\n') +
          '\nrestore({ mode: "bot", level: "medium", moves: [1, 1], elapsed: 5, S: { turn: 0, pos: [0, 0], own: [0, 0, 0, 0] } });', box);
        out = save();
      }
      ok(out && out.inProgress !== false && out.g && out.g.S.turn === 0,
        id + ': a game just reopened is saved again, not thrown away');
    });
  }
  return { testReopenKeepsSave };
};
