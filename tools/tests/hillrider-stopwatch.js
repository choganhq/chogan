'use strict';
// #1985: a player asked for a stopwatch in Hill Rider. It is the run's own clock (S.t), and
// a best time is kept only for the race: each daily road is different, so their times do not compare.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES, loadEngine } = T;
  function testHillriderStopwatch() {
    head('Hill Rider: a stopwatch and a best race time (#1985)');
    const E = loadEngine('hillrider', 'HillriderEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/hillrider/index.html'), 'utf8');
    const S = E.newGame(77, 1000);
    ok(S.t === 0, 'the stopwatch starts at zero');
    for (let i = 0; i < 180; i++) E.step(S, 0);
    ok(Math.abs(S.t - 3) < 1e-6, 'it counts the driven time (' + S.t.toFixed(3) + ' s after 180 steps)');
    const back = E.restore(JSON.parse(JSON.stringify(E.snapshot(S))));
    ok(back && back.t === S.t, 'a saved run comes back with its time');
    // the finish cards as shipped, with a stand-in core that notes every record written
    const code = (/\n  \/\/ a race time to a tenth[^]*?(?=\n  \/\* -+ draw \*\/)/.exec(html) || [''])[0];
    ok(code.length > 0, 'the finish code was found');
    const end = (run, daily, best) => {
      const written = [];
      let card = null;
      const sb = {
        S: Object.assign({ best: 1000, coins: 0, won: true, over: false, t: 75.5 }, run),
        B: run.finish === E.RACE ? { won: true, over: false, t: 90, best: E.RACE } : null,
        E: { RACE: E.RACE, timeKey: E.timeKey, metres: (G) => G.best, step: () => [] }, dailyDate: daily, tries: 1, raceLv: 'medium', FINISH: 1000,
        startedAt: 0, newRun: () => {}, ctx: { clearSave: () => {}, finish: (c) => { card = c; } },
        C: {
          t: (k) => k, num: String, time: String, now: () => 0, shareHead: () => '', achievements: { unlock: () => {} },
          stats: {
            daily: () => true, milestoneCoins: () => 0, getBest: (g, k) => best[k],
            best: (g, k, v) => { written.push(k); best[k] = v; return true; }
          }
        }
      };
      vm.createContext(sb);
      vm.runInContext(code + '\nfinish();', sb);
      return { written, labels: card ? card.lines.map((l) => l.label) : [] };
    };
    // yesterday's road was another road, so a time kept from it must not show today
    const day = end({ finish: 1000 }, '2026-12-28', { flagTime: 40 });
    ok(day.labels.includes('time') && !day.labels.includes('bestTime'), 'a daily shows its time and no best time (' + day.labels.join() + ')');
    ok(day.written.length === 0, 'a daily keeps no time record (' + day.written.join() + ')');
    const race = end({ finish: E.RACE }, null, {});
    ok(race.written.join() === 'raceTime' && race.labels.includes('bestTime'), 'a race keeps its best time and shows it');
    const lost = end({ finish: E.RACE, won: false, over: true }, null, {});
    ok(lost.written.length === 0 && !lost.labels.includes('bestTime'), 'a race that never reached the flag sets no time');
    const endless = end({ finish: 0, won: false, over: true }, null, { raceTime: 70 });
    ok(endless.labels.includes('time') && !endless.labels.includes('bestTime') && !endless.written.includes('raceTime'), 'an endless run shows its time only');
    // on the road, not in the game bar or the badge row: both cost the phone layout (#1994)
    const hud = (/\n  function hud\(g, Z, P\)[^]*?\n  }\n/.exec(html) || [''])[0];
    ok(/showTimer !== false[^]*C\.time\(Math\.floor\(S\.t\)/.test(hud), 'the road shows the clock, and follows the timer setting');
    ok(!/ctx\.stat\('time'/.test(html), 'no clock in the game bar, where it cut the title');
    const L = E.hudLayout(351, 460);
    ok(L.time.y >= L.dial.y + L.dial.h && L.time.y + L.time.h < L.gas.y, 'the clock sits between the dial and the gas pedal');
    const n = (html.match(/\bbestTime: '[^']+'/g) || []).length;
    ok(LOCALE_CODES.length > 0 && n === LOCALE_CODES.length, 'bestTime is in every language (' + n + ' of ' + LOCALE_CODES.length + ')');
  }
  return { testHillriderStopwatch };
};
