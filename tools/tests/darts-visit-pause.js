'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT } = T;
  // #1650: after the bot's third dart the state already names the person, so their card lit up,
  // but nothing can be thrown until the 1.7 s pause ends: a drag begun then did nothing at all.
  function testDartsVisitPause() {
    head('Darts: a card is lit only while its player can throw (#1650)');
    const E = loadEngine('darts', 'DartsEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/darts/index.html'), 'utf8');
    // a one-line function ends on its own line, a longer one at the next closing brace at its indent
    const fn = (name) => (new RegExp('\\n  function ' + name + '\\([^\\n]*\\}\\n').exec(html) || new RegExp('\\n  function ' + name + '\\([^]*?\\n  }\\n').exec(html) || [''])[0];
    const names = ['isBot', 'stop', 'later', 'startTurn', 'landed', 'drawPlayers', 'canAim'];
    const src = names.map(fn);
    const timing = (/\n  var VISIT_MS = \d+, BOT_DART_MS = \d+;\n/.exec(html) || [''])[0];
    ok(src.every((s) => s.length > 0) && timing.length > 0, 'the page\'s turn and card code is found (' + names.filter((n, i) => !src[i]).join(',') + ')');
    let pending = null;
    const el = (tag, a) => ({ cls: (a && a.class) || '', classList: { add() {} } });
    const sb = {
      E, el, marks: [], flight: null, timer: null, DAILY_DARTS: 60,
      C: { feedback() {}, t: () => '', num: String, achievements: { unlock() {} }, ui: { renamable() {} } },
      document: { querySelector: () => null },
      setTimeout: (f) => { pending = f; return 1; }, clearTimeout: () => { pending = null; },
      playersRow: { set innerHTML(v) { this.kids = []; }, appendChild(b) { this.kids.push(b); } },
      label: () => '', labelOf: () => '', scoreOf: () => 0, pname: () => '', canRename: () => false,
      save() {}, botThrow() {}, finish() {}
    };
    vm.createContext(sb);
    vm.runInContext(timing + src.join('') + '\nfunction render() { drawPlayers(); }\nthis.go = { landed: landed, startTurn: startTurn, canAim: canAim, G: function (g) { G = g; } };\nvar G;', sb);
    const lit = () => sb.playersRow.kids.map((b) => / dt-player--on/.test(b.cls));
    // the bot's visit: three low darts, so it neither busts nor wins
    const G = { mode: 'bot', level: 'medium', phase: 'busy', msg: '', done: false, s: E.newGame(2, 501) };
    G.s.turn = 1;
    sb.go.G(G);
    const one = E.land(0, 0, 0, () => 0.5).hit;
    ok(one.score > 0 && one.score < 60, 'a dart at the middle scores (' + one.score + ')');
    let fair = true, checked = 0;
    for (let d = 0; d < 3; d++) {
      sb.go.landed(0, 0, one);
      const on = lit();
      ok(on.length === 2, 'two cards are drawn after dart ' + (d + 1));
      // a lit card for the person must mean they can aim now
      if (on[0] !== sb.go.canAim()) fair = false;
      checked++;
    }
    ok(checked === 3 && G.s.turn === 0 && typeof pending === 'function', 'the bot\'s visit is over, the turn is the person\'s and the pause is running');
    ok(fair && !lit()[0], 'during the pause after the bot\'s visit the person\'s card is not lit, as no throw can start yet');
    pending();
    ok(lit()[0] && !lit()[1] && sb.go.canAim(), 'once the pause ends the person\'s card is lit and a drag aims');
  }
  return { testDartsVisitPause };
};
