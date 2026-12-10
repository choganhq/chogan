'use strict';
// #1551: a touch that ends a puzzle opens the result window under the finger; the click of that
// same touch landed on the button there (New puzzle, Menu) before the player saw anything.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testResultSettle() {
    head('Result window ignores the click of the touch that opened it (#1551)');
    const js = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    ok(/if \(o\.settleMs\) \{[^}]*settleUntil = Date\.now\(\) \+ o\.settleMs[\s\S]{0,300}?stopPropagation\(\)[\s\S]{0,120}?\}, true\);/.test(js),
      'ui.modal swallows clicks in the capture phase while settleMs runs');
    const at = js.indexOf('reopenResult = function');
    const end = js.indexOf('hideResultBtn();', at);
    ok(at > 0 && end > at && /settleMs:\s*[1-9]\d{2}/.test(js.slice(at, end)),
      'the result window asks for a settle time of at least 100 ms');
  }
  return { testResultSettle };
};
