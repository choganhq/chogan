'use strict';
// Tile Tunes can colour its tiles by note for a child (#1350): each note name keeps one
// colour, as on Piano's colourful keys, and the plain purple tiles stay the default.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  function testTileTunesColors() {
    head('Tile Tunes: colourful tiles (#1350)');
    const E = loadEngine('tiletunes', 'TileTunesEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/tiletunes/index.html'), 'utf8');
    ok(typeof E.colorsPref === 'function' && typeof E.tileColor === 'function', 'the engine has a colour choice and a colour per note');
    if (typeof E.colorsPref !== 'function' || typeof E.tileColor !== 'function') return ok(false, 'cannot test the colours without them');
    ok(E.colorsPref(undefined) === 'plain' && E.colorsPref('x') === 'plain' && E.colorsPref('rainbow') === 'rainbow', 'plain unless colourful was chosen');
    // the same note name has the same colour in every octave, and C to B are seven colours
    for (const dark of [false, true]) {
      const whites = [60, 62, 64, 65, 67, 69, 71].map((m) => E.tileColor(m, dark));
      ok(new Set(whites).size === 7, (dark ? 'dark' : 'light') + ': C to B take seven colours');
      ok([55, 60, 66, 71, 84].every((m) => E.tileColor(m, dark) === E.tileColor(m + 12, dark) && /^#[0-9A-F]{6}$/i.test(E.tileColor(m, dark))), (dark ? 'dark' : 'light') + ': an octave up keeps the colour');
      ok(E.tileColor(61, dark) === E.tileColor(60, dark), (dark ? 'dark' : 'light') + ': a sharp takes its natural\'s colour');
    }
    // the next tile's note name is printed on it: the dark ink must read on every light colour
    const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const low = E.RAINBOW.light.concat(E.RAINBOW.dark).map((c) => contrast(c, '#1A1020'));
    ok(low.length === 14 && Math.min(...low) >= 4.5, 'the note name reads on every colour (lowest ' + Math.min(...low).toFixed(1) + ':1)');
    ok(/prefs\.colors = E\.colorsPref\(prefs\.colors\);/.test(html), 'a saved choice is read back, plain by default');
    ok(/rainbow \? E\.tileColor\(n\.m, dark\(\)\)/.test(html) && /g\.fillStyle = rainbow \? '#1A1020' : P\.ink;/.test(html), 'the drawn tile takes its note\'s colour, and its note name the dark ink');
    ok(/C\.t\('ttColors'\)/.test(html) && /prefs\.colors = v; ctx\.store\.set\('prefs', prefs\); draw\(\);/.test(html), 'the choice is behind the gear and takes effect at once');
    const langs = html.match(/\n {6}[a-z]{2}: \{\n/g) || [];
    const labelled = (html.match(/ttColors: '[^']+', ttColPlain: '[^']+', ttColRainbow: '[^']+'/g) || []).length;
    ok(langs.length >= 11 && labelled === langs.length, 'the labels exist in every language (' + labelled + ' of ' + langs.length + ')');
  }
  return { testTileTunesColors };
};
