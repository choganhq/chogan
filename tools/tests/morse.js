'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;
  const vm = require('vm');
  const E = loadEngine('morse', 'MorseEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/morse/index.html'), 'utf8');
  const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ALPHAS = ['latin', 'cyr', 'greek'];

  // The international table, typed here a second time from the standard: a wrong code would be taught to players.
  const ITU = {};
  ('A .- B -... C -.-. D -.. E . F ..-. G --. H .... I .. J .--- K -.- L .-.. M -- N -. O --- P .--. Q --.- R .-. ' +
   'S ... T - U ..- V ...- W .-- X -..- Y -.-- Z --..').split(' ').forEach((v, i, a) => { if (i % 2 === 0) ITU[v] = a[i + 1]; });
  // The Russian and Greek national codes mostly reuse the code of a Latin letter; the few others are written out.
  const RU = { А: 'A', Б: 'B', В: 'W', Г: 'G', Д: 'D', Е: 'E', Ж: 'V', З: 'Z', И: 'I', Й: 'J', К: 'K', Л: 'L', М: 'M', Н: 'N', О: 'O', П: 'P', Р: 'R', С: 'S',
    Т: 'T', У: 'U', Ф: 'F', Х: 'H', Ц: 'C', Ч: '---.', Ш: '----', Щ: 'Q', Ъ: '--.--', Ы: 'Y', Ь: 'X', Э: '..-..', Ю: '..--', Я: '.-.-' };
  const EL = { Α: 'A', Β: 'B', Γ: 'G', Δ: 'D', Ε: 'E', Ζ: 'Z', Η: 'H', Θ: 'C', Ι: 'I', Κ: 'K', Λ: 'L', Μ: 'M', Ν: 'N', Ξ: 'X', Ο: 'O', Π: 'P', Ρ: 'R',
    Σ: 'S', Τ: 'T', Υ: 'Y', Φ: 'F', Χ: '----', Ψ: 'Q', Ω: 'W' };
  const viaItu = (map) => Object.keys(map).reduce((o, k) => { o[k] = ITU[map[k]] || map[k]; return o; }, {});

  function testCodes() {
    head('Morse Lamp: the codes, against a second copy of the standards');
    const want = { latin: ITU, cyr: viaItu(RU), greek: viaItu(EL) };
    const size = { latin: 26, cyr: 32, greek: 24 };
    ALPHAS.forEach((a) => {
      const got = E.ALPHABETS[a].codes, keys = Object.keys(got);
      ok(keys.length === size[a] && keys.every((k) => got[k] === want[a][k]), a + ': all ' + size[a] + ' codes match');
      ok(new Set(Object.values(got)).size === keys.length, a + ': no two letters share a code');
      const taught = E.ALPHABETS[a].lessons.join('');
      ok(taught.length === size[a] && new Set(taught).size === size[a] && taught.split('').every((c) => got[c]), a + ': the lessons teach every letter exactly once');
    });
    ok(E.alphaFor('ru') === 'cyr' && E.alphaFor('el') === 'greek' && LOCALE_CODES.filter((l) => l !== 'ru' && l !== 'el').every((l) => E.alphaFor(l) === 'latin'),
      'Russian and Greek learn their own code, every other language the Latin letters');
    ok(['fa', 'ar', 'zh', 'hi'].every((l) => E.wordLang(l) === 'en') && E.wordLang('de') === 'de', 'Persian, Arabic, Chinese and Hindi read English words');
  }

  function testWords() {
    head('Morse Lamp: every lesson has words made of learned letters only');
    let lists = 0;
    const bad = [], short = [], noNew = [];
    LOCALE_CODES.forEach((lang) => {
      const a = E.alphaFor(E.wordLang(lang));
      for (let i = 0; i < E.lessonCount(a); i++) {
        lists++;
        const have = E.learned(a, i), words = E.pickWords(lang, i, rng(i + 1));
        if (words.length !== E.WORDS_PER_ROUND || new Set(words).size !== words.length) short.push(lang + ' ' + (i + 1) + ':' + words.length);
        words.forEach((w) => { if (w.length > 6 || w.length < 2 || !w.split('').every((c) => have.indexOf(c) >= 0)) bad.push(lang + ' ' + w); });
        if (!E.wordPool(lang, i).withNew.length) noNew.push(lang + ' ' + (i + 1));
      }
    });
    ok(lists === 12 * 7 + 6 + 4, 'every lesson of every language was checked (' + lists + ')');
    ok(!short.length, 'each word round has five different words' + (short.length ? ' (short: ' + short.join(', ') + ')' : ''));
    ok(!bad.length, 'words are 2 to 6 learned letters' + (bad.length ? ' (bad: ' + bad.slice(0, 6).join(', ') + ')' : ''));
    ok(!noNew.length, 'each lesson has a word using one of its new letters' + (noNew.length ? ' (none: ' + noNew.join(', ') + ')' : ''));
    const stray = [];
    Object.keys(E.WORDS).forEach((l) => E.WORDS[l].split(' ').forEach((w) => { if (!w.split('').every((c) => E.code(E.alphaFor(l), c))) stray.push(l + ' ' + w); }));
    ok(!stray.length, 'no word holds a letter without a code (accents, look-alike letters)' + (stray.length ? ': ' + stray.join(', ') : ''));
  }

  function testTiming() {
    head('Morse Lamp: dot, dash and gap lengths');
    ok(eq(E.plan('latin', 'A', 1), [[0, 1], [2, 3]]), 'A is one unit on, one off, three on');
    ok(eq(E.plan('latin', 'ET', 1), [[0, 1], [4, 3]]), 'letters are three units apart');
    ok(eq(E.plan('cyr', 'Ш', 0.5), [[0, 1.5], [2, 1.5], [4, 1.5], [6, 1.5]]), 'times scale with the unit');
    const m = html.match(/var UNITS = \{ slow: ([\d.]+), normal: ([\d.]+), fast: ([\d.]+) \}/);
    ok(!!m && m.slice(1).every((u) => 1 / (2 * +u) < 3), 'even a run of dots at the fastest speed flashes under three times a second');
  }

  function testLesson() {
    head('Morse Lamp: a whole lesson played through by the rules, in every language');
    let done = 0, sizes = true, twice = true, repeats = false;
    LOCALE_CODES.forEach((lang) => {
      const a = E.alphaFor(E.wordLang(lang));
      for (let i = 0; i < E.lessonCount(a); i++) {
        const r = rng(100 + i), S = E.newLesson(lang, i, r);
        let guard = 0, res = 'item', seen = [[], []];
        while (res !== 'done' && guard++ < 100) {
          if (!E.valid(JSON.parse(JSON.stringify(S)))) break;
          const it = E.item(S);
          if (S.step < 2) seen[S.step].push(it.q);
          if (S.step === 0 && (it.opts.length !== 4 || it.opts.indexOf(it.q) < 0 || new Set(it.opts).size !== 4)) sizes = false;
          if (S.step === 0 && E.choose(S, it.q) !== 'right') break;
          if (S.step === 1 && E.send(S, E.code(S.alpha, it.q)) !== 'right') break;
          if (S.step === 2) for (const c of it.q) E.spell(S, c);
          res = E.next(S, r);
        }
        if (res === 'done' && S.miss === 0) done++;
        for (const list of seen) {
          if (list.length < E.ROUND_MIN || !E.newLetters(a, i).every((c) => list.filter((x) => x === c).length >= 2)) twice = false;
          if (list.some((c, k) => k && list[k - 1] === c)) repeats = true;
        }
      }
    });
    ok(done === 12 * 7 + 6 + 4, 'every lesson can be finished without a mistake (' + done + ')');
    ok(sizes, 'four different choices, the right one among them');
    ok(twice, 'each new letter is asked at least twice in both letter steps, eight questions or more');
    ok(!repeats, 'the same letter is never asked twice in a row');
  }

  function testMistakes() {
    head('Morse Lamp: mistakes are counted and come back, stars and progress');
    const S = E.newLesson('en', 1, rng(3)), n = S.items.length, q = E.item(S).q;
    const wrong = E.item(S).opts.find((c) => c !== q);
    ok(E.choose(S, wrong) === 'wrong' && S.miss === 1 && S.items.length === n + 1 && S.items[n].q === q, 'a wrong pick is counted and asked again later');
    ok(E.choose(S, wrong) === null && S.miss === 1, 'the same wrong button cannot be counted twice');
    const other = E.item(S).opts.find((c) => c !== q && c !== wrong);
    E.choose(S, other);
    ok(S.miss === 2 && S.items.length === n + 1, 'a second miss counts but does not queue the letter again');
    ok(E.choose(S, q) === 'right' && E.send(S, '.') === null && E.spell(S, q) === null, 'answers of another step are ignored');
    S.step = 1; S.items = [{ q: 'M' }]; S.at = 0; S.tried = [];
    ok(E.send(S, '') === null && E.send(S, '-') === 'wrong' && E.send(S, '--') === 'right' && S.items.length === 2, 'sending: a wrong code is counted, the right one passes, the letter returns once');
    S.step = 2; S.items = [{ q: 'TEA', opts: ['T', 'E', 'A', 'N'] }]; S.at = 0; S.pos = 0; const before = S.miss;
    ok(E.spell(S, 'E') === 'wrong' && S.pos === 0 && S.wordMiss === 1 && S.miss === before + 1, 'a wrong letter in a word keeps the place');
    ok(E.spell(S, 'T') === 'letter' && E.spell(S, 'E') === 'letter' && E.spell(S, 'A') === 'right' && E.next(S, rng(1)) === 'done', 'the word is spelled letter by letter and the lesson ends');
    ok(E.stars(0) === 3 && E.stars(1) === 2 && E.stars(3) === 2 && E.stars(4) === 1, 'stars: three clean, two up to three mistakes, then one');
    const c = E.cleanCourse({ latin: [3, 9, 'x', 2], cyr: 'bad' });
    ok(eq(c.latin, [3, 0, 0, 2, 0, 0, 0]) && eq(c.cyr, [0, 0, 0, 0, 0, 0]) && eq(c.greek, [0, 0, 0, 0]) && eq(E.cleanCourse(null).latin, [0, 0, 0, 0, 0, 0, 0]), 'stored progress is read item by item, junk counts as not done');
    ok(E.unlocked([0, 0, 0], 0) && !E.unlocked([0, 0, 0], 1) && E.unlocked([1, 0, 0], 1) && !E.unlocked([1, 0, 0], 2) && E.unlocked([0, 2, 0], 1), 'a lesson opens when the one before has stars');
  }

  function testSave() {
    head('Morse Lamp: a saved lesson is trusted only when it is a real one');
    const S = E.newLesson('en', 2, rng(9));
    const tweak = (f) => { const c = JSON.parse(JSON.stringify(S)); f(c); return E.valid(c); };
    ok(tweak(() => {}), 'a lesson that went through JSON is valid');
    ok(!E.valid(null) && !E.valid({}) && !E.valid('x') && !E.valid([]), 'null, strings and empty objects are refused');
    ok(!tweak((c) => { c.alpha = 'cyr'; }) && !tweak((c) => { c.lang = 'xx'; }) && !tweak((c) => { c.lesson = 7; }) && !tweak((c) => { c.step = 3; }), 'a wrong alphabet, language, lesson or step is refused');
    ok(!tweak((c) => { c.at = c.items.length; }) && !tweak((c) => { c.items = []; }) && !tweak((c) => { c.items = 'x'; }), 'a place outside the list is refused');
    ok(!tweak((c) => { c.items[0].q = 'Z'; }) && !tweak((c) => { c.items[0] = null; }) && !tweak((c) => { c.items[0].opts = ['E']; c.items[0].q = 'T'; }), 'a letter not learned yet, or choices without the answer, are refused');
    ok(!tweak((c) => { c.miss = -1; }) && !tweak((c) => { c.pos = 1; }) && !tweak((c) => { c.tried = 'x'; }), 'bad counters are refused');
  }

  function testSignal() {
    head('Morse Lamp: the core tone is silent when effects are off, and keeps the given times');
    const m = core.match(/\/\* ==== SIGNAL TONE START ==== \*\/([\s\S]*?)\/\* ==== SIGNAL TONE END ==== \*\//);
    ok(!!m, 'the core has the signal tone block');
    if (!m) return;
    const log = [];
    const param = (tag) => ({ setValueAtTime: (v, t) => log.push([tag, v, t]), linearRampToValueAtTime: (v, t) => log.push([tag, v, t]), cancelScheduledValues() {}, setTargetAtTime: () => log.push([tag, 'off']) });
    const AC = { state: 'running', createOscillator: () => ({ frequency: param('f'), connect() {}, start: (t) => log.push(['start', t]), stop: (t) => log.push(['stop', t]) }), createGain: () => ({ gain: param('g'), connect() {} }) };
    const box = { audioApi: {}, state: { settings: { sfx: false } }, AC: AC, ensureAudio() {}, now: () => 10, sfxBus: {} };
    vm.createContext(box);
    vm.runInContext(m[1], box);
    ok(box.audioApi.signal(620, [[0, 0.1]]) === null && log.length === 0, 'with sound effects off nothing is created');
    box.state.settings.sfx = true;
    const h = box.audioApi.signal(620, [[0, 0.1], [0.2, 0.3]]);
    const stop = log.filter((x) => x[0] === 'stop');
    ok(h && stop.length === 1 && Math.abs(stop[0][1] - (10.02 + 0.5 + 0.05)) < 1e-9, 'the tone stops just after the last pulse');
    ok(log.filter((x) => x[0] === 'g' && x[1] === 0.3).length === 4, 'two pulses, each raised and lowered');
    h.stop(); const after = log.length; h.stop();
    ok(log.length === after && log.filter((x) => x[0] === 'stop').length === 2, 'stop works once and a second call does nothing');
    log.length = 0;
    box.audioApi.signal(620);
    ok(log.filter((x) => x[0] === 'stop')[0][1] < 14, 'a held key tone ends by itself within a few seconds');
  }

  function testPage() {
    head('Morse Lamp: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'morse');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/morse/index.html' && games.filter((g) => g.id === 'morse').length === 1, 'listed once, as a one-player puzzle');
    if (!gm) return;
    ok(LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'named in every language, and the page names it as games.json does');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [R, G, B] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'morse');
    const same = Math.min(...others.filter((g) => g.cat === gm.cat).map((g) => dE(g.color, gm.color)));
    const rest = Math.min(...others.filter((g) => g.cat !== gm.cat).map((g) => dE(g.color, gm.color)));
    ok(games.length > 100 && same >= 15 && rest >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (' + same.toFixed(1) + ') and ≥ 8 from the rest (' + rest.toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0, 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/morse/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('prefs'/.test(html) && /ctx\.store\.set\('course'/.test(html), 'a tutorial, autosave, load, settings and progress kept');
    ok(/sound: p\.sound === true/.test(html), 'sound stays off until the player turns it on');
    ok(!/color-mix|:has\(|@layer|aspect-ratio: \d/.test(html.replace(/@container game \(min-aspect-ratio[^)]*\)/g, '')), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    const keys = [...new Set((html.match(/\n {8}(mr|tut)[A-Za-z0-9]+: /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(keys.length >= 35 && !lacking.length, keys.length + ' strings, each once per language' + (lacking.length ? ' (missing: ' + lacking.join(', ') + ')' : ''));
    const used = [...new Set([...html.matchAll(/'(mr[A-Z][A-Za-z]*|tut[A-Z][A-Za-z]*\d)'/g)].map((x) => x[1]))];
    ok(used.length >= 25 && used.every((k) => keys.indexOf(k) >= 0), 'every string key the page asks for exists');
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '((?:[^'\\\\\\n]|\\\\.)*)'", 'g'))].map((x) => x[1]);
    ok([['mrLesson', ['{n}']], ['mrWas', ['{l}', '{c}']]].every(([k, ph]) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => ph.every((p) => s.indexOf(p) >= 0))), 'placeholders are kept in every language');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['mrs-first', 'mrs-clean', 'mrs-words', 'mrs-all'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0) && /mrs: 'morse'/.test(core), 'the four awards are in the core and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((p) => LOCALE_CODES.every((l) => new RegExp('[ {]' + p + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split(" en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
  }

  return { testCodes, testWords, testTiming, testLesson, testMistakes, testSave, testSignal, testPage };
};
