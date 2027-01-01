'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const load = () => loadEngine('courier', 'CourierEngineFactory');
  const page = () => fs.readFileSync(path.join(ROOT, 'www/games/courier/index.html'), 'utf8');

  // drive a town with nothing but what a player has: a swipe and the pedal
  function drive(E, S, watch) {
    let n = 0;
    while (!S.over && n++ < 20000) {
      const a = E.think(S);
      if (a.turn >= 0) E.turn(S, a.turn);
      E.step(S, 0.05, a.brake);
      if (watch) watch(S);
    }
    return S;
  }
  const onStreet = (E, S) => {
    const fx = S.x - Math.floor(S.x), fy = S.y - Math.floor(S.y);
    if (fx > 1e-4 && fy > 1e-4) return false;
    if (fx > 1e-4) return E.exit(S, Math.floor(S.x), S.y, E.RIGHT);
    if (fy > 1e-4) return E.exit(S, S.x, Math.floor(S.y), E.DOWN);
    return true;
  };

  function testCourierTowns() {
    head('Corner Courier: every town is whole and can be finished (#2105)');
    const E = load();
    ok(E.LEVELS.length === 12, 'twelve towns (' + E.LEVELS.length + ')');
    for (let l = 1; l <= E.LEVELS.length; l++) {
      const S = E.create(l);
      const dead = [];
      for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) if (E.degree(S, x, y) < 2) dead.push(x + ',' + y);
      ok(E.connected(S) && !dead.length, 'town ' + l + ': one piece, no dead end');
      const names = S.stops.map((s) => E.key(s.x, s.y));
      ok(S.stops.length === E.LEVELS[l - 1][2] * 2 + 1 && new Set(names).size === names.length && names.every((k) => !S.closed.includes(k)),
        'town ' + l + ': every errand has its own spot on an open street');
      ok(S.zebras.every((z) => !names.includes(E.key(z.x, z.y))), 'town ' + l + ': no crossing on a parking spot');
      ok(JSON.stringify(E.create(l)) === JSON.stringify(S), 'town ' + l + ': the same town for everyone');
      let off = 0, near = 0;
      drive(E, S, (s) => {
        if (!onStreet(E, s)) off++;
        for (const z of s.zebras) if (z.walk > 0 && Math.abs(z.x - s.x) + Math.abs(z.y - s.y) < 0.15) near++;
      });
      ok(S.over && S.i === S.stops.length, 'town ' + l + ': the autopilot finishes it (' + S.i + '/' + S.stops.length + ')');
      ok(E.stars(S) === 3, 'town ' + l + ': three stars are within reach (' + S.t.toFixed(0) + ' s of ' + E.par(S) + ', ' + S.red + ' red)');
      ok(!off && !near, 'town ' + l + ': the car never leaves the street or touches a walker (' + off + ', ' + near + ')');
    }
  }

  function testCourierDaily() {
    head('Corner Courier: 120 daily towns, all finishable (#2105)');
    const E = load();
    let done = 0, three = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const S = drive(E, E.create(0, seed * 7919));
      if (S.over) done++;
      if (E.stars(S) === 3) three++;
    }
    ok(done === 120, 'every daily town finishes (' + done + ')');
    ok(three === 120, 'with three stars (' + three + ')');
  }

  function testCourierRules() {
    head('Corner Courier: parking, turning, lights and crossings (#2105)');
    const E = load();
    // a bare town with one errand straight ahead
    const town = () => {
      const S = E.create(1);
      Object.assign(S, { W: 3, H: 3, closed: [], lights: [], zebras: [], x: 0, y: 0, d: E.RIGHT, i: 0 });
      S.stops = [{ x: 1.5, y: 0, kind: 'pick', who: 'parcel' }, { x: 0, y: 1.5, kind: 'home', who: 'home' }];
      return S;
    };
    let S = town();
    E.step(S, 3, false);
    ok(S.x === 0 && S.spd === 0, 'the car waits for the first swipe');
    E.turn(S, E.RIGHT);
    E.step(S, 2.5, false);
    ok(S.i === 0 && S.x === 2, 'driving past the spot without braking serves nothing');

    S = town();
    E.turn(S, E.RIGHT);
    for (let n = 0; n < 200 && S.i === 0; n++) E.step(S, 0.05, S.x > 1);
    ok(S.i === 1 && S.spd === 0 && Math.abs(S.x - 1.5) <= E.BAY, 'braking near the spot parks in it and does the errand (' + S.x + ')');
    const x = S.x;
    E.step(S, 2, false);
    ok(S.x === x, 'and the car waits there for the next swipe');

    S = town();
    E.turn(S, E.RIGHT);
    E.step(S, 0.5, false);
    E.turn(S, E.DOWN);
    ok(S.d === E.RIGHT && S.want === E.DOWN, 'a swipe between crossroads waits for the next one');
    E.step(S, 1, false);
    ok(S.d === E.DOWN && S.x === 1 && S.y > 0, 'and turns there (' + S.x + ', ' + S.y + ')');

    S = town();
    E.turn(S, E.RIGHT);
    while (S.x < 1.05) E.step(S, 0.02, false);
    E.turn(S, E.DOWN);
    ok(S.d === E.DOWN && S.x === 1, 'a swipe a moment late still takes the turn');

    S = town();
    E.turn(S, E.RIGHT);
    E.step(S, 0.6, false);
    E.turn(S, E.LEFT);
    E.step(S, 0.6, false);
    ok(S.d === E.LEFT, 'a swipe backwards stops and turns the car round');

    S = town();
    S.lights = [{ x: 1, y: 0, off: 3.5 }];
    ok(E.colour(S, S.lights[0], 0) === 'red' && E.colour(S, S.lights[0], 1) === 'green', 'one direction waits while the other goes');
    E.turn(S, E.RIGHT);
    E.step(S, 0.45, false);
    E.step(S, 1.5, true);
    ok(S.red === 0 && S.x <= 1 - E.LINE + 1e-6 && S.x > 0.5 && S.spd === 0, 'the brake stops the car at a red line (' + S.x + ')');
    E.step(S, 0.5, false);
    ok(S.red === 1, 'driving on through red is counted once (' + S.red + ')');
    ok(E.stars(S) === 2, 'and costs a star, nothing more');

    S = town();
    S.zebras = [{ x: 0.5, y: 0, wait: 0, walk: 1 }];
    S.x = 0; S.idle = false;
    S.zebras[0].walk = 1;
    E.turn(S, E.RIGHT);
    E.step(S, 1.2, false);
    ok(S.x <= 0.25 + 1e-6 && S.spd === 0, 'the car stops by itself for someone crossing (' + S.x + ')');
    E.step(S, 3, false);
    ok(S.x > 0.5, 'and goes on once they are over');
  }

  function testCourierSave() {
    head('Corner Courier: a saved town goes on exactly as before (#2105)');
    const E = load();
    const a = E.create(9);
    for (let n = 0; n < 200; n++) { const m = E.think(a); if (m.turn >= 0) E.turn(a, m.turn); E.step(a, 0.05, m.brake); }
    const b = JSON.parse(JSON.stringify(a));
    drive(E, a); drive(E, b);
    ok(a.over && JSON.stringify(a) === JSON.stringify(b), 'the copy from storage ends the same way');
  }

  function testCourierPage() {
    head('Corner Courier: listed, translated, with its awards and its own colour (#2105)');
    const html = page();
    const blocks = {};
    for (const m of html.matchAll(/\n      (\w\w): \{\n([\s\S]*?)\n      \}/g)) {
      blocks[m[1]] = (m[2].match(/(\w+): '/g) || []).map((k) => k.slice(0, -3)).sort().join(',');
    }
    for (const code of LOCALE_CODES) ok(!!blocks[code] && blocks[code] === blocks.fa && blocks[code].length > 100, code + ': every string of the game');
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((x) => x.id === 'courier');
    ok(!!g && g.cat === 'skill' && g.people === 1 && g.path === 'games/courier/index.html' && g.daily !== false, 'listed as a one-player skill game with a daily round');
    if (!g) return;
    for (const code of LOCALE_CODES) ok(!!g.name[code] && !!g.summary[code] && html.includes(code + ": '" + g.name[code].replace(/'/g, "\\'") + "'"), code + ': name and summary in the catalogue, same name on the page');
    ok(html.includes("accent: '" + g.color + "'"), 'the page uses the catalogue colour');
    ok(fs.readFileSync(path.join(ROOT, 'www/games/courier/icon.svg'), 'utf8').includes('<rect width="96" height="96" rx="22" fill="' + g.soft + '"/>'), 'the icon sits on the soft tint');
    ok(!/ctx\.stat\(/.test(html) && !/[^\w.]el\('button'[^\n]*onClick:/.test(html), 'the header keeps the whole name and buttons listen for a real click');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    for (const id of ['cur-win', 'cur-clean', 'cur-all']) {
      ok(awards.split("id: '" + id + "'").length === 2 && html.includes("unlock('" + id + "')"), id + ': defined once and unlocked by the game');
    }
    ok(/cur: 'courier'/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'the awards belong to this game');
  }

  // the town is painted once more behind the finish window; the car asked the errand after
  // the last one what it carried and threw, so the frame stopped there
  function testCourierLastFrame() {
    head('Corner Courier: the finished town still paints (#2105)');
    const src = page(), E = load();
    const car = (/\n  function car\(g, u\) \{\n[^]*?\n  \}\n/.exec(src) || [''])[0];
    ok(car.length > 0, 'the page draws its car in one function');
    const S = drive(E, E.create(3));
    const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
    const sb = { S, g, CO: {}, rr: () => {}, dot: () => {}, parcel: () => {} };
    let thrown = '';
    try { vm.runInNewContext(car + '\ncar(g, 40);', sb); } catch (e) { thrown = e.message; }
    ok(S.over && !thrown, 'no error with every errand done' + (thrown ? ' (' + thrown + ')' : ''));
  }

  return { testCourierLastFrame, testCourierTowns, testCourierDaily, testCourierRules, testCourierSave, testCourierPage };
};
