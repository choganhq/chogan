'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  // #1502: guess a five-letter word in six tries; the word language is chosen apart from the app's
  function testFiveLetters() {
    const games = T.games();
    head('Five Letters (#1502)');
    const t0 = Date.now();
    const file = path.join(ROOT, 'www/games/fiveletters/index.html');
    ok(fs.existsSync(file), 'the Five Letters page exists');
    const E = loadEngine('fiveletters', 'FiveLettersEngineFactory');
    const html = fs.readFileSync(file, 'utf8');
    const ev = (g, a) => E.evaluate(g.split(''), a.split(''));
    ok(E.LEN === 5 && E.TRIES === 6, 'five letters, six tries');

    // scoring: duplicates are handed out one colour per copy of the answer's letter
    ok(ev('crane', 'crane') === 'ggggg', 'the right word is all green');
    ok(ev('abcde', 'fghij') === 'xxxxx', 'no shared letter is all grey');
    ok(ev('speed', 'abide') === 'xxyxy', 'speed against abide: one e in the answer gives one yellow, the second e is grey (' + ev('speed', 'abide') + ')');
    ok(ev('allee', 'eagle') === 'yyxyg', 'allee against eagle: the last e is green, the first e takes the answer\'s other e, the second l is grey (' + ev('allee', 'eagle') + ')');
    ok(ev('eerie', 'melee') === 'ygxxg', 'eerie against melee: greens first, then the one spare e is yellow (' + ev('eerie', 'melee') + ')');
    ok(ev('lilac', 'label') === 'gxyyx', 'lilac against label: the first l green, the second l yellow, a yellow, the rest grey (' + ev('lilac', 'label') + ')');
    ok(ev('aaaaa', 'abaca') === 'gxgxg', 'five of one letter against three: three green, two grey (' + ev('aaaaa', 'abaca') + ')');
    ok(ev('xaabb', 'baaxy') === 'yggyx', 'greens are taken first, then yellows left to right (' + ev('xaabb', 'baaxy') + ')');
    ok(ev('geese', 'eerie') === 'xgyxg', 'geese against eerie (' + ev('geese', 'eerie') + ')');

    // a game: win and loss
    const W = E.newGame('en', { t: 'crane'.split(''), h: '' }, false);
    ok(!E.started(W) && E.type(W, 'c') && E.started(W) && E.back(W) && !E.started(W), 'typing starts a board and deleting empties it again');
    'slate'.split('').forEach((c) => E.type(W, c));
    ok(!E.type(W, 'x') && W.cur.length === 5 && !E.type(E.newGame('en', { t: 'crane'.split('') }, false), '1'), 'a sixth letter and a non-letter are refused');
    const r1 = E.submit(W);
    ok(r1.type === 'next' && W.rows.length === 1 && W.rows[0].m === ev('slate', 'crane'), 'a full row is scored and play goes on');
    'crane'.split('').forEach((c) => E.type(W, c));
    ok(E.submit(W).type === 'won' && W.over === 'won' && E.stars(W) === 3 && E.submit(W).type === 'over', 'the right word wins in two tries for three stars, and nothing more counts');
    const Sh = E.newGame('en', { t: 'crane'.split('') }, false);
    'ab'.split('').forEach((c) => E.type(Sh, c));
    ok(E.submit(Sh).type === 'short' && !Sh.rows.length, 'a short row is not sent');
    const L = E.newGame('en', { t: 'crane'.split('') }, false);
    let last = null;
    for (let k = 0; k < 6; k++) { 'stout'.split('').forEach((c) => E.type(L, c)); last = E.submit(L); }
    ok(last.type === 'lost' && L.over === 'lost' && L.rows.length === 6 && E.stars(L) === 0, 'six wrong rows end the game as lost');
    const M = E.newGame('en', { t: 'crane'.split('') }, false);
    ['slate', 'trace'].forEach((w) => { w.split('').forEach((c) => E.type(M, c)); E.submit(M); });
    const ks = E.keyStates(M);
    ok(ks.s === 'x' && ks.a === 'g' && ks.e === 'g' && ks.r === 'g' && ks.c === 'y', 'a key keeps the best colour it earned (green over yellow over grey)');

    // hard mode
    const H = E.newGame('en', { t: 'crane'.split('') }, true);
    'slate'.split('').forEach((c) => E.type(H, c)); E.submit(H);
    'brick'.split('').forEach((c) => E.type(H, c));
    const hb = E.submit(H);
    ok(hb.type === 'hard' && H.rows.length === 1, 'hard mode refuses a guess that drops a found letter');
    while (E.back(H)); 'crone'.split('').forEach((c) => E.type(H, c));
    ok(E.submit(H).type === 'hard', 'hard mode refuses a guess that moves a green letter');

    // the lists: every word is five boxes, unique, letters only, from its own keyboard
    const langs = E.langs();
    ok(JSON.stringify(langs.slice().sort()) === JSON.stringify(LOCALE_CODES.slice().sort()), 'the picker lists every language that has a word list, and every locale has one (' + langs.join(' ') + ')');
    let total = 0;
    const badLen = [], dup = [], nonLetter = [], thin = [];
    for (const a of langs) {
      const L2 = E.list(a);
      total += L2.length;
      if (L2.length < 90) thin.push(a + ' ' + L2.length);
      if (new Set(L2.map((o) => o.t.join(''))).size !== L2.length) dup.push(a);
      for (const o of L2) {
        if (o.t.length !== 5) badLen.push(a + ':' + o.t.join(''));
        if (!o.t.every((c) => E.isLetter(a, c))) nonLetter.push(a + ':' + o.t.join(''));
        if (/[0-9\s\-.,!?]/.test(o.t.join(''))) nonLetter.push(a + ':' + o.t.join(''));
      }
    }
    ok(total > 1300 && !thin.length, 'every language has at least 90 words (' + total + ' in all' + (thin.length ? '; short ' + thin.join(', ') : '') + ')');
    ok(!badLen.length, 'every answer is exactly five boxes' + (badLen.length ? ' (' + badLen.slice(0, 6).join(', ') + ')' : ''));
    ok(!dup.length, 'no answer appears twice in a list' + (dup.length ? ' (' + dup.join(', ') + ')' : ''));
    ok(!nonLetter.length, 'every box of every answer is a letter of its own keyboard' + (nonLetter.length ? ' (' + nonLetter.slice(0, 6).join(', ') + ')' : ''));
    ok(E.list('zh').every((o) => /^[a-z]{5}$/.test(o.t.join('')) && /^[一-鿿]{2}$/.test(o.h)), 'Chinese answers are five toneless pinyin letters with two characters each');
    // a test player solves every word by typing its boxes on its own language's keyboard
    const bad = [];
    for (const a of langs) for (const o of E.list(a)) {
      const S = E.newGame(a, o, false);
      o.t.forEach((c) => E.type(S, c));
      if (E.submit(S).type !== 'won') bad.push(a + ':' + o.t.join(''));
    }
    ok(!bad.length, 'a test player types and wins every one of the ' + total + ' words' + (bad.length ? ' (fails: ' + bad.slice(0, 6).join(', ') + ')' : ''));
    ok(E.rows('fa').flat().length > 30 && E.rows('hi').flat().length > 40 && E.rows('en').flat().join('') === 'qwertyuiopasdfghjklzxcvbnm', 'the keyboards: Persian and Hindi hold their own letters, English holds a to z');
    ok(E.norm('fa', 'آهو').join('') === 'اهو' && E.norm('ru', 'ёж').join('') === 'еж' && E.norm('de', 'FÜNF').join('') === 'fünf', 'look-alike letters fold to one key (آ/ا, ё/е) and capitals to small letters');

    // the word language is separate from the app language
    ok(E.wordLang('', 'fa') === 'fa' && E.wordLang('', 'de') === 'de' && E.wordLang(undefined, 'xx') === 'en', 'with no choice the words follow the app, and English when the app language has no list');
    ok(E.wordLang('ru', 'en') === 'ru' && E.wordLang('zz', 'fr') === 'fr' && E.wordLang(7, 'pl') === 'pl' && E.wordLang('constructor', 'en') === 'en', 'a saved choice wins; an unknown or odd value falls back to the default');
    ok(langs.every((a) => typeof E.AUTONYM[a] === 'string' && E.AUTONYM[a].length > 1) && E.AUTONYM.de === 'Deutsch' && E.AUTONYM.fa === 'فارسی', 'every picker entry is shown by its own name in its own script');
    ok(E.RTL.fa && E.RTL.ar && !E.RTL.en && !E.RTL.hi, 'the board runs right to left for Persian and Arabic words only');
    // English, Polish, Italian and Chinese share plain a to z (accents are folded, pinyin is Latin); every
    // other language has its own set of keys
    const kb = (a) => E.rows(a).flat().join('');
    const own = ['en', 'fa', 'ar', 'ru', 'el', 'hi', 'de', 'es', 'pt', 'fr'];
    ok(new Set(own.map(kb)).size === own.length && kb('pl') === kb('en') && kb('it') === kb('en') && kb('zh') === kb('en') && kb('ca') === kb('pt'), 'the keyboard follows the word language: ten different key sets, Catalan shares Portuguese, and plain a to z for English, Polish, Italian and Chinese');

    // the daily: deterministic, and apart for each word language
    const ids = langs.map((a) => E.dailyId(a));
    ok(new Set(ids).size === langs.length, 'each word language draws its daily from its own id');
    ok(E.pick('en', 123456).t.join('') === E.pick('en', 123456).t.join('') && E.pick('fa', 99).t.join('') === E.pick('fa', 99).t.join(''), 'one seed gives the same word every time');
    let differ = 0;
    for (let s = 1; s <= 40; s++) if (E.pick('en', s * 7919).t.join('') !== E.pick('de', s * 7919).t.join('')) differ++;
    ok(differ >= 38, 'the same seed gives different words in different languages (' + differ + ' of 40)');
    const seeds = new Set();
    for (let s = 0; s < 60; s++) seeds.add(E.pick('en', s * 104729 + 13).t.join(''));
    ok(seeds.size > 40, 'different seeds give different words (' + seeds.size + ' of 60)');
    ok(/C\.daily\(E\.dailyId\(lang\), dailyDate\)\.seed/.test(html), 'the daily game is seeded by the core\'s daily seed under the word language\'s id');

    // saves
    const V = E.newGame('de', E.list('de')[3], true);
    'spiel'.split('').forEach((c) => E.type(V, c)); E.submit(V);
    ok(E.valid(V) && E.valid(JSON.parse(JSON.stringify(V))), 'a game in progress passes the save check');
    const b1 = JSON.parse(JSON.stringify(V)); b1.rows[0].m = 'ggggg';
    const b2 = JSON.parse(JSON.stringify(V)); b2.lang = 'zz';
    const b3 = JSON.parse(JSON.stringify(V)); b3.a = ['a', '1', 'b', 'c', 'd'];
    const b4 = JSON.parse(JSON.stringify(V)); b4.over = 'won';
    ok(!E.valid(b1) && !E.valid(b2) && !E.valid(b3) && !E.valid(b4) && !E.valid(null), 'a tampered or broken save is refused');

    // strings: every key the page uses is in every locale
    const strBlock = html.slice(html.indexOf('strings: {'), html.indexOf('\n  var params'));
    const keys = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const CORE_KEYS = ['help', 'keyboard', 'tutorial', 'done', 'daily', 'resetWarn', 'dailyDone', 'settings'];
    const ownKeys = keys.filter((k) => CORE_KEYS.indexOf(k) < 0 && new RegExp('\\n      en: \\{[\\s\\S]*?[\\s,{]' + k + ': \'').test(strBlock));
    ok(ownKeys.length >= 30 && ownKeys.indexOf('flWordLang') >= 0, 'the page names its own strings (' + ownKeys.length + ' keys), including the word-language caption');
    const missing = [];
    for (const loc of LOCALE_CODES) {
      const m = strBlock.match(new RegExp('\\n      ' + loc + ': \\{([\\s\\S]*?)\\n      \\}'));
      if (!m) { missing.push(loc + ':*'); continue; }
      for (const k of ownKeys.concat(['rules', 'board', 'flHowZh', 'flHowHi', 'flLangNote'])) if (!new RegExp('(^|[\\s,{])' + k + ': \'[^\']+\'').test(m[1])) missing.push(loc + ':' + k);
    }
    ok(!missing.length, 'every string the page uses is non-empty in all ' + LOCALE_CODES.length + ' locales' + (missing.length ? ' (missing ' + missing.slice(0, 8).join(', ') + ')' : ''));
    const enKeys = [...strBlock.match(/\n {6}en: \{([\s\S]*?)\n {6}\}/)[1].matchAll(/([A-Za-z0-9]+): '/g)].map((m) => m[1]);
    ok(['again', 'help', 'daily', 'done', 'time'].every((k) => enKeys.indexOf(k) < 0), 'the page does not redefine a core label (again, help, daily, done, time)');
    ok(LOCALE_CODES.every((loc) => { const m = strBlock.match(new RegExp('\\n      ' + loc + ': \\{([\\s\\S]*?)\\n      \\}')); return m && [1, 2, 3].every((n) => new RegExp('tutTitle' + n + ": '[^']+'").test(m[1]) && new RegExp('tutText' + n + ": '[^']+'").test(m[1])); }) && (html.match(/\{ title: C\.t\('tutTitle\d'\)/g) || []).length === 3, 'three tutorial cards in every locale');
    ok(!/flWordLang[^\n]*en:/.test(strBlock) && /E\.AUTONYM\[l\]/.test(html), 'the picker uses the languages\' own names, not locale keys');

    const gm = games.find((g) => g.id === 'fiveletters');
    ok(!!gm && games.filter((g) => g.id === 'fiveletters').length === 1 && gm.cat === 'puzzle' && gm.people === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'Five Letters is listed once, as a one-player puzzle, with a name and summary in every locale');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page and games.json give the game the same name in every locale');

    // the accent (as in tools/tests/petals.js)
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => { const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const dE = (p, q) => { const a = lab(p), b = lab(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const col = gm ? gm.color : '';
    const others = games.filter((g) => g.id !== 'fiveletters' && /^#[0-9A-Fa-f]{6}$/.test(g.color));
    const same = others.filter((g) => gm && g.cat === gm.cat);
    ok(others.length > 50 && same.length > 5, 'the accent is compared against ' + others.length + ' games, ' + same.length + ' of them puzzles');
    const near = (set) => set.reduce((b, g) => { const d = dE(col, g.color); return d < b[0] ? [d, g.id] : b; }, [1e9, '']);
    ok(near(same)[0] >= 15, 'the accent ' + col + ' is at least ΔE 15 from every puzzle game (nearest ' + near(same)[1] + ', ' + near(same)[0].toFixed(1) + ')');
    ok(near(others)[0] >= 8, 'the accent is at least ΔE 8 from every other game (nearest ' + near(others)[1] + ', ' + near(others)[0].toFixed(1) + ')');
    const con = 1.05 / (lum(col) + 0.05);
    ok(con >= 4.5, 'white text on the accent reads at 4.5:1 or more (' + con.toFixed(2) + ')');
    ok(html.indexOf("var ACCENT = '" + col + "'") >= 0, 'the page uses the listed accent');
    // the colours of the tiles are not the accent's and not the theme's
    const tiles = ['#1E7B62', '#F2B33D', '#5B6270'];
    ok(tiles.every((c) => html.indexOf(c) > 0) && 1.05 / (lum('#1E7B62') + 0.05) >= 4.5 && 1.05 / (lum('#5B6270') + 0.05) >= 4.5 && (lum('#F2B33D') + 0.05) / (lum('#1F1600') + 0.05) >= 4.5, 'the three tile colours are fixed and their text reads at 4.5:1 or more');
    ok(/\.fl-ok::after/.test(html) && /\.fl-mv::after/.test(html), 'right place and wrong place carry a mark as well as a colour');

    const icon = fs.readFileSync(path.join(ROOT, 'www/games/fiveletters/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') === icon.indexOf('<rect'), 'the icon sits on the game\'s soft tint');
    ok(/class: 'ch-fit'|class: 'ch-fit /.test(html) && /ch-split/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && !/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|(^|[^-])aspect-ratio:/m.test(html.replace(/--fit-ar/g, '')), 'core layout, a tutorial, no direct storage, history, network, timer or aspect-ratio property');
    ok(/prefs\.words/.test(html) && /ctx\.store\.(get|set)\('prefs'/.test(html) && /E\.wordLang\(prefs\.words/.test(html), 'the word language is a saved game preference run through wordLang');
    const coreCss = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const used = [...new Set([...html.matchAll(/var\((--c-[a-z0-9-]+)/g)].map((m) => m[1]))];
    const unknown = used.filter((v) => coreCss.indexOf(v + ':') < 0);
    ok(used.length > 3 && !unknown.length, 'every core colour token it uses exists in chogan.css (' + used.length + ' used' + (unknown.length ? '; unknown: ' + unknown.join(', ') : '') + ')');
    ok(Date.now() - t0 < 4000, 'the Five Letters tests finish in under 4 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testFiveLetters };
};
