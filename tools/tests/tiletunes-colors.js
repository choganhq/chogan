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
    const whites = [60, 62, 64, 65, 67, 69, 71].map((m) => E.tileColor(m));
    ok(new Set(whites).size === 7, 'C to B take seven colours');
    ok([55, 60, 66, 71, 84].every((m) => E.tileColor(m) === E.tileColor(m + 12) && /^#[0-9A-F]{6}$/i.test(E.tileColor(m))), 'an octave up keeps the colour');
    ok(E.tileColor(61) === E.tileColor(60), 'a sharp takes its natural\'s colour');
    // the plan promised Piano's seven colours, so C is the same red in both games
    const piano = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8').match(/var RAINBOW = (\[[^\]]+\])/);
    ok(!!piano && JSON.stringify(whites) === JSON.stringify(JSON.parse(piano[1].replace(/'/g, '"'))), 'the seven colours are Piano\'s colourful keys');
    // the next tile's label (Start or the play mark) is printed on it: the dark ink must read on every colour
    const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const low = whites.map((c) => contrast(c, '#1A1020'));
    ok(low.length === 7 && Math.min(...low) >= 4.5, 'the label reads on every colour (lowest ' + Math.min(...low).toFixed(1) + ':1)');
    ok(/prefs\.colors = E\.colorsPref\(prefs\.colors\);/.test(html), 'a saved choice is read back, plain by default');
    ok(/g\.fillStyle = color \|\| \(isNext \? P\.tile : P\.tile2\)/.test(html) && /g\.fillStyle = color \? '#1A1020' : P\.ink;/.test(html), 'the drawn tile takes its chosen colour, and its label the dark ink');
    ok(/g\.fillStyle = E\.paint\(prefs\.colors, n\.m, i\) \|\| P\.tile;/.test(html), 'a hit tile flashes in its own colour, not purple');
    ok(/C\.t\('ttColors'\)/.test(html) && /prefs\.colors = v; ctx\.store\.set\('prefs', prefs\); draw\(\);/.test(html), 'the choice is behind the gear and takes effect at once');
    const langs = html.match(/\n {6}[a-z]{2}: \{\n/g) || [];
    const labelled = (html.match(/ttColors: '[^']+', ttColPlain: '[^']+', ttColRainbow: '[^']+'/g) || []).length;
    ok(langs.length >= 11 && labelled === langs.length, 'the labels exist in every language (' + labelled + ' of ' + langs.length + ')');
  }
  // #1408: a player took the by-note colours for random; "In order" cycles Piano's seven
  // along the tune, whatever the note, so a repeated note still changes colour.
  function testTileTunesOrderColors() {
    head('Tile Tunes: colours in order (#1408)');
    const E = loadEngine('tiletunes', 'TileTunesEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/tiletunes/index.html'), 'utf8');
    ok(typeof E.paint === 'function', 'the engine says what colour a tile takes');
    if (typeof E.paint !== 'function') return ok(false, 'cannot test the order without it');
    ok(E.colorsPref('order') === 'order', 'the saved choice is kept');
    const song = E.SONGS.find((s) => { const n = E.chart(s.id).notes; return n.length >= 8 && n.slice(1, 8).some((x, i) => x.m === n[i].m); });
    ok(!!song, 'a tune that repeats a note in its first eight tiles exists');
    const got = E.chart(song.id).notes.slice(0, 8).map((n, i) => E.paint('order', n.m, i));
    ok(JSON.stringify(got.slice(0, 7)) === JSON.stringify(E.RAINBOW) && got[7] === E.RAINBOW[0], 'eight tiles take the seven colours in order, then red again');
    ok(E.paint('rainbow', 62, 0) === E.tileColor(62) && E.paint('plain', 62, 3) === null, 'by note and classic are unchanged');
    ok(/var color = E\.paint\(prefs\.colors, n\.m, i\);/.test(html) && !/E\.tileColor\(/.test(html.slice(html.indexOf('function draw(now)'))), 'every drawn tile asks by its place in the tune');
    const langs = html.match(/\n {6}[a-z]{2}: \{\n/g) || [];
    const labelled = (html.match(/ttColOrder: '[^']+'/g) || []).length;
    ok(langs.length >= 11 && labelled === langs.length, 'the label exists in every language (' + labelled + ' of ' + langs.length + ')');
    ok(/value: 'order', label: C\.t\('ttColOrder'\)/.test(html), 'the third choice is behind the gear');
    ok(/colorSeg\.classList\.add\('ch-seg--wrap'\);/.test(html), 'the three choices wrap on a narrow phone instead of running off the sheet');
  }
  return { testTileTunesColors, testTileTunesOrderColors };
};
