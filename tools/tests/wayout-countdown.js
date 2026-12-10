'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng } = T;
  const fs = require('fs'), path = require('path');
  // Countdown mode (#1505): the engine marks a board lost when the clock runs out, and the
  // free "one more heart" is not offered for it, because a heart does not give time back.
  function testWayOutCountdown() {
    head('Way Out: countdown mode (#1505)');
    const E = loadEngine('wayout', 'WayOutEngineFactory');
    ok(typeof E.timeUp === 'function', 'the engine has timeUp');
    if (typeof E.timeUp !== 'function') return;
    const S = E.generate(5, rng(7));
    ok(E.timeUp(S) === true && S.over === true && S.late === true, 'time up ends a board in play');
    ok(E.timeUp(S) === false, 'time up on a board already over changes nothing');
    ok(E.carryOn(S) === false && S.over === true, 'no free heart after the clock ran out');
    E.restart(S);
    ok(S.over === false && S.late === false && S.hearts === E.HEARTS, 'a restart clears the lost clock and gives the hearts back');
    const done = E.generate(5, rng(7));
    for (let g = 0; g < done.arrows.length; g++) done.gone[g] = true;
    done.done = true;
    ok(E.timeUp(done) === false && !done.over, 'a cleared board cannot be lost to the clock');
    // a board lost to hearts still gets its one free heart
    const T2 = E.generate(5, rng(9));
    T2.hearts = 0; T2.over = true;
    ok(E.carryOn(T2) === true && T2.hearts === 1, 'a board out of hearts still gets its one free heart');

    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'www', 'games', 'wayout', 'index.html'), 'utf8');
    const keys = ['tmTitle', 'tmOff', 'tmHardest', 'tmUp', 'tmUpSub', 'tmNote'];
    for (const k of keys) ok((src.match(new RegExp('\\b' + k + ':', 'g')) || []).length === 14, 'every language has ' + k);
    ok(/TIMERS = \{ off: 0, easy: 60, hard: 45, hardest: 30 \}/.test(src), 'the three limits are 1:00, 0:45 and 0:30');
    ok(/icon\('gear'/.test(src) && /showSettings/.test(src), 'the setting lives behind a gear');
    ok(/if \(!S \|\| !S\.over \|\| outAsked\) return;/.test(src), 'a restored expired board asks once (render ticks the clock too; two windows stacked)');
    ok(/asReading\(function \(\) \{ return C\.ui\.modal\(\{ title: C\.t\('chooseLevel'\)/.test(src) && /asReading\(function \(\) \{ C\.ui\.confirm\(\{ title: C\.t\('restartLevel'\)/.test(src), 'the level list and the restart question stop the clock');
    ok(/function remaining\(\) \{ return limit - \(\(pausedAt \|\| Date\.now\(\)\) - startedAt\); \}/.test(src), 'the countdown stands still while the game is paused (help, settings, background)');
  }
  return { testWayOutCountdown };
};
