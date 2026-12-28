'use strict';
// Acorn Swat, the modes beside the bat (#1945): a bot wins every level of each one by the real physics, tapping where
// it has room to be late, and the bat itself plays exactly as it did before they came.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const page = read('www/games/acorn/index.html');
  const code = page.split('/* ==== ENGINE START ==== */')[1].split('/* ==== ENGINE END ==== */')[0];
  const fresh = () => loadEngine('acorn', 'AcornEngineFactory');
  const copy = S => JSON.parse(JSON.stringify(S));
  function broken(from, to) {
    if (!code.includes(from)) return null;
    const box = {};
    vm.createContext(box);
    vm.runInContext(code.replace(from, () => to) + ';this.f = AcornEngineFactory;', box);
    return box.f();
  }
  const each = (M, f) => { const out = []; for (let n = 1; n <= M.LEVELS; n++) out.push(f(M.level(n), n)); return out; };

  // Where letting go leads from this moment on, tick by tick for a turn and a half, as windows with the same end.
  function windows(M, S0, course) {
    const S = copy(S0), out = [];
    let cur = null;
    for (let k = 0; k < 540 && S.phase === 0; k++) {
      const Q = copy(S);
      let g = 0;
      M.step(Q, course, true);
      while (Q.phase === 1 && g++ < 2400) M.step(Q, course, false);
      const to = Q.won ? 99 : Q.used > S0.used ? -1 : Q.hold;
      if (cur && cur.to === to) cur.len++; else out.push(cur = { to, at: k, len: 1 });
      M.step(S, course, false);
    }
    return out;
  }
  // The bot always lets go in the middle of a window at least `slack` ticks wide, and goes back a hold if stuck.
  function climbUp(M, course, slack) {
    let nodes = 0;
    function from(S, deep) {
      if (S.won) return S;
      if (deep > 14 || nodes++ > 120) return null;
      const ways = windows(M, S, course).filter(w => w.to > S.hold && w.len >= slack).sort((a, b) => b.to - a.to || b.len - a.len);
      for (const w of ways) {
        const Q = copy(S);
        for (let k = 0; k < w.at + (w.len >> 1); k++) M.step(Q, course, false);
        M.step(Q, course, true);
        for (let g = 0; Q.phase === 1 && g < 2400; g++) M.step(Q, course, false);
        const end = from(Q, deep + 1);
        if (end) return end;
      }
      return null;
    }
    return from(M.newRun(course), 0);
  }

  // One toss and one hit of the pine cone, `tick` steps after the toss
  function bat(E, course, tick) {
    const M = E.MODES.cone, S = M.newRun(course);
    M.step(S, course, true);
    while (S.phase === 1 && S.t < tick) M.step(S, course, false);
    M.step(S, course, true);
    if (S.phase !== 2) return null;
    for (let g = 0; S.phase === 2 && g < 5000; g++) M.step(S, course, false);
    return S;
  }
  function coneWindow(E, course) {
    let best = 0, cur = 0, hits = 0;
    for (let t = E.apexTick(course.toss); t < 260; t++) {
      const S = bat(E, course, t);
      if (S) hits++;
      cur = S && S.won ? cur + 1 : 0; best = Math.max(best, cur);
    }
    return { best, hits };
  }

  return {
    testAcornBatUnchanged() {
      head('Acorn Swat: the bat is as it was before the other modes');
      const E = fresh();
      let sum = 7, n = 0;
      for (let l = 1; l <= 12; l++) {
        const c = E.level(l);
        for (let t = E.apexTick(c.toss); ; t++) {
          const r = E.swingAt(c, t);
          if (!r.hit && n && E.tossY(c.toss, t) < E.ZONE_LO) break;
          sum = (sum * 31 + r.dist) % 1000003; n++;
        }
      }
      // the sum of every possible swing on the twelve levels, taken from the game before #1945
      ok(n === 1504 && sum === 566208, 'every swing of the twelve bat levels flies as far as before', n + ' swings, sum ' + sum);
      const S = E.newRun(E.level(3));
      S.used = 1; S.best = 90; S.last = 90;
      ok(E.restore(JSON.parse(JSON.stringify(E.snapshot(S)))) !== null, 'a save of the bat still loads');
    },

    testAcornModeSaves() {
      head('Acorn Swat modes: saves and progress');
      const E = fresh(), names = Object.keys(E.MODES);
      ok(names.length > 0 && names.includes('cone'), 'there are modes to check', names.join());
      for (const m of names) {
        const M = E.MODES[m], c = M.level(2), S = M.newRun(c);
        ok(M.LEVELS === 8 && each(M, (x, n) => x.n === n && x.tries === 3 && x.target > 0).every(Boolean), m + ': eight levels with a goal and three tries');
        S.used = 1; S.best = 0; S.last = 0;
        const back = E.modeRestore(m, copy(E.modeSnapshot(S)));
        ok(back && back.used === 1 && back.level === 2 && back.phase === 0, m + ': a save between two tries comes back');
        const good = E.modeSnapshot(S);
        const bad = [null, 5, {}, { ...good, level: 0 }, { ...good, level: 9 }, { ...good, used: 3 }, { ...good, used: -1 }, { ...good, best: c.target }, { ...good, last: 1 }, { ...good, m: 'bat' }, { ...good, hold: 50 }, { ...good, v: 2 }];
        ok(bad.every(b => E.modeRestore(m, b) === null), m + ': a damaged save is refused');
      }
      ok(E.modeRestore('constructor', { v: 1, m: 'constructor', level: 1 }) === null, 'a mode that does not exist is refused');
      const p = E.modeProgress({ cone: 4, other: 3 }), q = E.modeProgress({ cone: 99 }), r = E.modeProgress(null);
      ok(p.cone === 4 && !('other' in p) && q.cone === 0 && r.cone === 0, 'progress is cleaned');
    },

    testAcornModePage() {
      head('Acorn Swat modes: the page');
      const E = fresh(), names = Object.keys(E.MODES);
      for (const m of names) ok(page.includes("teach('" + m + "', C.t("), m + ' has a name, a tutorial and keys');
      ok(names.filter(m => m !== 'cone').every(m => page.includes('VIEW.' + m + ' = {')), 'every world mode has a picture');
      ok(/var m = sv && sv\.mode \|\| 'bat'/.test(page), 'a save from before the modes is read as one of the bat');
      ok(page.includes("ctx.store.set('progress2'") && page.includes("ctx.store.set('stars2'"), 'the modes keep their progress beside that of the bat');
      const src = (page.match(/function begun\(\) \{[^\n]*\}/) || [''])[0];
      const begun = (S, ended) => src ? vm.runInNewContext('(function (S, ended) { ' + src + ' return begun(); })')(S, ended) : null;
      ok(begun({ used: 0, hold: 2 }, false) === true && begun({ used: 1, hold: 0 }, false) === true && begun({ used: 1 }, false) === true, 'a climb with no try spent is something to lose');
      ok(begun({ used: 0, hold: 0 }, false) === false && begun({ used: 0 }, false) === false && begun({ used: 2, hold: 2 }, true) === false, 'a fresh or finished level is not');
      ok(/if \(begun\(\)\) C\.ui\.confirm\(\{ title: C\.t\('restart'\)/.test(page) && /if \(begun\(\)\) C\.ui\.confirm\(\{ title: C\.t\('acChoose'\)/.test(page), 'Restart and the picker both ask before it is thrown away');
      const five = { fa: 'پنج', en: 'five', zh: '五', de: 'fünf', es: 'cinco', pl: 'pięć', fr: 'cinq', ar: 'خمسة', hi: 'पाँच', ru: 'пять', pt: 'cinco', it: 'cinque', el: 'πέντε', ca: 'cinc' };
      const cat = JSON.parse(read('www/games.json')), listed = (Array.isArray(cat) ? cat : cat.games).find(g => g.id === 'acorn').summary, silent = LOCALE_CODES.filter(l => !five[l] || !listed[l].toLowerCase().includes(five[l]));
      ok(LOCALE_CODES.length > 0 && silent.length === 0, 'the catalogue tells of the five other modes in every language', silent.join());
      const keys = ['acMode', 'acMBat', 'acMade', 'acNotYet', 'acTurns'].concat(names.flatMap(m => { const K = 'acM' + m[0].toUpperCase() + m.slice(1), k = K.replace('acM', 'ac'); return [K, k + 'How', k + 'Tip']; }));
      const n = k => (page.match(new RegExp("^ {8}" + k + ": '[^'\\n]+',?$", 'gm')) || []).length;
      const off = keys.filter(k => n(k) !== LOCALE_CODES.length);
      ok(keys.length >= 8 && off.length === 0, 'the names and rules of the modes are in every language', off.join());
    },

    testAcornCone() {
      head('Acorn Swat: the pine cone');
      const E = fresh(), M = E.MODES.cone;
      const w = each(M, c => coneWindow(E, c));
      ok(w.every(x => x.hits > 40 && x.best >= 8), 'every level can be won with at least eight steps of room', w.map(x => x.best).join());
      const c = M.level(1), flat = M.touch(c.shape, 0), up = M.touch(c.shape, Math.PI / 2);
      ok(Math.abs(flat.h - c.shape.q) < 1e-9 && Math.abs(up.h - c.shape.p) < 1e-9, 'lying it is as high as its short side, standing as its long one');
      const lean = M.touch(c.shape, 0.6);
      ok(lean.x < 0 && lean.h > flat.h && lean.h < up.h, 'leaning it touches the ground beside its middle');
      // the same hit with a round ball: only the shape can make the difference
      const round = { ...c, shape: { ...c.shape, p: 0.4, q: 0.4 } }, d = [];
      for (let t = E.apexTick(c.toss); t < 300; t += 5) { const a = bat(E, c, t), b = bat(E, round, t); if (a && b) d.push(Math.abs(a.last - b.last)); }
      ok(d.length > 5 && Math.max(...d) >= 10, 'its shape changes where it ends', d.join());
      const t0 = 236;
      ok(bat(E, c, t0) !== null && JSON.stringify(bat(E, c, t0)) === JSON.stringify(bat(E, c, t0)), 'the same tap flies the same way twice');
      const weak = broken('var CONE_E = 0.5', 'var CONE_E = 0');
      ok(weak && each(weak.MODES.cone, x => coneWindow(weak, x).best).some(b => b < 8), 'the bot notices a cone that does not bounce');
    },

    testAcornClimb() {
      head('Acorn Swat: twirl up the hollow tree');
      const E = fresh(), M = E.MODES.climb;
      const won = each(M, c => climbUp(M, c, 8));
      ok(won.every(S => S && S.won && S.used === 1 && S.best >= S.last), 'the bot climbs every level in one try, always with eight steps of room', won.map(S => S ? 1 : 0).join(''));
      const c = M.level(2), S = M.newRun(c);
      let wrong = 0;
      for (let k = 0; k < 400; k++) { M.step(S, c, false); if (Math.abs(Math.hypot(S.x - c.holds[0][0], S.y - c.holds[0][1]) - M.TWIRL) > 1e-9) wrong++; }
      ok(wrong === 0 && S.used === 0, 'it twirls on a circle for as long as you like');
      const Q = copy(S), px = Q.x - c.holds[0][0], py = Q.y - c.holds[0][1];
      M.step(Q, c, true);
      ok(Math.abs(Q.vx * px + Q.vy * py) < 1e-9 && Q.vx * -py + Q.vy * px > 0, 'let go, it leaves along the circle, the way it was turning');
      // straight down: the try is spent, the squirrel it was on is kept
      const D = M.newRun(c);
      D.hold = 1; M.place(D, c);
      D.phase = 1; D.x = 5; D.vx = 0; D.vy = -5;
      let ev = [];
      for (let g = 0; D.phase === 1 && g < 2000; g++) ev = ev.concat(M.step(D, c, false));
      ok(D.phase === E.DOWN && D.used === 1 && D.hold === 1 && ev.some(e => e.e === 'fell'), 'a fall costs a try');
      M.step(D, c, true);
      ok(D.phase === 0 && D.hold === 1, 'and the next one starts from the same squirrel');
      const t = M.level(3), H = M.newRun(t), th = t.items.find(i => i.k === 'thorn');
      H.phase = 1; H.y = th.y; H.x = th.x ? 9 : 1; H.vx = th.x ? 12 : -12; H.vy = 0;
      ev = [];
      for (let g = 0; H.phase === 1 && g < 200; g++) ev = ev.concat(M.step(H, t, false));
      ok(ev.some(e => e.e === 'thorn') && H.used === 1, 'thorns end a try');
      const sv = E.modeSnapshot(D), back = E.modeRestore('climb', copy(sv));
      ok(back && back.hold === 1 && Math.abs(back.x - c.holds[1][0]) < 1e-9, 'a save keeps the squirrel you reached');
      const heavy = broken('THROW = 14.5', 'THROW = 9');
      ok(heavy && !climbUp(heavy.MODES.climb, heavy.MODES.climb.level(8), 8), 'the bot notices a throw that is too weak');
    },

    testAcornGlide() {
      head('Acorn Swat: the jay glide');
      const E = fresh(), M = E.MODES.glide;
      // every jump over two rounds of the first jay: how many in a row catch one, and three of the rides they give
      function rides(c) {
        const S = M.newRun(c), P = Math.round(120 * c.birds[0][3]), on = [];
        let cur = 0, best = 0;
        for (let k = 0; k < P * 2; k++) {
          const Q = copy(S);
          M.step(Q, c, true);
          for (let g = 0; Q.phase === 1 && g < 900; g++) M.step(Q, c, false);
          if (Q.phase === 2) { on.push(Q); best = Math.max(best, ++cur); } else cur = 0;
          M.step(S, c, false);
        }
        return { best, hits: on.length, all: P * 2, on: [0.1, 0.4, 0.7].map(q => on[Math.floor(on.length * q)]) };
      }
      // a player who beats the wings when low or before a tree, `late` steps after seeing it
      function fly(S0, c, low, ahead, late) {
        const S = copy(S0);
        let d = 0;
        for (let g = 0; S.phase === 2 && g < 6000; g++) {
          const tree = c.items.find(i => i.k === 'tree' && i.x > S.x - 1 && i.x - S.x < ahead);
          if ((S.y < low && S.vy < 0 || tree && S.y < tree.y + 2.2 && S.vy < 1) && S.beat > 30 && S.flaps > 0 && d++ >= late) { M.step(S, c, true); d = 0; }
          M.step(S, c, false);
        }
        return S;
      }
      const r = each(M, c => {
        const a = rides(c);
        return { a, won: a.on.map(S => {
          let won = 0;
          for (const low of [2, 3, 4, 6]) for (const ahead of [6, 9, 12]) for (const late of [0, 8]) if (fly(S, c, low, ahead, late).won) won++;
          return won;
        }), lazy: a.on.some(S => fly(S, c, -9, 0, 0).won) };
      });
      ok(r.every(x => x.a.best >= 12), 'every level has a moment to jump on a jay with room to be late', r.map(x => x.a.best).join());
      ok(r.every(x => x.a.hits < x.a.all), 'a jump at the wrong moment misses the jays', r.map(x => x.a.hits + '/' + x.a.all).join());
      ok(r.every(x => x.won.every(w => w >= 4)), 'the bot flies every level home in several ways, wherever it got on', r.map(x => x.won.join('/')).join(' '));
      ok(r.every(x => !x.lazy), 'nobody gets there without beating the wings');
      const c = M.level(4), S = r[3].a.on[0];
      const F = copy(S);
      F.t = 100; F.y = 10;
      for (let k = 0; k < 20; k++) M.step(F, c, true);
      ok(F.flaps === 0 && S.flaps === c.flaps, 'the wing beats run out');
      const B = copy(S), berry = c.items.findIndex(i => i.k === 'berry');
      B.x = c.items[berry].x; B.y = c.items[berry].y; B.flaps = 2;
      M.step(B, c, false); M.step(B, c, false);
      ok(B.flaps === 3 && B.hit.includes(berry), 'berries give one beat, once');
      const A = copy(S), N = copy(S);
      A.x = c.items[0].x; N.x = 5; A.y = N.y = 6; A.vy = N.vy = 0;
      for (let k = 0; k < 30; k++) { M.step(A, c, false); M.step(N, c, false); }
      ok(c.items[0].k === 'air' && A.y > 6 && N.y < 6, 'warm air lifts, still air does not');
      const X = copy(S), tree = c.items.find(i => i.k === 'tree');
      X.x = tree.x - 0.5; X.y = 2;
      let ev = [];
      for (let g = 0; X.phase === 2 && g < 60; g++) ev = ev.concat(M.step(X, c, false));
      ok(ev.some(e => e.e === 'crash') && X.used === 1, 'a tree ends the flight');
    },

    testAcornVine() {
      head('Acorn Swat: branch swing');
      const E = fresh(), M = E.MODES.vine;
      const won = each(M, c => climbUp(M, c, 8));
      ok(won.every((S, i) => S && S.won && S.used === 1 && S.best === M.level(i + 1).target), 'the bot swings up every tree in one try, always with eight steps of room', won.map(S => S ? 1 : 0).join(''));
      ok(each(M, c => c.branches.some(b => b[2] < 3 || b[3])).slice(2).every(Boolean), 'from the third level on some branches are weak');
      // a branch with one grip is gone after it is let go
      const c = M.level(4), i = c.branches.findIndex((b, k) => k && k < c.branches.length - 1 && b[2] === 1), S = M.newRun(c);
      S.phase = 1; S.away = true; S.hold = 0; S.x = c.branches[i][0]; S.y = c.branches[i][1] - 1.5; S.vx = 3; S.vy = 0;
      const ev = M.step(S, c, false);
      ok(ev.some(e => e.e === 'grab' && e.i === i && e.left === 0) && S.phase === 0, 'it grabs a branch it comes near by itself, and that wears the branch out');
      const G = copy(S);
      G.phase = 1; G.hold = 0; G.away = true; G.x = c.branches[i][0]; G.y = c.branches[i][1] - 1.5; G.vx = 3; G.vy = 0;
      ok(!M.step(G, c, false).some(e => e.e === 'grab'), 'a branch without grips left cannot be held again');
      const k = c.branches.findIndex(b => b[3]), K = M.newRun(c);
      K.hold = k;
      let t = 0, snap = false;
      for (; t < 2000 && !snap; t++) snap = M.step(K, c, false).some(e => e.e === 'snap');
      ok(snap && Math.abs(t / 120 - M.CRACK) < 0.02 && 1 / c.whirl < M.CRACK, 'a cracked branch breaks, but not before one full turn');
      for (let g = 0; K.phase === 1 && g < 4000; g++) { K.vx = 0; K.x = 0.2; M.step(K, c, false); }
      ok(K.phase === E.DOWN && K.used === 1, 'falling below the first branch costs a try');
      M.step(K, c, true);
      ok(K.hold === 0 && K.grips.every((q, j) => q === c.branches[j][2] - (j ? 0 : 1)), 'and the tree is whole again');
      const short = broken('FLING = 11', 'FLING = 8');
      ok(short && !climbUp(short.MODES.vine, short.MODES.vine.level(8), 8), 'the bot notices a swing that is too weak');
    },

    testAcornSnow() {
      head('Acorn Swat: snowball');
      const E = fresh(), M = E.MODES.snow;
      const at = a => ({ x: M.PITCH[0] + 10 * Math.cos(a * Math.PI / 180), y: M.PITCH[1] + 10 * Math.sin(a * Math.PI / 180) });
      const finish = (S, c) => { for (let g = 0; S.phase === 1 && g < 3000; g++) M.step(S, c, false); return S; };
      function lob(c, wait) { const S = M.newRun(c); for (let k = 0; k < wait; k++) M.step(S, c, false); M.step(S, c, true); return S; }
      // every eighth step and every fourth degree: a throw counts when a little early, late, high and low win too
      const r = each(M, c => [0, 150, 330].map(wait => {
        const S = lob(c, wait), bare = finish(copy(S), c).last;
        let good = 0;
        while (S.phase === 1) {
          if (S.t >= 24 && S.t % 8 === 0) for (let a = 20; a <= 160; a += 4) {
            const Q = copy(S);
            M.step(Q, c, true, at(a));
            if (finish(Q, c).won) {
              const near = [a - 1, a + 1].every(b => { const N = copy(S); M.step(N, c, true, at(b)); return finish(N, c).won; });
              const L = copy(S);
              for (let k = 0; k < 4 && L.phase === 1; k++) M.step(L, c, false);
              M.step(L, c, true, at(a));
              if (near && finish(L, c).won) good++;
            }
          }
          M.step(S, c, false);
        }
        return { bare, good };
      }));
      ok(r.every(x => x.every(y => y.bare === 0)), 'without a snowball the ball always misses');
      ok(r.every(x => x.some(y => y.good >= 2) && x.filter(y => y.good > 0).length >= 2), 'every level has throws that win with room to spare', r.map(x => x.map(y => y.good).join('/')).join(' '));
      const c = M.level(1), S = lob(c, 0);
      M.step(S, c, true, at(60));
      ok(S.left === 1 && !S.s, 'the second half of a double tap throws nothing');
      for (let k = 0; k < 30; k++) M.step(S, c, false);
      M.step(S, c, true, at(170)); const first = copy(S.s);
      M.step(S, c, true, at(60));
      ok(S.left === 0 && S.s.vx === first.vx, 'there is one snowball in a try');
      finish(S, c);
      ok(S.used === 1 && S.phase === E.DOWN && S.last === 0, 'a miss costs a try');
      M.step(S, c, true);
      ok(S.phase === 0 && S.left === 1 && S.used === 1, 'and the next try has a new one');
      const ice = M.level(7), I = lob(ice, 0);
      I.x = ice.ice[0] - 1.4; I.y = 2; I.vx = 5; I.vy = 0;
      ok(finish(I, ice).last === 0 && I.x < ice.ice[0], 'the ice block stops the ball');
      const soft = broken('HEFT = 0.3', 'HEFT = 0');
      const c1 = soft && soft.MODES.snow.level(1);
      let any = false;
      if (soft) for (let a = 20; a <= 160; a += 4) { const Q = soft.MODES.snow.newRun(c1); soft.MODES.snow.step(Q, c1, true); for (let k = 0; k < 60; k++) soft.MODES.snow.step(Q, c1, false); soft.MODES.snow.step(Q, c1, true, at(a)); for (let g = 0; Q.phase === 1 && g < 3000; g++) soft.MODES.snow.step(Q, c1, false); any = any || Q.won; }
      ok(soft && !any, 'only the push of the snowball wins');
    }
  };
};
