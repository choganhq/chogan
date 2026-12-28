// E-ink words (#2010): with the E-ink colour set everything is black and white, so a text that
// names a colour to identify a side, piece or state tells the player nothing. C.t() takes
// `key_ink` instead of `key` there, only when the current language has it: a missing language
// silently shows the colour word again.
'use strict';

module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;

  // the object literal starting at src[start], strings and comments skipped
  function literal(src, start) {
    let depth = 0;
    for (let i = start; i < src.length; i++) {
      const c = src[i];
      if (c === "'" || c === '"' || c === '`') { for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++; continue; }
      if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
      if (c === '{') depth++; else if (c === '}' && !--depth) return src.slice(start, i + 1);
    }
    return '';
  }
  function add(out, table) {
    for (const lang of LOCALE_CODES) if (table[lang]) out[lang] = Object.assign(out[lang] || {}, table[lang]);
  }
  // every string table of a game page, whether written in place or in a variable
  function gameStrings(id) {
    const file = path.join(ROOT, 'www/games', id, 'index.html');
    if (!fs.existsSync(file)) return {};
    const src = fs.readFileSync(file, 'utf8');
    const out = {};
    for (const m of src.matchAll(/(?:\b(?:C|Chogan)\.strings\(\s*|\bstrings\s*:\s*)/g)) {
      const at = m.index + m[0].length;
      let lit = src[at] === '{' ? literal(src, at) : '';
      const name = !lit && /^[A-Za-z_$][\w$]*/.exec(src.slice(at));
      const decl = name && new RegExp('(?:var|const|let)\\s+' + name[0] + '\\s*=\\s*\\{').exec(src);
      if (decl) lit = literal(src, decl.index + decl[0].length - 1);
      // a table this reader cannot evaluate shows up as a missing expected key below
      if (lit) try { add(out, vm.runInNewContext('(' + lit + ')', {})); } catch (e) { /* not a literal */ }
    }
    return out;
  }
  function coreStrings() {
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const m = /var STR = \{/.exec(src);
    const out = {};
    if (m) add(out, vm.runInNewContext('(' + literal(src, m.index + m[0].length - 1) + ')', {}));
    return out;
  }

  const EXPECTED = {
    beadgate: 'hint wrong missT rules tutTitle1 tutText1 tutText2',
    breakout: 'tutText3',
    bubbles: 'bbTut2T bbTut2',
    carrom: 'cmRules cmTutText3',
    chain: 'rules tutText2 tutText3',
    corners: 'orange blue rules tutText0 tutText1',
    crossword: 'xwRules',
    dicelands: 'rules tutText1',
    eggs: 'egGold egTut2T egTut2',
    fiveletters: 'rules tutTitle2 tutText2 tutText3',
    football: 'fbRules fbTutText2',
    freecell: 'rules tutText2',
    gemrows: 'tutText3 flowSpecials',
    goose: 'tutTitle2',
    gridlock: 'rules tutText0 tutText1',
    halma: 'hlRules',
    hillrider: 'rules tutText3 buyRule rcRule',
    hop: 'rules tutText3',
    hues: 'yourTurn pickColour colourNow changedN colRed colYellow colGreen colBlue rules tutText0 tutText1 tutText3',
    janggi: 'jnChoTurn jnHanTurn jnChoWins jnHanWins jnWhyCount jnRules jnSetupNote jnFace jnTutText0',
    klondike: 'rules tutText2',
    lander: 'lnRules lnTutText2',
    ludo: 'luFlyHint luFlyRules rules tutText3',
    mastermind: 'putColor exactPin nearPin noRepeat levelsText col0 col1 col2 col3 col4 col5 col6 col7 tutText0 tutText1 tutText2 tutTitle3 tutText3',
    motorush: 'rules tutText3',
    muncher: 'rules tutText2',
    pachinko: 'pcTulipHint pcRules pcTutText3',
    pairs: 's0 s1 s2 s3 s4 s5 s6 s7 s8 s9 s10 s11 s12 s13 s14 s15 s16 s17',
    pipes: 'rules tutText2',
    quilt: 'col0 col1 col2 rules tutText1 tutText2',
    shogi: 'symNote promoText',
    signalbox: 'sxHolds sxRules sxTut0',
    simon: 'pads green red yellow blue',
    sittuyin: 'stRedTurn stRedWins stPlaceRed stRules stTutText1',
    snooker: 'redsCount breakHint onRed onColour cRed cYellow cGreen cBrown cBlue cPink cBlack cColour redsLeft shootout dailyGoal rules tutTitle2 tutText2 tutText3',
    sudoku: 'colourDigits',
    territories: 'rules tutText1',
    tilebox: 'tbColours tbColoursNote tbFallback tbMarks tbMarksNote tbRules tbCgrey tbCblack tbCgreen tbCpink tbRpink tbCyellow tbCviolet tbCwhite tbRwhite tbCred tbRred tbCorange tbRorange tbCblue tbRblue tutText1 tutTitle2 tutText2',
    trails: 'rules tutText1',
    trio: 'cardN col0 col1 col2 rules tutText2',
    watersort: 'c0 c1 c2 c3 c4 c5 c6 c7 c8 c9 c10 rules tutText1 tutTitle2 tutText2 tutText3',
    wayout: 'hintOn hintPending',
    wireup: 'wuRules',
    wrigglers: 'rules',
    xiangqi: 'redToMove redWins tutText0',
  };
  const marks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

  function testEinkWords() {
    head('E-ink wording: every key_ink is in every language and says something else (#2010)');
    const ids = fs.readdirSync(path.join(ROOT, 'www/games')).sort();
    const tables = ids.map((id) => [id, gameStrings(id)]).concat([['core', coreStrings()]]);
    let games = 0, keys = 0;
    for (const [id, table] of tables) {
      const found = new Set();
      for (const lang of LOCALE_CODES) for (const k of Object.keys(table[lang] || {})) if (k.endsWith('_ink')) found.add(k);
      if (found.size) games++;
      for (const ink of found) {
        keys++;
        const key = ink.slice(0, -4);
        const bad = LOCALE_CODES.filter((lang) => {
          const t = table[lang] || {};
          return typeof t[ink] !== 'string' || typeof t[key] !== 'string' || !t[ink] || t[ink] === t[key] || marks(t[ink]) !== marks(t[key]);
        });
        ok(!bad.length, id + '.' + ink + ': every language has it, differs from ' + key + ' and keeps its {placeholders}' + (bad.length ? ' (not in: ' + bad.join(' ') + ')' : ''));
      }
    }
    ok(games > 0 && keys > 0, 'E-ink wordings were found (' + keys + ' keys in ' + games + ' tables)');
    const byId = new Map(tables);
    for (const id of Object.keys(EXPECTED)) {
      const table = byId.get(id) || {};
      const missing = EXPECTED[id].split(' ').filter((k) => !(table.en && table.en[k + '_ink']));
      ok(!missing.length, id + ': the texts that named a colour have an E-ink wording' + (missing.length ? ' (missing: ' + missing.join(' ') + ')' : ''));
    }
  }

  function testEinkAwards() {
    head('E-ink: award descriptions name no colour (#2010)');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8').split('\n');
    for (const id of ['egg-gold', 'sx-clean']) {
      const line = awards.find((l) => l.indexOf("{ id: '" + id + "',") >= 0) || '';
      const bad = LOCALE_CODES.filter((c) => !new RegExp("d" + c + "_ink: '[^']+'").test(line));
      ok(LOCALE_CODES.length > 0 && !bad.length, id + ': an E-ink description in every language' + (bad.length ? ' (not in: ' + bad.join(' ') + ')' : ''));
    }
    ok(/d\['d' \+ l \+ '_ink'\]/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'and the core shows it');
  }

  return { testEinkWords, testEinkAwards };
};
