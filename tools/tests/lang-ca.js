'use strict';
// Catalan, the fourteenth language: left to right, Latin script, Western digits, added
// the way Italian and Brazilian Portuguese were. Its accents (à, è, é, í, ï, ò, ó, ú, ü, ç),
// middle dot (·) and typographic apostrophe sit in Nunito's Latin face, and a check below
// keeps every character inside it.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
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
  let latinRange = null;
  const inLatin = (ch) => {
    const c = ch.codePointAt(0);
    if (c < 0x80 || /\p{Extended_Pictographic}|[←-⇿☀-➿■-◿️‍×…•·←-↓⌘⇧⏎]/u.test(ch)) return true;
    return latinRange.some(([a, b]) => c >= a && c <= b);
  };
  function compare(label, src) {
    const en = dictOf(src, 'en') || {}, ca = dictOf(src, 'ca');
    ok(!!ca, label + ': has a Catalan dictionary');
    if (!ca) return;
    const keys = Object.keys(en);
    const miss = keys.filter((k) => !(k in ca));
    const stray = Object.keys(ca).filter((k) => !(k in en));
    ok(keys.length > 0 && !miss.length && !stray.length, label + ': ca has exactly the English keys (' + keys.length + ')' + (miss.length ? '; missing ' + miss.join(',') : '') + (stray.length ? '; extra ' + stray.join(',') : ''));
    const badHoles = keys.filter((k) => k in ca && holes(en[k]) !== holes(ca[k]));
    ok(!badHoles.length, label + ': ca placeholders match English' + (badHoles.length ? ' (' + badHoles.join(',') + ')' : ''));
    const empty = keys.filter((k) => k in ca && en[k].trim() && !ca[k].trim());
    ok(!empty.length, label + ': no ca string is empty where English has text' + (empty.length ? ' (' + empty.join(',') + ')' : ''));
    if (latinRange) {
      const off = keys.filter((k) => k in ca && [...ca[k]].some((ch) => !inLatin(ch) && en[k].indexOf(ch) < 0));
      ok(!off.length, label + ': every ca character is in the Latin face' + (off.length ? ' (' + off.join(',') + ')' : ''));
    }
  }

  function testCatalan() {
    head('Catalan');
    ok(LOCALE_CODES[LOCALE_CODES.length - 1] === 'ca', 'ca is the last of the test languages');
    const core = T.awardCore();
    const table = (core.match(/var LOCALES = \[([\s\S]*?)\];/) || [])[1] || '';
    ok(/\{ code: 'ca', label: 'Català',\s+dir: 'ltr', tag: 'ca',\s+date: 'ca-ES' \}\s*$/.test(table), 'LOCALES lists Catalan last, left to right, ca-ES dates');
    const fn = (core.match(/function deviceLang\(\)[\s\S]*?\n  \}/) || [])[0];
    ok(!!fn, 'deviceLang found');
    if (fn) {
      for (const [tag, want] of [['ca-ES', 'ca'], ['ca', 'ca'], ['ca-AD', 'ca'], ['el-GR', 'el'], ['en-US', 'en']]) {
        const sb = { out: null, global: { navigator: { languages: [tag], language: tag } } };
        vm.createContext(sb);
        vm.runInContext(fn + '\nout = deviceLang();', sb);
        ok(sb.out === want, 'a ' + tag + ' device opens in ' + want + ' (got ' + sb.out + ')');
      }
    }
    const css = read('www/lib/chogan.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const face = (css.match(/@font-face \{[^}]*nunito-latin\.woff2[^}]*\}/) || [])[0] || '';
    const range = (face.match(/unicode-range: ([^;]*);/) || [])[1] || '';
    latinRange = range.split(',').map((r) => r.trim().replace(/^U\+/, '').split('-').map((h) => parseInt(h, 16))).map(([a, b]) => [a, b === undefined ? a : b]);
    ok(latinRange.length > 2 && latinRange.every(([a, b]) => a >= 0 && b >= a) && latinRange.some(([a, b]) => a <= 0xB7 && b >= 0xFC) && latinRange.some(([a, b]) => a <= 0x2019 && b >= 0x2019), 'the Latin Nunito face covers ·, ç, accents and the typographic apostrophe (' + range + ')');

    compare('www/lib/chogan.js', core);
    compare('www/index.html', read('www/index.html'));

    const games = JSON.parse(read('www/games.json')).games;
    ok(games.length > 0, 'games listed (' + games.length + ')');
    const names = new Set();
    for (const g of games) {
      ok(!!(g.name.ca && g.summary.ca) && g.summary.ca !== g.summary.en && g.summary.ca !== g.summary.es, g.id + ': games.json has a Catalan name and summary');
      names.add(g.name.ca);
      const src = read('www/' + g.path);
      compare(g.id, src);
      const m = src.match(/\n    name: (\{[^\n]*\}),\n/) || src.match(/\n  var NAME = (\{[^\n]*\});\n/);
      let obj = null;
      try { obj = m ? vm.runInNewContext('(' + m[1] + ')') : null; } catch (e) { obj = null; }
      ok(!!obj && obj.ca === g.name.ca, g.id + ': the page names the game as games.json does (' + (obj && obj.ca) + ')');
    }
    ok(names.size === games.length, 'every game has its own Catalan name (' + names.size + ' of ' + games.length + ')');

    const ach = core.split('\n').filter((l) => /^\s*\{ id: '[^']+',.*den: '/.test(l));
    ok(ach.length > 200, 'awards read (' + ach.length + ')');
    const noCa = ach.filter((l) => !/ del: '[^']+', ca: '[^']+', dca: '[^']+' \},?$/.test(l)).map((l) => l.match(/id: '([^']+)'/)[1]);
    ok(!noCa.length, 'every award has a Catalan title and description' + (noCa.length ? ' (' + noCa.slice(0, 8).join(',') + ')' : ''));
    const caTitles = ach.map((l) => (l.match(/ ca: '([^']+)'/) || [])[1]).filter(Boolean);
    ok(new Set(caTitles).size === caTitles.length, 'no two awards share a Catalan title');

    // The solo player's name can be «Tu», so a line that may name them cannot put a verb after the
    // name or a preposition before it.
    const named = { backgammon: ['openingRoll'], corners: ['passToast'], dicelands: ['reinforce'], go: ['passedNote'], gorillas: ['hitOther', 'roundTo2'], hex: ['swapDid'], mancala: ['extraTurn'], nainjaune: ['playedN', 'potWonN', 'leadsN'], reversi: ['passNote'] };
    let seen = 0;
    for (const [id, keys] of Object.entries(named)) {
      const d = dictOf(read('www/games/' + id + '/index.html'), 'ca') || {};
      for (const k of keys) {
        const v = d[k];
        if (v !== undefined) seen++;
        ok(v !== undefined && !/\{(n|a|p)\} +\p{L}/u.test(v), id + '.' + k + ': no verb follows the player\'s name (' + v + ')');
      }
    }
    ok(seen === 12, 'the twelve Catalan lines that may name the player were read (' + seen + ')');

    let turns = 0;
    for (const g of games) {
      const d = dictOf(read('www/games/' + g.id + '/index.html'), 'ca') || {};
      for (const k of ['turnOf', 'playerTurn', 'playerWon', 'cmWon', 'fbWon', 'cmTurnName', 'fbTurnName', 'swTurn']) {
        if (!(k in d)) continue;
        const v = d[k];
        turns++;
        if (/(Guanya|Torn de|Mou) +\{(n|name)\}/.test(v)) ok(false, g.id + '.' + k + ': neutral before the name (' + v + ')');
      }
    }
    ok(turns > 50, 'Catalan turn and winner lines read (' + turns + ')');

    const afterWord = { airhockey: ['goalOf'], carrom: ['cmCovered'], football: ['fbGoalOf', 'fbOwnGoal'], pingpong: ['pointTo'], shelem: ['contract'], snooker: ['penaltyTo'] };
    let read7 = 0;
    for (const [id, keys] of Object.entries(afterWord)) {
      const d = dictOf(read('www/games/' + id + '/index.html'), 'ca') || {};
      for (const k of keys) {
        const v = d[k];
        if (v !== undefined) read7++;
        ok(v !== undefined && !/(?<![\p{L}’])(de|a|per|amb|en|del|al) +\{n\}/iu.test(v), id + '.' + k + ': no preposition before the player\'s name (' + v + ')');
      }
    }
    ok(read7 === 7, 'the seven Catalan lines with the name mid-sentence were read (' + read7 + ')');

    // Store listing, Play's locale ca
    const dir = 'fastlane/metadata/android/ca/';
    const have = ['title.txt', 'short_description.txt', 'full_description.txt'].every((f) => fs.existsSync(path.join(ROOT, dir + f)));
    ok(have, 'a ca store listing exists');
    if (have) {
      const full = read(dir + 'full_description.txt'), short = read(dir + 'short_description.txt').trim();
      ok([...full].length <= 4000 && [...short].length <= 80 && /à|è|é|ç|l·l/.test(full) && /\bjocs\b/.test(full), 'ca is in Catalan and within Play\'s limits (' + [...full].length + '/4000, ' + [...short].length + '/80)');
      const miss = games.filter((g) => full.indexOf('* ' + g.name.ca + ' ') < 0).map((g) => g.id);
      ok(!miss.length, 'ca lists every game by its Catalan name' + (miss.length ? ' (missing ' + miss.join(',') + ')' : ''));
    }
  }
  return { testCatalan };
};
