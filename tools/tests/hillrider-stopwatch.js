'use strict';
// #1985: a player asked for a stopwatch in Hill Rider. It is the run's own clock (S.t), and
// a best time is kept only for the fixed distances, the daily flag and the race flag.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES, loadEngine } = T;
  function testHillriderStopwatch() {
    head('Hill Rider: a stopwatch and best flag times (#1985)');
    const E = loadEngine('hillrider', 'HillriderEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/hillrider/index.html'), 'utf8');
    ok(typeof E.timeKey === 'function', 'the engine says which record a run counts for');
    if (typeof E.timeKey !== 'function') return;
    const S = E.newGame(77, 1000);
    ok(S.t === 0, 'the stopwatch starts at zero');
    for (let i = 0; i < 180; i++) E.step(S, 0);
    ok(Math.abs(S.t - 3) < 1e-6, 'it counts the driven time (' + S.t.toFixed(3) + ' s after 180 steps)');
    const back = E.restore(JSON.parse(JSON.stringify(E.snapshot(S))));
    ok(back && back.t === S.t, 'a saved run comes back with its time');
    ok(E.timeKey(S) === null, 'an unfinished run sets no best time');
    ok(E.timeKey({ won: true, finish: 1000 }) === 'flagTime' && E.timeKey({ won: true, finish: E.RACE }) === 'raceTime', 'the daily flag and the race flag keep separate records');
    ok(E.timeKey({ won: true, finish: 0 }) === null && E.timeKey({ won: false, finish: E.RACE }) === null, 'an endless run has no best time');
    ok(/ctx\.stat\('time', C\.t\('time'\)\)/.test(html) && /ctx\.setStat\('time', C\.time\(/.test(html), 'the game bar shows the clock, hidden by the timer setting like other games');
    ok(/C\.stats\.best\('hillrider', key, S\.t, true\)/.test(html), 'the lower time wins');
    const n = (html.match(/\bbestTime: '[^']+'/g) || []).length;
    ok(LOCALE_CODES.length > 0 && n === LOCALE_CODES.length, 'bestTime is in every language (' + n + ' of ' + LOCALE_CODES.length + ')');
  }
  return { testHillriderStopwatch };
};
