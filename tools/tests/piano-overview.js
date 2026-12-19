// Piano overview strip (#1747): the whole keyboard in miniature, a window for what is on screen, a touch moves it.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  function testPianoOverview() {
    head('Piano: overview strip (#1747)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8');
    const E = loadEngine('piano', 'PianoEngineFactory');
    ok(typeof E.overviewBase === 'function' && typeof E.overviewWindow === 'function', 'the engine offers the strip\'s window and its touch rule');

    // the window the strip outlines is exactly the keys the board shows
    let seen = 0;
    for (const W of [390, 844, 1280]) for (const base of E.BASES) {
      const L = E.layout(W, 220, base), w = E.overviewWindow(L);
      seen++;
      if (!(w.count === L.whites.length && E.WHITES[w.from] === L.lo && E.WHITES[w.from + w.count - 1] === L.hi)) ok(false, 'window of ' + W + ' px base ' + base + ' is the keys shown');
    }
    ok(seen === 9, 'the window outlines the shown keys at three widths and every base (' + seen + ' layouts)');

    // a touch picks the base whose window lies nearest; the ends of the strip reach the ends of the range
    const bases = E.BASES;
    ok(E.overviewBase(0, 8, bases, 4) === 3 && E.overviewBase(1, 8, bases, 4) === 5 && E.overviewBase(0.5, 8, bases, 3) === 4, 'on a phone (8 keys) the left end gives C3, the middle C4 and the right end C5');
    ok(E.overviewBase(-3, 8, bases, 4) === 3 && E.overviewBase(7, 8, bases, 4) === 5, 'a touch past either end clamps to the first or last base');
    let mono = true, prev = -1;
    for (let i = 0; i <= 100; i++) { const b = E.overviewBase(i / 100, 8, bases, 4); if (b < prev) mono = false; prev = b; }
    ok(mono, 'dragging to the right never moves the window left');
    // a wide screen shows 15 keys: C4 and C5 clamp to one window, and a finger resting there does not flip between them
    ok(E.windowStart(15, 4) === E.windowStart(15, 5) && E.overviewBase(1, 15, bases, 4) === 4 && E.overviewBase(1, 15, bases, 5) === 5 && E.overviewBase(0, 15, bases, 5) === 3, 'two bases that show the same keys: the chosen one stays; the far left still gives C3');
    // all 22 keys on screen: nothing to move, the strip leaves the base alone
    ok(E.overviewBase(0, 22, bases, 4) === 4 && E.overviewBase(1, 22, bases, 5) === 5, 'with every key on screen a touch changes nothing');
    // Dual Row only offers the bases whose upper row still exists
    ok(E.overviewBase(1, 8, bases.slice(0, -1), 3) === 4 && E.boardBases('dual', 5, 4)[1] === 5, 'Dual Row never reaches C5 for its lower row');
    ok(E.overviewBase(0.5, 8, [], 4) === 4, 'with no base on offer the current one stays');

    // the page
    ok(/class: 'pn-ov'/.test(html) && /role: 'slider'/.test(html) && /C\.t\('pnOverview'\)/.test(html), 'the strip is a slider with its own label');
    ok(/\.pn-ov \{[^}]*touch-action: none[^}]*direction: ltr/.test(html) && /\.pn-ov\[hidden\] \{ display: none/.test(html), 'it takes touches itself (no page scroll) and keeps low notes on the left in Persian too');
    ok(/@media \(orientation: landscape\) and \(max-height: 540px\) \{[^@]*\.pn-ovrow > \.pn-ov \{[^}]*height: 22px/.test(html) && /el\('div', \{ class: 'pn-ovrow' \}, \[lenRow, ovMain\.cv\]\)/.test(html) && /\.pn-m-dual \.pn-len, \.pn-m-two \.pn-len, \.pn-m-chords \.pn-len \{ display: none/.test(html), 'on a sideways phone it shares a row with the tune-length cells, and the empty cell row is gone where no tune plays, so the keys keep their height');
    ok(/set\(E\.overviewBase\(frac\(e\), drawn\.L\[boards\[0\]\]\.whites\.length, bases\(\), cur\(\)\)\)/.test(html), 'a touch is read against the layout last drawn, and the count of keys on that board');
    ok(/addEventListener\('pointerdown'[\s\S]{0,300}setPointerCapture[\s\S]{0,200}live = true; move\(e\)/.test(html) && /addEventListener\('pointermove', function \(e\) \{ if \(live\) move\(e\)/.test(html), 'a tap jumps and a drag slides, the finger captured');
    // the same door as the octave arrows: letting every held key go first, and saving the base
    ok(/makeStrip\(function \(\) \{ return prefs\.mode === 'dual'[\s\S]{0,160}curBase, setBase, false\)/.test(html) && /highBtn\.addEventListener\('click', function \(\) \{ setBase\(/.test(html), 'the strip calls setBase, as the arrows do (held keys are released cleanly, the base saved)');
    ok(/function setBase\(b\) \{\s*if \(b === prefs\.base\) return;\s*\/\/[^\n]*\n\s*allOff\(\);\s*prefs\.base = b; savePrefs\(\);\s*draw\(\);/.test(html), 'setBase lets keys go, saves and redraws, which repaints the strip');
    ok(/makeStrip\([^\n]*\[0\][^\n]*\n[^\n]*makeStrip\([^\n]*\[1\][^\n]*setBase2, true\)/.test(html) && /twinNear\.appendChild\(ovNear\.cv\); twinFar\.appendChild\(ovFar\.cv\)/.test(html), 'Two Player: each player has a strip beside their own arrows, the far one read from the other end');
    ok(/ovMain\.cv\.hidden = m === 'chords' \|\| m === 'two'; ovNear\.cv\.hidden = ovFar\.cv\.hidden = m !== 'two'/.test(html), 'the strips follow the mode: none in Chords, which has no keyboard to move over');
    ok(/ovMain\.paint\(\); ovNear\.paint\(\); ovFar\.paint\(\)/.test(html), 'every redraw of the keys repaints the strips, so arrows and strip stay in step');
    ok(!/prefs\.ov|prefs\.overview/.test(html), 'nothing new is saved: the base in chogan.piano.prefs is the whole state');
    const blockOf = (l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return m ? m[1] : ''; };
    ok(LOCALE_CODES.length === 14 && LOCALE_CODES.every((l) => /pnOverview: '[^']+'/.test(blockOf(l))), 'the strip\'s label exists in all 14 languages');
  }
  return { testPianoOverview };
};
