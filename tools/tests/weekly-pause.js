'use strict';
// #2098: the Profile's «درنگ» card shows one short line a week, in every language. Lines are
// only ever appended, so a week that has passed keeps its line until the list runs out.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;

  function testWeeklyPause() {
    head('Profile: the weekly «درنگ» line (#2098)');
    const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } };
    const src = read('www/lib/pause.js');
    const sb = { module: { exports: {} } };
    if (src) vm.runInNewContext(src, sb);
    const P = sb.module.exports;
    ok(!!P.LINES && P.LINES.length >= 38, 'www/lib/pause.js holds at least 38 lines');
    const lines = P.LINES || [];
    const label = P.LABEL || {};

    const codes = LOCALE_CODES.slice().sort().join();
    const whole = (m) => Object.keys(m).sort().join() === codes && Object.values(m).every((s) => typeof s === 'string' && s.trim() === s && s.length > 0);
    const broken = lines.map((l, i) => whole(l) ? 0 : i + 1).filter(Boolean);
    ok(lines.length > 0 && !broken.length, 'every line is written in every language (broken: ' + broken.join() + ')');
    ok(whole(label) && label.fa === 'درنگ', 'so is the card label, «درنگ» in Persian');
    const twice = LOCALE_CODES.filter((c) => new Set(lines.map((l) => l[c])).size !== lines.length);
    ok(lines.length > 0 && !twice.length, 'no language says the same line twice (' + twice.join() + ')');
    // the hash of the issue's 38 approved Persian lines, in the issue's order, one per row: editing
    // or reordering a published line changes what a past week showed. Appended lines are outside
    // the slice.
    const first = require('crypto').createHash('sha256').update(lines.slice(0, 38).map((l) => l.fa).join('\n')).digest('hex');
    ok(first === '58b1d552aa5c54e82cc2817a8a26001b82a0696f2f1185a00e9d769d2fb0a7fa', 'the approved Persian lines are there, in the issue\'s order');

    if (P.index) {
      const at = (y, m, d, n, h) => P.index(new Date(y, m - 1, d, h || 12), n);
      ok(at(2027, 1, 1) === 0 && at(2026, 12, 1) === 0, 'days before the first week show the first line');
      ok(at(2027, 1, 2, 30, 0) === 0 && at(2027, 1, 8, 30, 23) === 0 && at(2027, 1, 9, 30, 0) === 1 && at(2027, 1, 15, 30, 23) === 1,
        'one line from Saturday to Friday, the next from the following Saturday');
      // the same boundary as the league, over four years and their clock changes
      const core = read('www/lib/chogan.js');
      const seasonStart = vm.runInNewContext('(' + ((core.match(/function seasonStart\(d\) \{[\s\S]*?\n  \}/) || ['function () {}'])[0]) + ')', { Date });
      let off = 0, n = 0, prev = 0, prevSeason = '';
      for (let d = new Date(2027, 0, 2, 12); d.getFullYear() < 2031; d.setDate(d.getDate() + 1), n++) {
        const i = P.index(d, 100000), s = String(seasonStart(new Date(d)));
        if (n && (i - prev !== (s === prevSeason ? 0 : 1))) off++;
        prev = i; prevSeason = s;
      }
      ok(n > 1400 && !off, 'the line changes exactly when the league week does (' + off + ' of ' + n + ' days off)');
      let moved = 0;
      for (let w = 0; w < 30; w++) if (at(2027, 1, 2 + w * 7, 30) !== w || at(2027, 1, 2 + w * 7, 45) !== w) moved++;
      ok(!moved, 'appending lines leaves every week of the list as it was (' + moved + ' moved)');
      ok(at(2027, 1, 2 + 30 * 7, 30) === 0 && at(2027, 1, 2 + 30 * 7, 45) === 30, 'it wraps only when the list has run out');
      ok(P.line(new Date(2027, 0, 9), 'fa') === lines[1].fa && P.line(new Date(2027, 0, 9), 'xx') === lines[1].en && P.label('de') === label.de,
        'the line and label come in the asked language, English for an unknown one');
    } else ok(false, 'pause.js picks the line from the date');
    ok(!/https?:|fetch\(/.test(src) && src.length > 0, 'the card has no link and fetches nothing');

    const html = read('www/index.html');
    const view = (html.match(/function viewProfile\(\) \{[\s\S]*?\/\/ شناسنامه/) || [''])[0];
    ok(/<script src="lib\/pause\.js"><\/script>/.test(html) && /ch-head ch-head--pause/.test(view) && /ChoganPause\.line\(new Date\(\), lang\)/.test(view),
      'the Profile header shows the card');
    ok(/'\.\/lib\/pause\.js'/.test(read('www/sw.js')), 'the service worker precaches it, so it works offline');
    ok(/assets\/public\/lib\/pause\.js/.test(read('.github/workflows/test.yml')), 'the APK check expects it');
    const css = read('www/lib/chogan.css');
    ok(/\.ch-pause \{[^}]*flex: 1 0 100%;[^}]*border-radius: 18px 4px;/.test(css), 'on a phone the framed card takes a row of its own');
    // a row gap on the wrapping header made the old-WebView gap pass (#1313), which tells lines
    // apart by offsetTop, push the coins down 12px: they sit lower than the title on one line
    ok(/\.ch-head--pause \{ flex-wrap: wrap; row-gap: 0; \}/.test(css) && /\.ch-pause \{[^}]*margin-top: var\(--s-3\);/.test(css) &&
      /\.ch-head--pause \.ch-pause \{[^}]*margin-top: 0;/.test(css), 'the space above the card is its own margin, not a row gap');
    ok(/@media \(min-width: 700px\) \{\s*\.ch-head--pause \{ display: grid; grid-template-columns: minmax\(150px, 1fr\) minmax\(0, 440px\) minmax\(150px, 1fr\); \}/.test(css),
      'from 700px it sits in the middle of the header, between two equal sides');
  }
  return { testWeeklyPause };
};
