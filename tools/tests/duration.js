'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1835: the play time showed whole hours only, so 1 h 59 min read as "1 hour".
  function testDurationMinutes() {
    head('Core: play time shows hours and minutes (#1835)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const block = (/  Chogan\.duration = function \(ms\) \{[^]*?\n  \};\n/.exec(src) || [''])[0];
    ok(block.length > 0, 'the core has Chogan.duration');
    const sb = { Chogan: { num: (x) => String(x), t: (k) => k } };
    vm.createContext(sb);
    try { vm.runInContext(block, sb); } catch (e) { /* checks below fail */ }
    if (typeof sb.Chogan.duration !== 'function') { ok(false, 'duration runs on its own'); return; }
    const d = (min) => sb.Chogan.duration(min * 60000);
    ok(d(0) === '0 minutes', '0 minutes stays short: ' + d(0));
    ok(d(59) === '59 minutes', 'under an hour is minutes only: ' + d(59));
    ok(d(60) === '1 hours', 'a round hour has no minutes tail: ' + d(60));
    ok(d(119) === '1 hours 59 minutes', '1 h 59 min keeps its minutes: ' + d(119));
    ok(d(135) === '2 hours 15 minutes', '2 h 15 min: ' + d(135));
  }
  return { testDurationMinutes };
};
