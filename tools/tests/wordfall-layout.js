'use strict';
// #1515: a French speaker playing English words got QWERTY, because the drawn keyboard
// followed the word language only. The gear now offers Automatic / QWERTY / AZERTY / QWERTZ
// for the Latin alphabets; only the key rows change, never the letters a language has.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  function testWordfallLayout() {
    head('Word Shower: keyboard layout setting (#1515)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/wordfall/index.html'), 'utf8');
    // stubs so old code fails each check instead of ending the group early
    const E = Object.assign({ rowsFor: () => [], layoutPref: () => '', LATIN: [] }, loadEngine('wordfall', 'WordfallEngineFactory'));
    ok(E.rowsFor('en', 'azerty').length === 3 && E.layoutPref('azerty') === 'azerty', 'the engine offers the rows of a layout');
    const LATIN = ['en', 'pl', 'fr', 'de', 'es', 'pt', 'it', 'ca'], OTHER = ['fa', 'ar', 'ru', 'el'];
    const LAYOUTS = ['qwerty', 'azerty', 'qwertz'];
    ok(Array.isArray(E.LATIN) && E.LATIN.slice().sort().join() === LATIN.slice().sort().join(), 'the Latin alphabets are en pl fr de es pt it');
    let ran = 0;
    const bad = [];
    for (const a of LATIN.concat(OTHER)) {
      const own = E.KB[a].join('');
      for (const l of ['auto'].concat(LAYOUTS)) {
        const rows = E.rowsFor(a, l), flat = rows.join('');
        ran++;
        if (rows.length !== 3) bad.push(a + '/' + l + ' rows');
        if (new Set(flat).size !== flat.length) bad.push(a + '/' + l + ' duplicate letter');
        if ([...own].some((c) => flat.indexOf(c) < 0)) bad.push(a + '/' + l + ' lost a letter of the alphabet');
        if ([...flat].some((c) => own.indexOf(c) < 0)) bad.push(a + '/' + l + ' invented a letter');
        // every letter any word of the language can hold has a key
        const missing = E.list(a).filter((w) => [...E.foldWord(a, w)].some((c) => flat.indexOf(c) < 0));
        if (missing.length) bad.push(a + '/' + l + ' words without a key: ' + missing.slice(0, 3));
      }
    }
    ok(ran === 48 && !bad.length, 'every alphabet keeps all its letters, once each, under every layout (' + ran + ' combinations)' + (bad.length ? ': ' + bad.slice(0, 5).join('; ') : ''));

    const r = (a, l) => E.rowsFor(a, l).join('|');
    ok(r('en', 'azerty') === 'azertyuiop|qsdfghjklm|wxcvbn', 'English words with AZERTY draw the French rows');
    ok(r('en', 'qwertz') === 'qwertzuiop|asdfghjkl|yxcvbnm', 'English words with QWERTZ draw the German rows');
    ok(r('fr', 'qwerty') === 'qwertyuiop|asdfghjkl|zxcvbnm', 'French words with QWERTY draw the English rows');
    ok(r('es', 'azerty') === 'azertyuiop|qsdfghjklmñ|wxcvbn', 'Spanish keeps ñ on its row under AZERTY');
    ok(r('pt', 'qwertz') === 'qwertzuiop|asdfghjklç|yxcvbnm', 'Portuguese keeps ç on its row under QWERTZ');
    ok(r('de', 'azerty') === 'azertyuiopü|qsdfghjklmöä|wxcvbnß', 'German keeps ü ö ä ß on their rows under AZERTY');

    // Automatic is today's behaviour; an unknown value means Automatic
    ok(LATIN.every((a) => r(a, 'auto') === E.KB[a].join('|')), 'Automatic is the language\'s own keyboard');
    ok(['', null, undefined, 'dvorak', 5, {}, 'constructor', '__proto__', 'toString'].every((v) => E.layoutPref(v) === 'auto' && r('en', v) === r('en', 'auto')), 'an unknown saved value means Automatic');
    ok(LAYOUTS.every((l) => E.layoutPref(l) === l), 'the three layouts are kept as saved');
    ok(r('fr', 'auto') === 'azertyuiop|qsdfghjklm|wxcvbn' && r('de', 'auto').startsWith('qwertzuiopü'), 'French stays AZERTY and German QWERTZ on Automatic');

    // non-Latin alphabets ignore the setting
    ok(OTHER.every((a) => LAYOUTS.every((l) => r(a, l) === r(a, 'auto'))), 'Persian, Arabic, Russian and Greek ignore the layout');
    ok(/E\.LATIN\.indexOf\(a\) < 0 \? \[\]/.test(html), 'the gear row is left out for a non-Latin alphabet');

    // wiring: drawn rows follow the pref and a change redraws only the keys
    ok(/var rows = E\.rowsFor\(S\.lang, prefs\.layout\)/.test(html), 'the drawn keys come from the layout');
    ok(/kbAlpha = want;/.test(html) && /S\.lang \+ '\/' \+ E\.layoutPref\(prefs\.layout\)/.test(html), 'the key cache is named by language and layout, so a change rebuilds the keys');
    ok(/prefs\.layout = v; ctx\.store\.set\('prefs', prefs\); buildKeys\(\);/.test(html), 'a change is saved and redraws the keys without starting a new run');
    ok(!/apply\(function \(\) \{ prefs\.layout/.test(html), 'a change of layout does not restart the run');
    // the physical-key path still reads the language's own letters
    ok(/C\.keyIs\(e, letters\[j\]\)/.test(html) && /var letters = E\.KB\[a\]\.join\(''\)/.test(html), 'a physical key still types by the language\'s letters on every layout');

    // strings in every language, literal keys, none borrowed from the core
    const have = [...html.matchAll(/wfLayout: '([^']+)', wfLayoutAuto: '([^']+)'/g)];
    ok(have.length === LOCALE_CODES.length, 'both labels exist in every one of the ' + LOCALE_CODES.length + ' languages (' + have.length + ')');
    ok(have.every((m) => m[1].length > 0 && m[2].length > 0), 'no label is empty');
    ok(new Set(have.map((m) => m[1])).size >= 12, 'the heading is translated, not copied');
    ok(/C\.t\('wfLayout'\)/.test(html) && /C\.t\('wfLayoutAuto'\)/.test(html), 'the keys are used as literals');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    ok(!/\bwfLayout\b/.test(core), 'no core key is reused');
  }
  return { testWordfallLayout };
};
