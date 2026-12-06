'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  // #1508: the language of the words is a setting of the game, apart from the app language
  function testPetalsWordLang() {
    head('Word Petals: word language (#1508)');
    const E = loadEngine('petals', 'PetalsEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/petals/index.html'), 'utf8');
    const langs = typeof E.langs === 'function' ? E.langs() : [];
    // the picker lists every language the game has words for, each in its own script
    ok(langs.length === LOCALE_CODES.length && LOCALE_CODES.every((l) => langs.includes(l) && E.list(l).length > 0), 'the picker lists every language that has a word list (' + langs.length + ')');
    ok(E.AUTONYM && langs.every((l) => typeof E.AUTONYM[l] === 'string' && E.AUTONYM[l].length > 0) && new Set(langs.map((l) => E.AUTONYM[l])).size === langs.length, 'each language has its own distinct native name');
    ok(E.AUTONYM && E.AUTONYM.fa === 'فارسی' && E.AUTONYM.en === 'English' && E.AUTONYM.hi === 'हिन्दी', 'names are shown in their own script');
    // default: the app language; an unknown or missing saved value falls back to it, then to English
    ok(typeof E.wordLang === 'function' && E.wordLang(undefined, 'fa') === 'fa' && E.wordLang(null, 'de') === 'de', 'with nothing saved, the words follow the app language');
    ok(typeof E.wordLang === 'function' && E.wordLang('xx', 'fa') === 'fa' && E.wordLang(42, 'ru') === 'ru' && E.wordLang('__proto__', 'it') === 'it' && E.wordLang('', 'es') === 'es', 'an unknown saved value falls back to the app language');
    ok(typeof E.wordLang === 'function' && E.wordLang(undefined, 'xx') === 'en' && E.wordLang('xx', 'yy') === 'en', 'with no list for the app language, English is used');
    ok(typeof E.wordLang === 'function' && E.wordLang('en', 'fa') === 'en' && E.wordLang('fa', 'en') === 'fa', 'a saved choice wins over the app language');
    // the daily bouquet: same seed everywhere, so each language's words differ and are repeatable
    const seed = 20261206;
    const day = (l) => JSON.stringify(E.newGame({ seed, lang: l, level: 'medium' }).words);
    ok(langs.length > 0 && langs.every((l) => day(l) === day(l)), 'the daily words of a language are the same on every run');
    ok(langs.length > 0 && new Set(langs.map(day)).size === langs.length, 'the daily words differ per word language');
    ok(langs.length > 0 && langs.every((l) => E.newGame({ seed, lang: l }).lang === l && E.valid(E.newGame({ seed, lang: l }))), 'a game keeps the language it was started with, and a saved one of any language is valid');
    // the page wiring: the gear row, the saved key, the restore, the strings
    ok(/prefs\.wordLang/.test(html) && /E\.wordLang\(prefs\.wordLang/.test(html), 'the page reads and saves prefs.wordLang');
    ok(!/saved\.game\.lang === appAlpha/.test(html) && !/appAlpha\(\)/.test(html), 'a saved game resumes in the language it was started with');
    const keys = ['wpWordLang', 'wpLangNote'];
    ok(keys.every((k) => LOCALE_CODES.every((l) => new RegExp("\\n      " + l + ": \\{[\\s\\S]*?\\b" + k + ": '[^']+'").test(html.slice(html.indexOf('strings: {'))))), 'the word-language strings exist in every locale');
    const rows = ['wpWordLang', 'wpLangNote'].every((k) => html.includes("C.t('" + k + "')"));
    ok(rows, 'the gear window shows the label and the note');
  }
  return { testPetalsWordLang };
};
