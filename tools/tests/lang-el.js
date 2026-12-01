'use strict';
// Greek, the thirteenth language (#1429): left to right, Western digits, added the way Italian
// was (#1406). Its letters are not in Nunito, so they come from the bundled Noto Sans Greek
// face; a check below keeps every Greek character inside that face's unicode-range, or it
// would be drawn in the phone's own font, as Persian once was (#684).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  // A language block `el: { … }` at 4 to 8 spaces, reading double-quoted values too.
  const dictOf = (src, code) => {
    const m = src.match(new RegExp('\\n\\s{4,8}' + code + ':\\s*\\{'));
    if (!m) return null;
    let i = src.indexOf('{', m.index), depth = 0, j = i;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) break;
    }
    const out = {}, re = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
    let x;
    while ((x = re.exec(src.slice(i, j)))) out[x[1]] = x[2] !== undefined ? x[2] : x[3];
    return out;
  };
  const holes = (t) => (t.match(/\{[a-z]+\}/g) || []).sort().join();
  const parseRange = (range) => range.split(',').map((r) => r.trim().replace(/^U\+/, '').split('-').map((h) => parseInt(h, 16))).map(([a, b]) => [a, b === undefined ? a : b]);
  let latin = null, greek = null;
  const inFaces = (ch) => {
    const c = ch.codePointAt(0);
    if (c < 0x80 || /\p{Extended_Pictographic}|[←-⇿☀-➿■-◿️‍×…•·←-↓⌘⇧⏎]/u.test(ch)) return true;
    return latin.concat(greek).some(([a, b]) => c >= a && c <= b);
  };
  function compare(label, src) {
    const en = dictOf(src, 'en') || {}, el = dictOf(src, 'el');
    ok(!!el, label + ': has a Greek dictionary');
    if (!el) return;
    const keys = Object.keys(en);
    const miss = keys.filter((k) => !(k in el));
    const stray = Object.keys(el).filter((k) => !(k in en));
    ok(keys.length > 0 && !miss.length && !stray.length, label + ': el has exactly the English keys (' + keys.length + ')' + (miss.length ? '; missing ' + miss.join(',') : '') + (stray.length ? '; extra ' + stray.join(',') : ''));
    const badHoles = keys.filter((k) => k in el && holes(en[k]) !== holes(el[k]));
    ok(!badHoles.length, label + ': el placeholders match English' + (badHoles.length ? ' (' + badHoles.join(',') + ')' : ''));
    const empty = keys.filter((k) => k in el && en[k].trim() && !el[k].trim());
    ok(!empty.length, label + ': no el string is empty where English has text' + (empty.length ? ' (' + empty.join(',') + ')' : ''));
    if (latin && greek) {
      const off = keys.filter((k) => k in el && [...el[k]].some((ch) => !inFaces(ch) && en[k].indexOf(ch) < 0));
      ok(!off.length, label + ': every el character is in the Latin or Greek face' + (off.length ? ' (' + off.join(',') + ')' : ''));
    }
  }

  function testGreek() {
    head('Greek (#1429)');
    ok(LOCALE_CODES[LOCALE_CODES.length - 1] === 'el', 'el is the last of the test languages');
    const core = T.awardCore();
    const table = (core.match(/var LOCALES = \[([\s\S]*?)\];/) || [])[1] || '';
    ok(/\{ code: 'el', label: 'Ελληνικά',\s+dir: 'ltr', tag: 'el',\s+date: 'el-GR' \}\s*$/.test(table), 'LOCALES lists Greek last, left to right, el-GR dates');
    const fn = (core.match(/function deviceLang\(\)[\s\S]*?\n  \}/) || [])[0];
    ok(!!fn, 'deviceLang found');
    if (fn) {
      for (const [tag, want] of [['el-GR', 'el'], ['el', 'el'], ['el-CY', 'el'], ['it-IT', 'it'], ['en-US', 'en']]) {
        const sb = { out: null, global: { navigator: { languages: [tag], language: tag } } };
        vm.createContext(sb);
        vm.runInContext(fn + '\nout = deviceLang();', sb);
        ok(sb.out === want, 'a ' + tag + ' device opens in ' + want + ' (got ' + sb.out + ')');
      }
    }
    const css = read('www/lib/chogan.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rangeOf = (file) => (((css.match(new RegExp('@font-face \\{[^}]*' + file.replace('.', '\\.') + '[^}]*\\}')) || [])[0] || '').match(/unicode-range: ([^;]*);/) || [])[1] || '';
    latin = parseRange(rangeOf('nunito-latin.woff2'));
    greek = parseRange(rangeOf('noto-greek.woff2'));
    ok(greek.length > 2 && greek.every(([a, b]) => a >= 0 && b >= a) && greek.some(([a, b]) => a <= 0x3B1 && b >= 0x3C9) && greek.some(([a, b]) => a <= 0x386 && b >= 0x386) && greek.some(([a, b]) => a <= 0x3CA && b >= 0x3CE),
      'the Greek face covers α to ω, Ά and the accented small letters (' + rangeOf('noto-greek.woff2') + ')');
    ok(fs.existsSync(path.join(ROOT, 'www/fonts/noto-greek.woff2')) && fs.existsSync(path.join(ROOT, 'www/fonts/OFL-NotoSans.txt')), 'the Greek font and its licence ship with the app');

    compare('www/lib/chogan.js', core);
    compare('www/index.html', read('www/index.html'));

    const games = JSON.parse(read('www/games.json')).games;
    ok(games.length > 0, 'games listed (' + games.length + ')');
    const names = new Set();
    for (const g of games) {
      ok(!!(g.name.el && g.summary.el) && /[α-ω]/.test(g.summary.el), g.id + ': games.json has a Greek name and summary');
      names.add(g.name.el);
      const src = read('www/' + g.path);
      compare(g.id, src);
      const m = src.match(/\n    name: (\{[^\n]*\}),\n/) || src.match(/\n  var NAME = (\{[^\n]*\});\n/);
      let obj = null;
      try { obj = m ? vm.runInNewContext('(' + m[1] + ')') : null; } catch (e) { obj = null; }
      ok(!!obj && obj.el === g.name.el, g.id + ': the page names the game as games.json does (' + (obj && obj.el) + ')');
    }
    ok(names.size === games.length, 'every game has its own Greek name (' + names.size + ' of ' + games.length + ')');

    const ach = core.split('\n').filter((l) => /^\s*\{ id: '[^']+',.*den: '/.test(l));
    ok(ach.length > 200, 'awards read (' + ach.length + ')');
    const noEl = ach.filter((l) => !/ dit: '[^']+', el: '[^']*[α-ω][^']*', del: '[^']*[α-ω][^']*' \},?$/.test(l)).map((l) => l.match(/id: '([^']+)'/)[1]);
    ok(!noEl.length, 'every award has a Greek title and description' + (noEl.length ? ' (' + noEl.slice(0, 8).join(',') + ')' : ''));
    const elTitles = ach.map((l) => (l.match(/ el: '([^']+)'/) || [])[1]).filter(Boolean);
    ok(new Set(elTitles).size === elTitles.length, 'no two awards share a Greek title');

    // The solo player's name can be «Εσύ», which takes a second-person verb and no article or
    // preposition, so these lines keep it in a slot: «Πάσο: {n}», not «{n} πάσαρε».
    const named = { backgammon: ['openingRoll'], corners: ['passToast'], dicelands: ['reinforce'], go: ['passedNote'], gorillas: ['hitOther', 'roundTo2'], hex: ['swapDid'], mancala: ['extraTurn'], nainjaune: ['playedN', 'potWonN', 'leadsN'], reversi: ['passNote'] };
    let seen = 0;
    for (const [id, keys] of Object.entries(named)) {
      const d = dictOf(read('www/games/' + id + '/index.html'), 'el') || {};
      for (const k of keys) {
        const v = d[k];
        if (v !== undefined) seen++;
        ok(v !== undefined && !/\{(n|a|b|p)\} +\p{L}/u.test(v), id + '.' + k + ': no verb follows the player\'s name (' + v + ')');
      }
    }
    ok(seen === 12, 'the twelve Greek lines that may name the player were read (' + seen + ')');

    // Whose turn it is and who won («Κερδίζει ο {n}», «Σειρά του {n}» would read «ο Εσύ»)
    let turns = 0;
    for (const g of games) {
      const d = dictOf(read('www/games/' + g.id + '/index.html'), 'el') || {};
      for (const k of ['turnOf', 'playerTurn', 'playerWon', 'cmWon', 'fbWon', 'cmTurnName', 'fbTurnName', 'swTurn']) {
        if (typeof d[k] !== 'string') continue;
        turns++;
        if (/(?<!\p{L})(ο|η|του|της|τον|την) +\{(n|name)\}/u.test(d[k])) ok(false, g.id + '.' + k + ': no article before the name (' + d[k] + ')');
      }
    }
    ok(turns > 50, 'Greek turn and winner lines read (' + turns + ')');

    // Nor a preposition: «Γκολ του Εσύ», «από Εσύ»
    const afterWord = { airhockey: ['goalOf'], carrom: ['cmCovered'], football: ['fbGoalOf', 'fbOwnGoal'], pingpong: ['pointTo'], shelem: ['contract'], snooker: ['penaltyTo'] };
    let read7 = 0;
    for (const [id, keys] of Object.entries(afterWord)) {
      const d = dictOf(read('www/games/' + id + '/index.html'), 'el') || {};
      for (const k of keys) {
        const v = d[k];
        if (v !== undefined) read7++;
        ok(v !== undefined && !/(?<!\p{L})(από|για|σε|στον|στη|στην|με|του|της|ο|η) +\{n\}/iu.test(v), id + '.' + k + ': no preposition or article before the player\'s name (' + v + ')');
      }
    }
    ok(read7 === 7, 'the seven Greek lines with the name mid-sentence were read (' + read7 + ')');

    // Store listing, Play's locale el-GR
    const dir = 'fastlane/metadata/android/el-GR/';
    const have = ['title.txt', 'short_description.txt', 'full_description.txt'].every((f) => fs.existsSync(path.join(ROOT, dir + f)));
    ok(have, 'an el-GR store listing exists');
    if (have) {
      const full = read(dir + 'full_description.txt'), short = read(dir + 'short_description.txt').trim();
      ok([...full].length <= 4000 && [...short].length <= 80 && /παιχνίδια/.test(full), 'it is in Greek and within Play\'s limits (' + [...full].length + '/4000, ' + [...short].length + '/80)');
      const miss = games.filter((g) => full.indexOf('* ' + g.name.el + ' ') < 0).map((g) => g.id);
      ok(!miss.length, 'it lists every game by its Greek name' + (miss.length ? ' (missing ' + miss.join(',') + ')' : ''));
    }
  }
  return { testGreek };
};
