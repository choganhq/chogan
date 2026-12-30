'use strict';
// Word Orbit (#2022): wheels made from the shipped engine and word lists, won by a bot that
// only uses guess(), so a wheel nobody can finish shows up here and not on a phone.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT } = T;
  const DIR = path.join(ROOT, 'www', 'games', 'wordorbit');

  function listOf(lang) {
    const box = { self: {} };
    vm.createContext(box);
    vm.runInContext(fs.readFileSync(path.join(DIR, 'words', lang + '.js'), 'utf8'), box);
    return box.self.WORDORBIT_WORDS[lang];
  }

  function testWordOrbit() {
    head('Word Orbit');
    const E = loadEngine('wordorbit', 'WordOrbitEngineFactory');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www', 'games.json'), 'utf8')).games;
    const meta = games.find((g) => g.id === 'wordorbit');
    ok(E.langs().length === 12, 'twelve languages have a word list');
    ok(E.wordLang(undefined, 'zh') === 'en' && E.wordLang(undefined, 'hi') === 'en' && E.wordLang('ru', 'fa') === 'ru' && E.wordLang(undefined, 'fa') === 'fa',
      'a language without a list plays in English, a saved choice wins');
    ok(E.fold('fa', 'آب') === 'اب' && E.fold('el', 'ΛΌΓΟΣ') === 'λογοσ' && E.fold('fr', 'été') === 'ete' && E.fold('ru', 'ёж') === 'еж' && E.fold('es', 'niño') === 'niño',
      'accents and letter forms fold to one tile, ñ stays its own');

    E.langs().forEach((lang) => {
      ok(!!meta && meta.files.indexOf('games/wordorbit/words/' + lang + '.js') >= 0, lang + ': the word list is kept for offline play');
      const pack = E.parse(lang, listOf(lang));
      const odd = pack.words.filter((e) => Array.from(e.f).some((c) => !E.isLetter(lang, c)));
      ok(pack.words.length > 1000 && !odd.length, lang + ': ' + pack.words.length + ' words, all in the alphabet' + (odd.length ? ', not ' + odd.slice(0, 5).map((e) => e.w).join(' ') : ''));
      E.LEVELS.forEach((level) => {
        const faults = [];
        [1, 20261230, 987654321].forEach((seed) => {
          const s = E.newGame(pack, { seed: seed, level: level, seen: [] });
          const a = E.analyse(pack, s);
          if (!E.valid(JSON.parse(JSON.stringify(s)))) faults.push('invalid save');
          if (a.total < E.MIN_WORDS) faults.push('only ' + a.total + ' words');
          if (a.size > E.SIZE[level] || a.size < E.SIZE[level] - 1) faults.push('wheel of ' + a.size);
          if (!a.longs.length) faults.push('no long word');
          if (a.target < 1 || a.target > a.total) faults.push('target ' + a.target + ' of ' + a.total);
          if (a.words.some((e) => e.f.indexOf(s.centre) < 0)) faults.push('a word without the centre');
          if (E.result(a, s).won) faults.push('won before playing');
          a.words.forEach((e) => { const r = E.guess(a, s, e.f).r; if (r !== 'ok' && r !== 'long') faults.push(e.w + ' refused: ' + r); });
          const R = E.result(a, s);
          if (!R.won || !R.long || !R.all || R.stars !== 3) faults.push('the bot got ' + JSON.stringify(R));
        });
        ok(!faults.length, lang + ' ' + level + ': wheels can be won by their own words' + (faults.length ? ': ' + faults.slice(0, 4).join('; ') : ''));
      });
    });

    const pack = E.parse('en', listOf('en'));
    const one = E.newGame(pack, { seed: 7, level: 'medium', seen: [] });
    ok(JSON.stringify(one) === JSON.stringify(E.newGame(pack, { seed: 7, level: 'medium', seen: [] })), 'a seed always gives the same wheel, so the daily is shared');
    ok(E.newGame(pack, { seed: 7, level: 'medium', seen: [E.key(one.base)] }).base !== one.base, 'a wheel just played is not dealt again');

    const s = E.newGame(E.parse('en', 'stone tone ton not net ten son nose note notes onset set toe sent nest'), { seed: 3, level: 'easy', seen: [] });
    const small = E.parse('en', 'stone tone ton not net ten son nose note notes onset set toe sent nest');
    s.base = 'stone'; s.centre = 'n'; s.order = ['s', 't', 'o', 'e'];
    const a = E.analyse(small, s);
    ok(E.guess(a, s, 'on').r === 'short', 'two letters are too short');
    ok(E.guess(a, s, 'set').r === 'centre', 'a word without the centre letter is refused');
    ok(E.guess(a, s, 'nnn').r === 'unknown' && E.guess(a, s, 'notes').r === 'long', 'only listed words count, and all five letters make the long one');
    ok(E.guess(a, s, 'notes').r === 'dup' && s.found.length === 1, 'a word counts once');
    let h = E.hint(a, s);
    const word = a.by[h.f];
    for (let i = 0; i < 12; i++) h = E.hint(a, s);
    ok(h.f === word.f && h.k === word.n - 1, 'a hint never gives away the last letter');
    ok(E.guess(a, s, word.f).r !== 'unknown' && s.hint === null, 'finding the hinted word clears the hint');
    ok(!E.valid(Object.assign({}, s, { order: ['s', 's', 'o', 'e'] })) && !E.valid(Object.assign({}, s, { lang: 'zh' })) && !E.valid(null),
      'a save whose letters do not match its wheel is thrown away');
  }

  return { testWordOrbit };
};
