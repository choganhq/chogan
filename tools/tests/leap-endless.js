'use strict';
// #2014: Leap's endless river. A bot written here crosses it by the real rules, far past the point where
// stones slide and crumble; the river is built by simulating jumps, so this is what proves it can be crossed.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('leap', 'LeapEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/leap/index.html'), 'utf8');
  const stand = (S) => { E.step(S, false); return S; };
  // wait `a` ticks, hold `h` ticks, let go and run until the figure stands again or the run is over
  function tryJump(S, a, h) {
    const c = E.clone(S);
    for (let i = 0; i < a; i++) E.step(c, false);
    if (c.air || c.over) return null;
    for (let i = 0; i < h; i++) E.step(c, true);
    for (let n = 0; n < 400 && !c.over; n++) { E.step(c, false); if (!c.air && n > 0) break; }
    return c;
  }
  function hop(S) {
    const L = E.stones(S), tgt = S.on + 1, w = L.p[tgt].w, wait = L.p[tgt].k === 1 || L.p[S.on].k === 1 ? 220 : 0;
    let best = null;
    for (let a = 0; a <= wait && !(best && best.err < 3); a += 4) {
      for (let h = 0; h <= 55; h++) {
        const c = tryJump(S, a, h);
        if (c && !c.over && !c.air && c.on === tgt) { const err = Math.abs(c.off - w / 2); if (!best || err < best.err) best = { err, S: c }; }
        if (best && best.err < 3) break;
      }
    }
    return best;
  }

  function testEndlessRiver() {
    head('Leap: the endless river');
    ok(typeof E.newRun === 'function', 'there is an endless run');
    const xs = (seed, n) => JSON.stringify(E.endless(seed, n).p.slice(0, n));
    const a = xs(11, 30), b = xs(12, 30);
    ok(a === xs(11, 30) && a !== b, 'one seed is always the same river, another seed another one');
    for (const seed of [11, 987654]) {
      let S = stand(E.newRun(seed)), k = 0, kinds = {};
      for (; k < 40; k++) { const r = hop(S); if (!r) break; S = stand(r.S); kinds[E.stones(S).p[S.on].k] = true; }
      ok(k === 40 && S.best === 40 && S.falls === 0 && !S.won && !S.over, 'the bot crosses 40 stones of river ' + seed + ' and it goes on (' + k + ')');
      ok(kinds[1] && kinds[2], 'river ' + seed + ' comes to sliding and crumbling stones');
      ok(E.stones(S).p.length > S.on + 1, 'there are stones ahead of the figure');
    }
  }

  function testEndlessEnd() {
    head('Leap: a fall ends the endless run, not a level');
    const fall = (S) => { S.air = true; S.x = 9e5; S.y = 100; S.vx = 0; S.vy = 0; for (let n = 0; n < 400 && !S.falls; n++) E.step(S, false); return S; };
    const R = fall(stand(E.newRun(5)));
    ok(R.over === true && R.falls === 1, 'the first fall ends the run');
    const t = R.tick; E.step(R, true);
    ok(R.tick === t, 'nothing moves after that');
    ok(fall(stand(E.newLevel(1))).over === false, 'a level goes on after a fall');
  }

  function testEndlessSave() {
    head('Leap: an endless run is saved and restored');
    let S = stand(E.newRun(21));
    for (let k = 0; k < 6; k++) S = stand(hop(S).S);
    const save = JSON.parse(JSON.stringify(E.snapshot(S)));
    E.endless(99, 20);   // another river in between
    const back = E.restore(save);
    ok(!!back && back.level === 0 && back.seed === 21 && back.on === 6 && back.best === 6, 'the run comes back on the same stone of the same river');
    ok(back && back.cr.length === E.stones(back).p.length, 'every stone has its crumble mark');
    E.endless(21, 40);   // the river built farther than when it was saved
    ok(!!E.restore(save), 'a save still loads when more of the river exists');
    for (const [key, v] of [['seed', 'x'], ['seed', -1], ['on', 1e7], ['over', true], ['falls', 1], ['cr', []]]) {
      ok(E.restore(Object.assign({}, save, { [key]: v })) === null, 'a save with a bad ' + key + ' is refused');
    }
  }

  function testEndlessPage() {
    head('Leap: endless on the page');
    ok(LOCALE_CODES.length >= 10, 'there are languages to check');
    for (const key of ['lpLevels', 'lpEndless', 'lpOver', 'lpNewBest', 'lpT4']) {
      const n = (html.match(new RegExp('\\n        ' + key + ': ', 'g')) || []).length;
      ok(n === LOCALE_CODES.length, key + ' is in every language (' + n + ')');
    }
    ok(html.includes("C.stats.best('leap', 'endless'") && html.includes("C.stats.getBest('leap', 'endless')"), 'the best run is kept on the device');
  }

  return { testEndlessRiver, testEndlessEnd, testEndlessSave, testEndlessPage };
};
