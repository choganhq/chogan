'use strict';
// Italian, the twelfth language (#1406): left to right, Latin script, Western digits, added
// the way Brazilian Portuguese was (#1091). Its accents (à, è, é, ì, ò, ù) and the typographic
// apostrophe sit in Nunito's Latin face, and a check below keeps every character inside it.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  // A language block `it: { … }` at 4 to 8 spaces, as testLocales reads them, but reading
  // double-quoted values too ("{n}'s turn"), so no English key escapes the comparison.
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
  // The Latin Nunito face's unicode-range, read from chogan.css below; an Italian character
  // outside it would be drawn in the phone's own font, as Persian once was (#684).
  let latinRange = null;
  const inLatin = (ch) => {
    const c = ch.codePointAt(0);
    if (c < 0x80 || /\p{Extended_Pictographic}|[←-⇿☀-➿■-◿️‍×…•·←-↓⌘⇧⏎]/u.test(ch)) return true;
    return latinRange.some(([a, b]) => c >= a && c <= b);
  };
  function compare(label, src) {
    const en = dictOf(src, 'en') || {}, it = dictOf(src, 'it');
    ok(!!it, label + ': has an Italian dictionary');
    if (!it) return;
    const keys = Object.keys(en);
    const miss = keys.filter((k) => !(k in it));
    const stray = Object.keys(it).filter((k) => !(k in en));
    ok(keys.length > 0 && !miss.length && !stray.length, label + ': it has exactly the English keys (' + keys.length + ')' + (miss.length ? '; missing ' + miss.join(',') : '') + (stray.length ? '; extra ' + stray.join(',') : ''));
    const badHoles = keys.filter((k) => k in it && holes(en[k]) !== holes(it[k]));
    ok(!badHoles.length, label + ': it placeholders match English' + (badHoles.length ? ' (' + badHoles.join(',') + ')' : ''));
    const empty = keys.filter((k) => k in it && en[k].trim() && !it[k].trim());
    ok(!empty.length, label + ': no it string is empty where English has text' + (empty.length ? ' (' + empty.join(',') + ')' : ''));
    if (latinRange) {
      const off = keys.filter((k) => k in it && [...it[k]].some((ch) => !inLatin(ch) && en[k].indexOf(ch) < 0));
      ok(!off.length, label + ': every it character is in the Latin face' + (off.length ? ' (' + off.join(',') + ')' : ''));
    }
  }

  function testItalian() {
    head('Italian (#1406)');
    ok(LOCALE_CODES.includes('it'), 'it is one of the test languages');
    const core = T.awardCore();
    const table = (core.match(/var LOCALES = \[([\s\S]*?)\];/) || [])[1] || '';
    ok(/\{ code: 'it', label: 'Italiano',\s+dir: 'ltr', tag: 'it',\s+date: 'it-IT' \}/.test(table), 'LOCALES lists Italian, left to right, it-IT dates');
    const fn = (core.match(/function deviceLang\(\)[\s\S]*?\n  \}/) || [])[0];
    ok(!!fn, 'deviceLang found');
    if (fn) {
      for (const [tag, want] of [['it-IT', 'it'], ['it', 'it'], ['it-CH', 'it'], ['pt-BR', 'pt'], ['en-US', 'en']]) {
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
    ok(latinRange.length > 2 && latinRange.every(([a, b]) => a >= 0 && b >= a) && latinRange.some(([a, b]) => a <= 0xE0 && b >= 0xF9) && latinRange.some(([a, b]) => a <= 0x2019 && b >= 0x2019), 'the Latin Nunito face covers à, è, ù and the typographic apostrophe (' + range + ')');

    compare('www/lib/chogan.js', core);
    compare('www/index.html', read('www/index.html'));

    const games = JSON.parse(read('www/games.json')).games;
    ok(games.length > 0, 'games listed (' + games.length + ')');
    const names = new Set();
    for (const g of games) {
      ok(!!(g.name.it && g.summary.it) && g.summary.it !== g.summary.en && g.summary.it !== g.summary.pt, g.id + ': games.json has an Italian name and summary');
      names.add(g.name.it);
      const src = read('www/' + g.path);
      compare(g.id, src);
      const m = src.match(/\n    name: (\{[^\n]*\}),\n/) || src.match(/\n  var NAME = (\{[^\n]*\});\n/);
      let obj = null;
      try { obj = m ? vm.runInNewContext('(' + m[1] + ')') : null; } catch (e) { obj = null; }
      ok(!!obj && obj.it === g.name.it, g.id + ': the page names the game as games.json does (' + (obj && obj.it) + ')');
    }
    ok(names.size === games.length, 'every game has its own Italian name (' + names.size + ' of ' + games.length + ')');

    const ach = core.split('\n').filter((l) => /^\s*\{ id: '[^']+',.*den: '/.test(l));
    ok(ach.length > 200, 'awards read (' + ach.length + ')');
    const noIt = ach.filter((l) => !/ dpt: '[^']+', it: '[^']+', dit: '[^']+'(, el: '[^']+', del: '[^']+')?(, ca: '[^']+', dca: '[^']+')? \},?$/.test(l)).map((l) => l.match(/id: '([^']+)'/)[1]);
    ok(!noIt.length, 'every award has an Italian title and description' + (noIt.length ? ' (' + noIt.slice(0, 8).join(',') + ')' : ''));
    const itTitles = ach.map((l) => (l.match(/ it: '([^']+)'/) || [])[1]).filter(Boolean);
    ok(new Set(itTitles).size === itTitles.length, 'no two awards share an Italian title');

    // The solo player's name can be «Tu», so a line that may name them cannot put a verb after the
    // name: backgammon opened with «Tu ha tirato 4».
    const named = { backgammon: ['openingRoll'], corners: ['passToast'], dicelands: ['reinforce'], go: ['passedNote'], gorillas: ['hitOther', 'roundTo2'], hex: ['swapDid'], mancala: ['extraTurn'], nainjaune: ['playedN', 'potWonN', 'leadsN'], reversi: ['passNote'] };
    let seen = 0;
    for (const [id, keys] of Object.entries(named)) {
      const src = read('www/games/' + id + '/index.html');
      const it = src.slice(src.search(/\n\s*it: \{/));
      for (const k of keys) {
        const v = (it.match(new RegExp('\\b' + k + ": (?:'((?:[^'\\\\]|\\\\.)*)'|\"([^\"]*)\")")) || []).slice(1).find((x) => x !== undefined);
        if (v !== undefined) seen++;
        ok(v !== undefined && !/\{(n|a|p)\} +\p{L}/u.test(v), id + '.' + k + ': no verb follows the player\'s name (' + v + ')');
      }
    }
    ok(seen === 12, 'the twelve Italian lines that may name the player were read (' + seen + ')');

    // Whose turn it is and who won can name the player too («Vince Tu», «Tocca a Tu»), in any game
    let turns = 0;
    for (const g of games) {
      const src = read('www/games/' + g.id + '/index.html');
      const from = src.search(/\n\s*it: \{/);
      const it = src.slice(from);
      for (const m of it.matchAll(/\b(turnOf|playerTurn|playerWon|cmWon|fbWon|cmTurnName|fbTurnName|swTurn): (?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/g)) {
        const v = m[2] !== undefined ? m[2] : m[3];
        turns++;
        if (/(Vince|Tocca a|Muove|Turno di) +\{(n|name)\}/.test(v)) ok(false, g.id + '.' + m[1] + ': neutral before the name (' + v + ')');
      }
    }
    ok(turns > 50, 'Italian turn and winner lines read (' + turns + ')');

    // Nor a preposition before it: a goal against the bot read «Gol di Tu!»
    const afterWord = { airhockey: ['goalOf'], carrom: ['cmCovered'], football: ['fbGoalOf', 'fbOwnGoal'], pingpong: ['pointTo'], shelem: ['contract'], snooker: ['penaltyTo'] };
    let read7 = 0;
    for (const [id, keys] of Object.entries(afterWord)) {
      const src = read('www/games/' + id + '/index.html');
      const it = src.slice(src.search(/\n\s*it: \{/));
      for (const k of keys) {
        const v = (it.match(new RegExp('\\b' + k + ": (?:'((?:[^'\\\\]|\\\\.)*)'|\"([^\"]*)\")")) || []).slice(1).find((x) => x !== undefined);
        if (v !== undefined) read7++;
        ok(v !== undefined && !/(?<![\p{L}’])(di|a|da|per|con|su) +\{n\}/iu.test(v), id + '.' + k + ': no preposition before the player\'s name (' + v + ')');
      }
    }
    ok(read7 === 7, 'the seven Italian lines with the name mid-sentence were read (' + read7 + ')');

    // Store listing, Play's locale it-IT
    const dir = 'fastlane/metadata/android/it-IT/';
    const have = ['title.txt', 'short_description.txt', 'full_description.txt'].every((f) => fs.existsSync(path.join(ROOT, dir + f)));
    ok(have, 'an it-IT store listing exists');
    if (have) {
      const full = read(dir + 'full_description.txt'), short = read(dir + 'short_description.txt').trim();
      ok([...full].length <= 4000 && [...short].length <= 80 && /à|è|ù/.test(full) && /\bgiochi\b/.test(full), 'it is in Italian and within Play\'s limits (' + [...full].length + '/4000, ' + [...short].length + '/80)');
      const miss = games.filter((g) => full.indexOf('* ' + g.name.it + ' ') < 0).map((g) => g.id);
      ok(!miss.length, 'it lists every game by its Italian name' + (miss.length ? ' (missing ' + miss.join(',') + ')' : ''));
    }
  }
  return { testItalian };
};
