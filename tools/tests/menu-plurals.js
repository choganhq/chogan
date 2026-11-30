'use strict';
// #1371: the menu counts had one plural per language, so Arabic read «لُعبت 3 مرة» and
// «3 فوز». Runs the menu's own countT against its string tables.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testMenuPlurals() {
    head('Menu: counts take the language\'s plural form (#1371)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const a = html.indexOf('  C.strings({'), b = html.indexOf('\n  });\n', a);
    ok(a > 0 && b > a, 'the menu\'s string tables were found');
    const sb = { C: {} };
    vm.createContext(sb);
    try { vm.runInContext('var TABLES; C.strings = function (t) { TABLES = t; };\n' + html.slice(a, b + 6) + '\nthis.TABLES = TABLES;', sb); } catch (e) { ok(false, 'the string tables run: ' + e.message); return; }
    const tables = sb.TABLES || {};
    ok(Object.keys(tables).length >= 11, 'a table per language (' + Object.keys(tables).length + ')');
    const fnA = html.indexOf('  var plural = null'), fnB = html.indexOf('\n', html.indexOf('  function countT('));
    ok(fnA > 0 && fnB > fnA, 'the plural picker sits beside countT');
    // without the picker, the bare countT still runs, so the readings below show what is wrong
    const fnSrc = fnA > 0 && fnB > fnA ? html.slice(fnA, fnB) : html.slice(html.indexOf('  function countT('), fnB);
    const ctx = {
      Intl,
      C: {
        state: { settings: { lang: 'en' } },
        num: (n) => String(n),
        t: (k, v) => { const l = ctx.C.state.settings.lang; let s = (tables[l] || {})[k]; if (s === undefined) s = tables.en[k]; if (s === undefined) s = k; for (const x in v || {}) s = s.split('{' + x + '}').join(v[x]); return s; },
      },
    };
    vm.createContext(ctx);
    try { vm.runInContext(fnSrc + '\nthis.countT = countT;', ctx); } catch (e) { /* fails below */ }
    if (typeof ctx.countT !== 'function') { ok(false, 'countT runs on its own'); return; }
    const read = (lang, many, one, n) => { ctx.C.state.settings.lang = lang; return ctx.countT(many, one, n); };
    const want = [
      ['ar', 'playedTimes', 'playedOnce', 1, 'لُعبت مرة واحدة'],
      ['ar', 'playedTimes', 'playedOnce', 2, 'لُعبت مرتين'],
      ['ar', 'playedTimes', 'playedOnce', 3, 'لُعبت 3 مرات'],
      ['ar', 'playedTimes', 'playedOnce', 10, 'لُعبت 10 مرات'],
      ['ar', 'playedTimes', 'playedOnce', 11, 'لُعبت 11 مرة'],
      ['ar', 'playedTimes', 'playedOnce', 100, 'لُعبت 100 مرة'],
      ['ar', 'winsN', 'winsOne', 1, 'انتصار واحد'],
      ['ar', 'winsN', 'winsOne', 2, 'انتصاران'],
      ['ar', 'winsN', 'winsOne', 3, '3 انتصارات'],
      ['ar', 'winsN', 'winsOne', 11, '11 انتصارًا'],
      ['ar', 'winsN', 'winsOne', 100, '100 انتصار'],
      ['en', 'winsN', 'winsOne', 2, '2 wins'],
      ['en', 'playedTimes', 'playedOnce', 1, 'played once'],
      // Arabic «2 محلولة» had no noun and no agreement: the label form reads right at any count
      ['ar', 'solvedN', 'solvedOne', 2, 'المحلولة: 2'],
      ['ar', 'clearedN', 'clearedOne', 3, 'المُنجزة: 3'],
      ['ru', 'winsN', 'winsOne', 1, 'Побед: 1'],
      ['ru', 'winsN', 'winsOne', 2, 'Побед: 2'],
      ['ru', 'winsN', 'winsOne', 3, 'Побед: 3'],
      ['ru', 'winsN', 'winsOne', 11, 'Побед: 11'],
      ['ru', 'playedTimes', 'playedOnce', 1, 'сыграно один раз'],
      ['ru', 'playedTimes', 'playedOnce', 2, 'сыграно раз: 2'],
      ['ru', 'playedTimes', 'playedOnce', 11, 'сыграно раз: 11'],
      ['ru', 'playedTimes', 'playedOnce', 21, 'сыграно раз: 21'],
      ['pl', 'playedTimes', 'playedOnce', 5, 'rozegrano 5 razy'],
      ['ru', 'playedTimes', 'playedOnce', 3, 'сыграно раз: 3'],
      ['ar', 'solvedN', 'solvedOne', 3, 'المحلولة: 3'],
      ['ar', 'solvedN', 'solvedOne', 11, 'المحلولة: 11'],
      ['ar', 'clearedN', 'clearedOne', 2, 'المُنجزة: 2'],
      ['ar', 'clearedN', 'clearedOne', 11, 'المُنجزة: 11'],
    ];
    for (const k of ['solvedN', 'clearedN']) {
      for (const n of [2, 3, 11]) want.push(['ru', k, k.replace('N', 'One'), n, tables.ru[k].split('{n}').join(String(n))]);
    }
    for (const [l, many, one, n, text] of want) {
      const got = read(l, many, one, n);
      ok(got === text, l + ' ' + many + ' at ' + n + ' reads «' + text + '» (' + got + ')');
    }
    // a WebView without Intl.PluralRules keeps the single plural instead of breaking the menu
    const old = { Intl: {}, C: Object.assign({}, ctx.C, { state: { settings: { lang: 'ar' } } }) };
    old.C.t = (k, v) => { const save = ctx.C.state.settings.lang; ctx.C.state.settings.lang = 'ar'; try { return ctx.C.t(k, v); } finally { ctx.C.state.settings.lang = save; } };
    vm.createContext(old);
    let plain = null;
    try { vm.runInContext(fnSrc + '\nthis.countT = countT;', old); plain = old.countT('winsN', 'winsOne', 3); } catch (e) { plain = 'threw: ' + e.message; }
    ok(plain === '3 انتصار', 'without Intl.PluralRules Arabic falls back to the single plural (' + plain + ')');
    // an extra form is only ever a sibling of a count key, under an Intl category name
    const extra = [];
    for (const l of Object.keys(tables)) for (const k of Object.keys(tables[l])) { const m = /^(\w+)_(\w+)$/.exec(k); if (m) extra.push([l, m[1], m[2]]); }
    ok(extra.length > 0 && extra.every(([l, base, cat]) => ['winsN', 'solvedN', 'clearedN', 'playedTimes'].includes(base) && ['zero', 'two', 'few', 'many'].includes(cat) && tables[l][base] !== undefined),
      'every extra plural form names a count key and an Intl category (' + extra.map((e) => e.join('.')).join(', ') + ')');
  }
  return { testMenuPlurals };
};
