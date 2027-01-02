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
    hillside: 'rules tutText1',
    hillrider: 'rules tutText3 buyRule rcRule',
    hop: 'rules tutText3',
    hues: 'yourTurn pickColour colourNow changedN colRed colYellow colGreen colBlue rules tutText0 tutText1 tutText3',
    janggi: 'jnChoTurn jnHanTurn jnChoWins jnHanWins jnWhyCount jnRules jnSetupNote jnFace jnTutText0',
    klondike: 'rules tutText2',
    koikoi: 'yAkatan yAotan dAkatan dAotan',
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
    sittuyin: 'stRedTurn stRedWins stPlaceRed stGreenTurn stGreenWins stPlaceGreen stRules stTutText1',
    snooker: 'redsCount breakHint onRed onColour cRed cYellow cGreen cBrown cBlue cPink cBlack cColour redsLeft shootout dailyGoal rules tutTitle2 tutText2 tutText3',
    sudoku: 'colourDigits',
    takuzu: 'tutText1',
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
  // only Chinese calls the queen "the red queen" in these, so only Chinese needs other words
  const ONLY = {};
  for (const k of 'cmQueenIn cmCovered cmQueenBack cmEarly cmEarlyOp cmTutTitle3'.split(' ')) ONLY['carrom.' + k + '_ink'] = ['zh'];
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
        const bad = (ONLY[id + '.' + ink] || LOCALE_CODES).filter((lang) => {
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

  function testEinkOnlySome() {
    head('E-ink: the Chinese "red queen" has another wording (#2010)');
    const zh = gameStrings('carrom').zh || {};
    for (const ink of Object.keys(ONLY)) {
      const k = ink.slice('carrom.'.length, -4);
      ok(typeof zh[k + '_ink'] === 'string' && zh[k + '_ink'].indexOf('红') < 0, 'carrom zh ' + k + '_ink names no red');
    }
  }

  // the menu and the info sheet take their line about a game from games.json, not from C.t()
  const SUMMARIES = 'mastermind snooker chain simon watersort hues quilt fiveletters trails tilebox beadgate eggs bubbles'.split(' ');
  function testEinkSummaries() {
    head('E-ink: menu summaries that name a colour have another wording (#2010)');
    const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    for (const id of SUMMARIES.concat('carrom')) {
      const g = list.find((x) => x.id === id) || { summary: {} };
      const bad = (id === 'carrom' ? ['zh'] : LOCALE_CODES).filter((c) => !(g.summaryInk && g.summaryInk[c] && g.summaryInk[c] !== g.summary[c]));
      ok(!bad.length, id + ': summaryInk' + (bad.length ? ' (not in: ' + bad.join(' ') + ')' : ''));
    }
    const src = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const at = src.indexOf('function gsum(');
    const fn = at < 0 ? '' : src.slice(at, at + 'function gsum(g) '.length - 1) + literal(src, src.indexOf('{', at));
    const g = { summary: { en: 'red', fa: 'red' }, summaryInk: { en: 'ink' } };
    const run = (eink, lang) => fn && vm.runInNewContext(fn + '; gsum(g)', { g, lang: () => lang, C: { eink: () => eink } });
    ok(run(true, 'en') === 'ink', 'gsum() shows the E-ink summary in E-ink');
    ok(run(false, 'en') === 'red' && run(true, 'fa') === 'red', 'and the usual one otherwise, or where there is no E-ink one');
  }

  // the tutorial pictures: [where the drawing code starts, where it ends]
  const ART = {
    beadgate: ['  // little pictures for the tutorial'],
    breakout: ['  function tutBricks('],
    bubbles: ['  function ball('],
    football: ['  function tArt('],
    hop: ['  function tArt('],
    janggi: ['  var CURSIVE_SVG', '  function boot()'],
    pachinko: ['  function tArt('],
    sittuyin: ['\n  function disc(', '  function boot()'],
    snooker: ['  function svgBall('],
    xiangqi: ['  var TUT = [', '  function boot()'],
  };
  const notInk = (svg) => (svg.match(/#[0-9A-Fa-f]{3,8}\b|var\(--(?:bo|sn)-[\w-]+\)/g) || []).filter((c) => !/^#(000|000000|FFF|fff|FFFFFF)$/.test(c));
  function artOf(id, eink) {
    const src = fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
    const tut = src.indexOf('  var TUT = [');
    let from = src.indexOf(ART[id][0]);
    if (from < 0 || from > tut && ART[id][0] !== '  var TUT = [') from = tut;
    const to = ART[id][1] ? src.indexOf(ART[id][1], tut) : src.indexOf('\n  ];', tut) + 5;
    const ctx = {
      C: { eink: () => eink, t: (k) => k, pieceArt: () => '' }, eink: () => eink, ACCENT: '#4E00D2',
      COLS: ['#111111', '#222222', '#333333', '#444444'], SYMBOL: {},
      BUB: [null, '#E5584F', '#3D7FE0', '#3FA45B', '#E8B02E', '#9457D6'], BUB_DARK: [null, '#A8322C', '#245BB0', '#287A3F', '#B58410', '#6B3AA6'],
      BALL: ['#F4F1EA', '#C8172F', '#F2C12E', '#2FA862', '#7A4722', '#2457C5', '#F297BE', '#141414'],
    };
    try { return vm.runInNewContext(src.slice(from, to) + ';TUT.map(function (p) { return p.art; })', ctx); }
    catch (e) { return []; }
  }
  function testEinkPictures() {
    head('E-ink: the tutorial pictures are drawn in black and white (#2010)');
    for (const id of Object.keys(ART)) {
      const ink = artOf(id, true), usual = artOf(id, false);
      const left = [...new Set(notInk(ink.join('')))];
      ok(ink.length > 0 && !left.length, id + ': pictures were built and name no colour in E-ink' + (left.length ? ' (' + left.join(' ') + ')' : ''));
      ok(notInk(usual.join('')).length > 0, id + ': and keep their colours otherwise');
    }
  }

  function testEinkRibbons() {
    head('E-ink: the three Koi-Koi ribbons differ without colour (#2010)');
    const src = fs.readFileSync(path.join(ROOT, 'www/games/koikoi/index.html'), 'utf8');
    const from = src.indexOf('  function ribbon(kind)');
    const fn = src.slice(from, src.indexOf('  function special(c)', from));
    let draw = null;
    try { draw = vm.runInNewContext(fn + ';ribbon', { INK: '#3A2E2A', inkRibbons: () => true }); } catch (e) { /* reported below */ }
    const all = draw ? ['poem', 'blue', 'red'].map((k) => draw(k)) : [];
    ok(all.length === 3 && new Set(all).size === 3 && !notInk(all.join('')).length, 'poem, blue and plain are three black-and-white drawings');
  }

  function testEinkOrigins() {
    head('E-ink: the Beadgate origin line names no colour (#2010)');
    const dir = path.join(ROOT, 'www/lib/origins');
    const bad = LOCALE_CODES.filter((c) => !/"beadgate_ink"/.test(fs.readFileSync(path.join(dir, c + '.js'), 'utf8')));
    ok(LOCALE_CODES.length > 0 && !bad.length, 'every language has beadgate_ink' + (bad.length ? ' (not in: ' + bad.join(' ') + ')' : ''));
    ok(/table\[id \+ '_ink'\]/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'and the origin box reads it');
  }

  return { testEinkWords, testEinkAwards, testEinkOnlySome, testEinkSummaries, testEinkPictures, testEinkRibbons, testEinkOrigins };
};
