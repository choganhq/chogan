// Piano play modes (#1744): single row, dual row, chords, two players.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  function testPianoModes() {
    head('Piano: play modes (#1744)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8');
    const src = (html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//) || ['', ''])[1];
    const E = new Function(src.replace(/if \(typeof module[^\n]*\n/, '') + '\nreturn PianoEngineFactory();')();
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // the four modes, and how a saved value is cleaned
    ok(E.MODES && same(E.MODES, ['single', 'dual', 'chords', 'two']), 'four modes, single row first');
    ok(E.modePref && E.modePref(undefined) === 'single' && E.modePref('nonsense') === 'single' && E.modePref('__proto__') === 'single' && E.modePref(null) === 'single' && E.modePref(3) === 'single', 'a missing or unknown saved mode is single row');
    ok(E.MODES && E.MODES.every((m) => E.modePref(m) === m), 'every real mode survives cleaning');
    ok(/prefs\.mode = E\.modePref\(prefs\.mode\)/.test(html) && /prefs\.mode = id; savePrefs\(\)/.test(html), 'the page cleans the saved mode on load and saves a change');

    // strings
    const blockOf = (l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return m ? m[1] : ''; };
    const keys = ['pnMode', 'pnModeSingle', 'pnModeDual', 'pnModeChords', 'pnModeTwo', 'pnKey', 'pnKeyDown', 'pnKeyUp', 'pnChord7', 'pnChordHint'];
    ok(LOCALE_CODES.length === 14 && LOCALE_CODES.every((l) => keys.every((k) => new RegExp('\\b' + k + ": '[^']+'").test(blockOf(l)))), 'the mode picker, the key and the 7th have text in all 14 languages');
    ok(LOCALE_CODES.every((l) => { const b = blockOf(l); const n = ['pnModeSingle', 'pnModeDual', 'pnModeChords', 'pnModeTwo'].map((k) => (b.match(new RegExp('\\b' + k + ": '([^']+)'")) || [])[1]); return new Set(n).size === 4; }), 'the four mode names differ inside every language');

    // chord table: read back as values
    const names = (t, s) => E.chords(t, s).map((c) => c.name).join(' ');
    ok(names(0) === 'C Dm Em F G Am Bdim', 'C major: C Dm Em F G Am Bdim, got ' + names(0));
    ok(names(7) === 'G Am Bm C D Em F#dim', 'G major: G Am Bm C D Em F#dim, got ' + names(7));
    ok(names(6) === 'F# G#m A#m B C# D#m E#dim', 'F# major spells its sharps, got ' + names(6));
    ok(names(10) === 'Bb Cm Dm Eb F Gm Adim', 'Bb major spells its flat, got ' + names(10));
    ok(names(0, true) === 'Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7b5', '7th chords of C, got ' + names(0, true));
    const c0 = E.chords(0);
    ok(c0.length === 7 && same(c0.map((c) => c.roman), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']), 'seven degrees with roman numerals');
    ok(same(c0[0].notes, [60, 64, 67]) && same(c0[1].notes, [62, 65, 69]) && same(c0[4].notes, [55, 59, 62]) && same(c0[6].notes, [59, 62, 65]), 'C, Dm, G and Bdim are the right three notes in root position');
    ok(same(E.chords(0, true)[4].notes, [55, 59, 62, 65]), 'G7 is four notes');
    let good = true;
    for (let t = 0; t < 12; t++) for (const sv of [false, true]) {
      const ch = E.chords(t, sv);
      ch.forEach((c, d) => {
        const root = c.notes[0], n = c.notes;
        // thirds above the root inside the key: the triad of that degree
        const sc = [0, 2, 4, 5, 7, 9, 11].map((x) => (x + t) % 12);
        const want = [d, d + 2, d + 4].concat(sv ? [d + 6] : []).map((i) => sc[i % 7]);
        if (n.length !== want.length || !n.every((x, i) => x % 12 === want[i]) || n.some((x, i) => i && x <= n[i - 1]) || root < 55 || root > 66) good = false;
      });
    }
    ok(good, 'all 12 keys, with and without 7ths: each chord is the scale triad of its degree, ascending, root in 55..66');
    ok(same([0, 1, 11, 12, -1, 'x'].map(E.keyPref), [0, 1, 11, 0, 0, 0]), 'a saved key is a whole number 0 to 11, else C');

    // pressing a chord: N notes on, N off
    const on = [], off = [];
    const strike = (m) => { on.push(m); return { stop() { off.push(m); } }; };
    const h = E.chordPress(c0[0].notes, strike);
    ok(on.length === 3 && off.length === 0 && same(on, [60, 64, 67]), 'a chord press strikes all three notes and holds them');
    h.stop(); h.stop();
    ok(off.length === 3 && same(off.slice().sort(), [60, 64, 67]), 'the release stops all three, once each');

    // pointers: per board, independent
    const ps = E.pointerSet();
    ps.set(1, 0, { m: 60 }); ps.set(2, 1, { m: 72 }); ps.set(3, 1, { m: 74 });
    ok(ps.count(0) === 1 && ps.count(1) === 2 && ps.count() === 3, 'two boards keep their own pointers');
    ok(same(Object.keys(ps.notes(1)).sort(), ['72', '74']) && same(Object.keys(ps.notes(0)), ['60']), 'the lit notes of each board are its own fingers');
    ok(ps.get(2).b === 1 && ps.get('hasOwnProperty') === null && ps.get('__proto__') === null, 'a record knows its board; foreign ids find nothing');
    ok(ps.drop(2).m === 72 && ps.count(1) === 1 && ps.drop(2) === null, 'lifting one finger leaves the others');
    const gone = []; const n = ps.clear((r) => gone.push(r.m));
    ok(n === 2 && ps.count() === 0 && same(gone.sort(), [60, 74]), 'clear releases every finger once');

    // two players: simultaneous presses on both keyboards
    const W = 400, H = 500;
    const B = E.boards('two', W, H, 3, 4, false);
    ok(B.L.length === 2 && B.geo[1].rot === true && B.geo[0].rot === false && B.geo[0].top > B.geo[1].top, 'two keyboards, the far one rotated, the near one below');
    const nearY = B.geo[0].top + B.geo[0].h - 10, farY = B.geo[1].top + 10;
    const a = E.pick(B, 30, nearY), b = E.pick(B, 30, farY);
    ok(a.b === 0 && b.b === 1 && a.m >= 0 && b.m >= 0 && a.m !== b.m, 'a touch low on the screen is the near player, one high is the far player');
    ok(E.pick(B, 30, nearY).m < E.pick(B, W - 30, nearY).m, 'near keyboard: low notes on the left');
    ok(E.pick(B, 30, farY).m > E.pick(B, W - 30, farY).m, 'far keyboard is turned: its low notes sit on the right of the screen');
    const gap = (B.geo[1].top + B.geo[1].h + B.geo[0].top) / 2;
    ok(E.pick(B, 30, gap).m === -1, 'the gap between the keyboards plays nothing');
    const pp = E.pointerSet(), snd = [];
    [[1, a], [2, b]].forEach(([id, k]) => pp.set(id, k.b, { m: k.m, h: strike2(k.m) }));
    function strike2(m) { snd.push(m); return { stop() {} }; }
    ok(snd.length === 2 && pp.count(0) === 1 && pp.count(1) === 1, 'both players hold a note at once: two sound');
    // dual row
    const D = E.boards('dual', W, H, 3, 4, false);
    ok(D.L.length === 2 && !D.geo[1].rot && E.boardBases('dual', 3, 4)[1] === E.boardBases('dual', 3, 4)[0] + 1, 'dual row: the upper row is the octave above the lower');
    ok(E.boardBases('dual', 5, 4)[1] <= E.BASES[E.BASES.length - 1] && E.boardBases('two', 3, 5).join() === '3,5' && E.boardBases('single', 3, 5).length === 1, 'dual never runs past the top; two keeps separate octaves; single has one');
    ok(E.pick(D, 30, D.geo[1].top + 10).m > E.pick(D, 30, D.geo[0].top + D.geo[0].h - 10).m, 'dual row: the upper row holds the higher notes');
    ok(E.boards('single', W, H, 3, 4, false).L.length === 1 && E.boards('chords', W, H, 3, 4, false).L.length === 1, 'single row and chords have one board');

    // page wiring, read from the shipped file
    ok(/function setMode\(id\) \{[\s\S]*?allOff\(\);[\s\S]*?prefs\.mode = id/.test(html), 'changing mode silences everything first (allOff)');
    ok(/fingers\.clear\(function \(f\) \{ release\(f\.h\); \}\)/.test(html), 'allOff releases every pointer record');
    ok(/function startTune\(id\) \{\s*if \(prefs\.mode !== 'single'\) setMode\('single'\)/.test(html) && /function startRec\(\) \{\s*if \(prefs\.mode !== 'single'\) setMode\('single'\)/.test(html) && /function showTunes\(\) \{\s*if \(prefs\.mode !== 'single'\) setMode\('single'\)/.test(html), 'Tunes and recording return to single row (they are single-keyboard features)');
    ok(/if \(k\.b !== f\.b/.test(html), 'a finger stays on the keyboard it began on');
    ok(/pn-twin--far \{ transform: rotate\(180deg\)/.test(html), 'the far player\'s octave arrows are turned half way round');
    ok(/data-mode/.test(html) && /MODE_ICONS/.test(html) && E.MODES.every((m) => new RegExp('\\b' + m + ': \'<').test(html)), 'every mode has its own inline icon');
  }
  return { testPianoModes };
};
