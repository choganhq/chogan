'use strict';
// #1698: the daily rides of Moto Rush and Hillrider were painted sunny on the dark theme, so a
// midnight player got a glaring road. The look follows the theme now, but only the look: the
// daily's road, view, grip and seed stay what they were, so every player's daily is the same.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;
  function testDailyDarkLook() {
    head('Daily rides follow the dark theme in colour only (#1698)');
    const M = loadEngine('motorush', 'MotoRushEngineFactory');
    const H = loadEngine('hillrider', 'HillriderEngineFactory');
    ok(typeof M.lookScene === 'function' && typeof H.lookScene === 'function', 'both engines name the scene they paint');
    if (typeof M.lookScene !== 'function' || typeof H.lookScene !== 'function') return;
    // Moto Rush: daily + dark paints night, daily + light stays sunny, other rides are unchanged
    ok(M.lookScene('sunny', true, true) === 'night', 'Moto Rush daily on the dark theme is painted as night');
    ok(M.lookScene('sunny', true, false) === 'sunny', 'Moto Rush daily on the light theme stays sunny');
    ok(M.lookScene('sunny', false, true) === 'sunny', 'a normal sunny Moto Rush ride on the dark theme stays daylight (#1499)');
    ok(['rainy', 'snowy', 'night'].every((s) => M.lookScene(s, false, true) === s && M.lookScene(s, false, false) === s), 'the other Moto Rush scenes paint as themselves');
    // the ride itself: the real scene stays sunny, so no night fade, no short view, no extra gap
    const day = M.fromSeed(1698, true, 'medium', 'sunny');
    ok(day.scene === 'sunny' && M.SCENES[day.scene].view === 0 && M.SCENES[day.scene].react === 0 && M.SCENES[day.scene].grip === 1, 'the daily ride keeps the sunny scene: full view, no extra gap, full grip');
    // since #1704 the daily's real scene is the day's weather; a sunny day is what the dark look repaints
    ok(M.fromSeed(1698, true, 'medium', 'night').scene === 'night', 'a daily ride with night weather really is night');
    // Hillrider
    ok(H.lookScene('sun', true, true) === 'night', 'Hillrider daily on the dark theme is painted as night');
    ok(H.lookScene('sun', true, false) === 'sun', 'Hillrider daily on the light theme stays sunny');
    ok(H.lookScene('sun', false, true) === 'sun', 'a normal sunny Hillrider ride on the dark theme stays daylight (#1498)');
    ok(['snow', 'rain', 'night'].every((s) => H.lookScene(s, true, true) === s && H.lookScene(s, false, true) === s), 'the other Hillrider scenes paint as themselves');
    const dm = H.newGame(77, 1000, 'sun', 'buggy');
    ok(dm.scene === 'sun' && dm.mu === H.grip('sun') * H.car('buggy').grip && H.grip('sun') === H.grip('night'), 'the Hillrider daily keeps the sunny grip');
    // the painting really goes through it, so the helper is not dead code
    const mh = fs.readFileSync(path.join(ROOT, 'www/games/motorush/index.html'), 'utf8');
    const hh = fs.readFileSync(path.join(ROOT, 'www/games/hillrider/index.html'), 'utf8');
    ok((mh.match(/palette\(dark\(\), E\.lookScene\(S\.scene, S\.daily, dark\(\)\)\)/g) || []).length === 2, 'Moto Rush paints the road and the share card through lookScene');
    ok(/E\.lookScene\(S \? S\.scene : 'sun', !!dailyDate, dark\(\)\)/.test(hh) && /lookOf\(\) === 'night'\) nightSky/.test(hh), 'Hillrider paints colours and sky through lookScene');
  }
  return { testDailyDarkLook };
};
