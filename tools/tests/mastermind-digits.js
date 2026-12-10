'use strict';
// #1544: Code Breaker pegs can be shown as the numbers 1 to 6 for players who think in digits.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testMastermindDigits() {
    head('Code Breaker: digits switch (#1544)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/mastermind/index.html'), 'utf8');
    ok(/prefs\.digits\s*\?[^;]*\(c \+ 1\)/.test(html), 'the peg shows c + 1 as its mark when prefs.digits is on');
    ok(/function digitsToggle\(\)/.test(html), 'the switch exists');
    ok((html.match(/digitsToggle\(\);/g) || []).length >= 2, 'the switch is on both the normal and the daily top row');
    ok(/prefs\.digits = !prefs\.digits;\s*ctx\.store\.set\('prefs', prefs\);/.test(html), 'the choice is saved');
  }
  return { testMastermindDigits };
};
