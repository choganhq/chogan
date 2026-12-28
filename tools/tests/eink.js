'use strict';
// #2002: the E-ink colour set, for e-readers. The reporter's screenshots showed the screen
// thresholding everything to black and white, so a tint, a soft line or a hue difference
// disappears; the set is pure black and white, has no animation, and the games whose
// boards lost information draw it another way. The palette blocks themselves are checked
// with the other palettes (tools/tests/palettes.js).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  // what early.js writes on <html> before the first paint for a saved settings object
  function early(settings) {
    const attrs = {};
    const sb = {
      localStorage: { getItem: () => JSON.stringify(settings) },
      document: { documentElement: { setAttribute: (k, v) => { attrs[k] = v; }, classList: { add: () => {} }, style: { setProperty: () => {} } } }
    };
    vm.runInNewContext(read('www/lib/early.js'), sb);
    return attrs;
  }

  function testEinkSet() {
    head('E-ink colour set: black and white, no animation (#2002)');
    const on = early({ colors: 'eink', motion: 'on' });
    ok(on['data-colors'] === 'eink', 'early.js applies the saved e-ink set before the first paint');
    ok(on['data-motion'] === 'off', 'e-ink turns animations off before the first paint, even with them set to On');
    ok(early({ colors: 'contrast', motion: 'auto' })['data-motion'] === undefined, 'High contrast leaves animations as they were');

    const js = read('www/lib/chogan.js');
    const ap = (js.match(/Chogan\.applyMotion = function \(\) \{[\s\S]*?\n  \};/) || [''])[0];
    ok(ap.length > 0, 'Chogan.applyMotion exists');
    const attrs = {};
    const sb = {
      Chogan: {}, state: { settings: {} },
      document: { documentElement: { setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; } } }
    };
    vm.runInNewContext(ap, sb);
    const motion = (colors, m) => { sb.state.settings = { colors, motion: m }; sb.Chogan.applyMotion(); return attrs['data-motion']; };
    ok(motion('eink', 'on') === 'off' && motion('eink', 'auto') === 'off', 'e-ink keeps animations off whatever the animation setting says');
    ok(motion('default', 'auto') === undefined && motion('default', 'on') === 'on', 'leaving e-ink gives the animation setting back');
    ok(/Chogan\.setColors = function[\s\S]{0,300}?Chogan\.applyMotion\(\);/.test(js), 'choosing the set applies the animation change at once');
    ok(/\{ id: 'eink', key: 'colorsEink' \}/.test(read('www/index.html')), 'the Profile offers the E-ink set');
    const named = (js.match(/colorsEink: '[^']+'/g) || []).length;
    ok(LOCALE_CODES.length > 0 && named === LOCALE_CODES.length, 'every language names the set (' + named + '/' + LOCALE_CODES.length + ')');

    const css = read('www/lib/chogan.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const block = (css.match(/(?:^|\n):root\[data-colors="eink"\],[^{]*\{([^}]*)\}/) || ['', ''])[1];
    const token = (name) => ((block.match(new RegExp('--c-' + name + ':\\s*(#[0-9A-Fa-f]{6})')) || [])[1] || '').toUpperCase();
    ['bg', 'surface', 'surface-2'].forEach((n) => ok(token(n) === '#FFFFFF', 'e-ink --c-' + n + ' is white'));
    ['line', 'text', 'text-dim'].forEach((n) => ok(token(n) === '#000000', 'e-ink --c-' + n + ' is black'));
    ok(/html\[data-colors="eink"\] \.ch-seg\.ch-seg button\[aria-selected="true"\]/.test(css), 'the chosen segment is inverted, also in the dark theme');
    ok(/html\[data-colors="eink"\] \.ch-pcard\.ch-pcard\[class\*="-no"\]/.test(css), 'a card that cannot be played is dashed, not faded');
    const flat = (css.match(/html\[data-colors="eink"\]\[data-colors\] \{([^}]*)\}/) || ['', ''])[1];
    const shadows = [...flat.matchAll(/--sh-[\w-]+: ([^;]+);/g)].map((m) => m[1]);
    ok(shadows.length === 7 && shadows.every((s) => /^0 0 0 (0 transparent|[12]px var\(--c-line\))$/.test(s)), 'e-ink shadows have no blur or offset (' + shadows.length + ' tokens)');
  }

  // the boards that stayed grey or told two things apart by hue alone when screenshotted in this set
  const DRAWN = ('aadupuli airhockey apiary backgammon blockdrop breakout carrom chain checkers chess circuit claw corners corridor ' +
    'cricket crossing dicelands dominoes dots doubles eggs eightball fitten football fourfold fourrow gemcave go gomoku goose ' +
    'gorillas gridlock halma hamlet hex hnefatafl honeycomb hoops hop hues janggi jigsaw junglechess lantern latrunculi leap ' +
    'linkup ludo mahjong mancala minesweeper minigolf motorush numberdrop orchard pachinko pachisi petals pingpong pipes ' +
    'pushout quilt rebound reversi senet shogi simon sittuyin slitherlink snakes snooker snowrun spinner stacker tangram tanks ' +
    'territories tilebox tower-defence towerup trio twinlanes watersort wireup wordfall wrigglers xiangqi yote yut').split(' ');

  function testEinkBoards() {
    head('E-ink: the boards that lost information draw it another way (#2002)');
    ok(DRAWN.length > 0, 'the list of boards is not empty');
    const lost = DRAWN.filter((id) => !/data-colors="eink"|\beink\(\)/.test(read('www/games/' + id + '/index.html')));
    ok(!lost.length, DRAWN.length + ' boards keep their e-ink drawing' + (lost.length ? ' (missing in: ' + lost.join(', ') + ')' : ''));
  }

  return { testEinkSet, testEinkBoards };
};
