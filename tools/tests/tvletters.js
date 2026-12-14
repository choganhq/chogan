'use strict';
// #1594 (Android TV): a remote has arrows and OK only. Tile Tunes took its lanes from the letters
// D F J K and the digits, so a remote could not play a tile. Five Letters' drawn keyboard let go
// of the focus on every press, so after each letter the arrows started again from the gear. A
// Playwright run with arrows and Enter only proves both on the pages; these groups run the same
// game code against fakes, so they fail on the old code and need no browser.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const read = (id) => fs.readFileSync(path.join(ROOT, 'www/games/' + id + '/index.html'), 'utf8');
  const slice = (src, from, to) => {
    const at = src.indexOf(from);
    const end = at < 0 ? -1 : src.indexOf(to, at);
    return at < 0 || end < 0 ? '' : src.slice(at, end + to.length);
  };

  function testTvTileTunesArrows() {
    head('Tile Tunes: the arrows play the lanes (#1594)');
    const html = read('tiletunes');
    const code = slice(html, "  var KEYS = [['d', '1']", '\n  });\n');
    ok(code.length > 0, 'the key code is found');
    const run = (ev, o) => {
      const pressed = [];
      const state = Object.assign({ scrim: false, S: {}, ended: false }, o || {});
      let listener = null;
      const ctx = vm.createContext({
        window: { addEventListener: (t, fn) => { if (t === 'keydown') listener = fn; } },
        document: { querySelector: () => (state.scrim ? {} : null) },
        C: { keyIs: (e, ch) => e.key === ch },
        press: (lane) => pressed.push(lane), S: state.S, ended: state.ended
      });
      try { vm.runInContext(code, ctx); } catch (e) { ok(false, 'the key code runs: ' + e.message); return { pressed, prevented: false }; }
      const e = Object.assign({ key: '', code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, prevented: false,
        preventDefault() { this.prevented = true; } }, ev);
      if (listener) listener(e);
      return { pressed, prevented: e.prevented };
    };
    const lanes = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'].map((k) => run({ key: k }));
    ok(lanes.every((r, i) => r.pressed.length === 1 && r.pressed[0] === i), 'left, down, up, right play lanes 0 to 3');
    ok(lanes.every((r) => r.prevented), 'an arrow that played a lane does not scroll the page');
    ok(run({ key: 'ArrowLeft', ctrlKey: true }).pressed.length === 0, 'a Ctrl arrow is left alone');
    ok(run({ key: 'ArrowLeft', repeat: true }).pressed.length === 0, 'a held arrow plays one tile');
    ok(run({ key: 'ArrowLeft' }, { scrim: true }).pressed.length === 0, 'a dialog on top takes the arrows');
    ok(run({ key: 'ArrowLeft' }, { ended: true }).pressed.length === 0, 'a finished song ignores them');
    ok(run({ key: 'd' }).pressed.join() === '0' && run({ key: 'k' }).pressed.join() === '3', 'the letters still play their lanes');
    ok(run({ key: '2', code: 'Digit2' }).pressed.join() === '1', 'the digits still play their lanes');
    ok(/kb\('\\u2190 \\u2193 \\u2191 \\u2192'/.test(html), 'the help lists the arrows beside the letters');
  }

  function testTvFiveLettersKeys() {
    head('Five Letters: a key pressed with OK keeps the focus (#1594)');
    const html = read('fiveletters');
    const fn = slice(html, '  function unstick(e) {', '\n');
    ok(fn.length > 0, 'the focus rule is found');
    const make = (detail) => {
      let blurred = 0;
      if (!fn) return null;
      const ctx = vm.createContext({});
      try { vm.runInContext(fn + '\nthis.unstick = unstick;', ctx); } catch (e) { ok(false, 'the focus rule runs: ' + e.message); return null; }
      if (typeof ctx.unstick !== 'function') return null;
      ctx.unstick({ detail, currentTarget: { blur() { blurred++; } } });
      return blurred;
    };
    ok(make(0) === 0, 'Enter on a key (a click with no pointer) leaves the focus on it');
    ok(make(1) === 1, 'a tap or a mouse click still lets go, so no key stays lit');
    ok(!/e\.currentTarget\.blur\(\); (press|enter|del)\(/.test(html), 'no key blurs itself before its job');
    ok((html.match(/unstick\(e\); (press\(ch\)|enter\(\)|del\(\))/g) || []).length === 3, 'a letter, Enter and delete all use it');
    const paint = slice(html, '  function paintKeys() {', '\n  function paintAll');
    ok(/ch-kbfocus/.test(paint), 'repainting the keys keeps the core\'s focus ring (WebViews without :focus-visible)');
  }

  return { testTvTileTunesArrows, testTvFiveLettersKeys };
};
