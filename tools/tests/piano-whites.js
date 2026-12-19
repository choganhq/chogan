// Piano with the black keys hidden, for a child's first lessons (#1345); shown stays the default.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testPianoWhites() {
    head('Piano: black keys can be hidden (#1345)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8');
    const src = (html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//) || ['', ''])[1];
    const E = new Function(src.replace(/if \(typeof module[^\n]*\n/, '') + '\nreturn PianoEngineFactory();')();
    const full = E.layout(390, 300, 4), bare = E.layout(390, 300, 4, true);
    ok(full.blacks.length > 0, 'the usual piano has black keys (' + full.blacks.length + ')');
    ok(bare.blacks.length === 0 && bare.whites.length === full.whites.length && bare.ww === full.ww,
      'with them hidden, no black key is laid out and the white keys keep their number and width');
    // a tap where a black key would sit plays the white key under it, never a sharp
    const b = full.blacks[0], x = b.x + b.w / 2, y = b.h / 2;
    const under = E.hit(bare, x, y);
    ok(E.isBlack(E.hit(full, x, y)) && under >= 0 && !E.isBlack(under), 'a tap on a black key\'s place plays the white key under it (' + E.name(under) + ')');
    let blackHit = 0;
    for (let px = 0; px < 390; px += 3) for (let py = 0; py < 300; py += 10) if (E.isBlack(E.hit(bare, px, py))) blackHit++;
    ok(blackHit === 0, 'no point of the bare keyboard plays a black key');
    // every built-in tune is playable without the black keys
    const sharp = (E.TUNES || []).filter((t) => /#/.test(t.notes)).map((t) => t.id);
    ok((E.TUNES || []).length > 0 && !sharp.length, 'no tune needs a black key' + (sharp.length ? ' (' + sharp.join(', ') + ')' : ''));
    ok(/if \(\['show', 'hide'\]\.indexOf\(prefs\.blacks\) < 0\) prefs\.blacks = 'show';/.test(html), 'the black keys are shown unless hidden was chosen');
    ok(/E\.boards\(prefs\.mode, Z\.w, Z\.h, prefs\.base, prefs\.base2, noBlacks\(\)\)/.test(html), 'the drawn and touched keyboard follows the choice');
    ok(/noBlacks\(\) && E\.isBlack\(m\)\)\) return;/.test(html), 'the computer keys of the hidden black keys play nothing');
    ok(/C\.t\('pnBlacks'\)/.test(html) && /prefs\.blacks = v; savePrefs\(\); allOff\(\); draw\(\);/.test(html), 'the choice is behind the gear and takes effect at once');
    // help drops the "(S D G H J are the black keys)" note while they are hidden, in every language
    const fn = (html.match(/function kbWhat\(key\) \{[^\n]*\n/) || [''])[0];
    ok(/kb\('Z X C V B N M', kbWhat\('pnKLowWhat'\)\), kb\('Q W E R T Y U I', kbWhat\('pnKHighWhat'\)\)/.test(html) && fn, 'help names no black keys while they are hidden');
    if (fn) {
      const vals = (html.match(/pnK(?:Low|High)What: '[^']*'/g) || []).map((m) => m.replace(/^[^']*'|'$/g, ''));
      let hidden = true, s;
      const run = new Function('C', 'noBlacks', fn + 'return kbWhat;');
      const bad = vals.filter((v) => { s = run({ t: () => v }, () => hidden)('x'); return /[(（]/.test(s) || !s.trim(); });
      const kept = vals.filter((v) => { hidden = false; return run({ t: () => v }, () => hidden)('x') === v; });
      ok(vals.length >= 22 && !bad.length && kept.length === vals.length, 'help keys: ' + vals.length + ' lines, ' + bad.length + ' still name black keys, ' + kept.length + ' unchanged when shown');
    }
    const langs = html.match(/\n {6}[a-z]{2}: \{\n/g) || [];
    const labelled = (html.match(/pnBlacks: '[^']+', pnBlkShow: '[^']+', pnBlkHide: '[^']+'/g) || []).length;
    ok(langs.length >= 11 && labelled === langs.length, 'the labels exist in every language (' + labelled + ' of ' + langs.length + ')');
  }
  return { testPianoWhites };
};
