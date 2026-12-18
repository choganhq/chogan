'use strict';
// #1704: the daily Moto Rush and Hillrider take their weather (rain, snow, night) from the
// date. Every player gets the same one, a day before the start keeps the sunny road its saved
// score was driven on, and a daily road is still one the engine's driver can finish.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;
  function day(base, n) { const d = new Date(Date.UTC(base[0], base[1] - 1, base[2] + n)); return d.toISOString().slice(0, 10); }
  function testDailyWeather() {
    head('Daily rides get the day\'s weather from the date (#1704)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const a = core.indexOf('  function hash32('), b = core.indexOf('/* ================================================== ذخیره‌سازی محلی */');
    ok(a > 0 && b > a, 'the core has the seed helpers and the weather rule');
    if (!(a > 0 && b > a)) return;
    const sb = { Chogan: {} };
    vm.createContext(sb);
    vm.runInContext('function pad2(n) { return (n < 10 ? "0" : "") + n; }\n' + core.slice(a, b) + '\nthis.W = Chogan.dailyWeather; this.FROM = Chogan.WEATHER_FROM;', sb);
    const W = sb.W, FROM = sb.FROM;
    ok(typeof W === 'function' && /^\d{4}-\d{2}-\d{2}$/.test(FROM || ''), 'the core names the first weather day and the rule');
    if (typeof W !== 'function') return;
    const start = FROM.split('-').map(Number);
    // before the first weather day: sunny, so a saved sunny score and its replay are one road
    const before = []; for (let i = 1; i <= 120; i++) before.push(day(start, -i));
    ok(before.length === 120 && before.every((d) => W('motorush', d) === 'sun' && W('hillrider', d) === 'sun'), 'every day before ' + FROM + ' stays sunny in both games');
    ok(W('motorush', '2026-12-18') === 'sun' && W('motorush', '2020-01-01') === 'sun' && W('hillrider', 'nonsense') === 'sun', 'today, an old date and a bad key are sunny');
    // from then on: deterministic, all four kinds, mostly not the same for both games
    const after = []; for (let i = 0; i < 400; i++) after.push(day(start, i));
    const count = { sun: 0, rain: 0, snow: 0, night: 0 };
    let again = true, differ = 0;
    for (const d of after) {
      const w = W('motorush', d);
      if (!(w in count)) { count.bad = (count.bad || 0) + 1; continue; }
      count[w]++;
      if (W('motorush', d) !== w) again = false;
      if (W('hillrider', d) !== w) differ++;
    }
    ok(!count.bad && again, 'the same date always gives the same one of sun, rain, snow, night');
    ok(count.sun > 100 && count.rain > 40 && count.snow > 20 && count.night > 40 && count.sun < 240, 'over 400 days all four kinds come, sun most often (' + JSON.stringify(count) + ')');
    ok(differ > 100 && differ < 360, 'the two games do not always share one weather (' + differ + ' of 400 days differ)');
    ok(W('motorush', new Date(2027, 0, 5)) === W('motorush', '2027-01-05'), 'a Date and its key give the same weather');

    // Hillrider: the old sunny road is unchanged, and every weather's road can be finished
    const H = loadEngine('hillrider', 'HillriderEngineFactory');
    const seeds = [3, 1234567, 987654321, 42424242];
    ok(seeds.every((s) => H.courseSeed(s, 1000) === H.courseSeed(s, 1000, 0, 'sun', 'buggy')), 'a sunny Hillrider daily keeps the very road it had before the weather');
    let finished = 0, tried = 0;
    const kinds = ['rain', 'snow', 'night'];
    for (let i = 0; i < 2; i++) {
      for (const k of kinds) {
        const seed = (i * 2654435761 + 17) >>> 0, cs = H.courseSeed(seed, 1000, H.RACE_TRIES, k, 'buggy');
        const S = H.newGame(cs, 1000, k, 'buggy');
        let guard = 0;
        // the engine's steady driver, as the daily road is picked with
        while (!S.over && !S.won && S.t < 300 && guard++ < 100000) H.step(S, H.botControl(S));
        tried++; if (S.won) finished++;
      }
    }
    ok(tried === 6 && finished === 6, 'the steady driver finishes the daily road on rain, snow and night (' + finished + ' of ' + tried + ')');

    // Moto Rush: the scene is the day's, the rest of the daily stays fixed
    const M = loadEngine('motorush', 'MotoRushEngineFactory');
    const names = { sun: 'sunny', rain: 'rainy', snow: 'snowy', night: 'night' };
    ok(Object.keys(names).every((k) => M.fromSeed(5, true, 'hard', names[k], 'arrow').scene === names[k] && M.fromSeed(5, true, 'hard', names[k], 'arrow').diff === 'medium'), 'a Moto Rush daily takes the day\'s scene on medium');
    const snap = (sc) => JSON.stringify(M.snapshot(M.fromSeed(7, true, 'medium', sc, 'courier')));
    ok(snap('rainy') !== snap('sunny') && snap('rainy') === snap('rainy'), 'rain makes a different (wider-gapped) road than sun, and is repeatable');

    // the pages
    const mh = fs.readFileSync(path.join(ROOT, 'www/games/motorush/index.html'), 'utf8');
    const hh = fs.readFileSync(path.join(ROOT, 'www/games/hillrider/index.html'), 'utf8');
    ok(/C\.dailyWeather\('motorush', dailyDate\)/.test(mh) && /C\.dailyWeather\('hillrider', dailyDate\)/.test(hh), 'both pages ask the core for the day\'s weather');
    ok(/R\.scene !== dailyScene\(\)/.test(mh) && /R\.scene !== dailyScene\(\)/.test(hh), 'a daily saved under another weather (an old sunny one) is not resumed');
    ok(/top\.appendChild\(el\('span', \{ class: 'ch-badge', text: sceneName\(S\.scene\)/.test(mh) && /else if \(S && dailyDate\) top\.appendChild/.test(hh), 'the day\'s weather is shown as a label, sunny days too');
    for (const [name, html] of [['Moto Rush', mh], ['Hillrider', hh]]) {
      const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n {6}' + l + ': \\{([\\s\\S]*?)\\n {6}\\}')); return m ? m[1] : ''; });
      ok(blocks.length === LOCALE_CODES.length && blocks.every((bl) => /\bdailyWx: '(?:[^'\\]|\\.)*\{w\}(?:[^'\\]|\\.)*'/.test(bl)), name + ': the weather note names the weather in all ' + LOCALE_CODES.length + ' languages');
      ok(!/dailySunny|dailySun\b/.test(html), name + ': no "always sunny" note is left');
    }
  }
  return { testDailyWeather };
};
