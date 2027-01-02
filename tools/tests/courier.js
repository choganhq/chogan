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

  // a bare town with streets only, for one car at a time
  const bare = (E, cars) => {
    const S = E.create(1);
    Object.assign(S, { W: 3, H: 3, closed: [], lights: [], zebras: [], x: 0, y: 0, d: E.RIGHT, i: 0 });
    S.stops = [{ x: 1.5, y: 2, kind: 'pick', who: 'parcel' }, { x: 0, y: 1.5, kind: 'home', who: 'home' }];
    S.cars = cars.map((c) => Object.assign({ r: 1, wait: 0, go: false }, c));
    return S;
  };

  function testCourierTraffic() {
    head('Corner Courier: other traffic queues, gives way and never locks a town (#2105)');
    const E = load();
    const counts = E.LEVELS.map((_, i) => (E.create(i + 1).cars || []).length);
    ok(counts[0] === 0 && counts.slice(1).every((n, i) => n >= 1 && n >= counts[i]) && counts[11] > counts[1],
      'none in the first town, more in later ones (' + counts.join(' ') + ')');
    ok((E.create(0, 7919).cars || []).length >= 2, 'and some in the daily town');

    // a car ahead waits at a red light: you end up behind it, not on or past it
    let S = bare(E, [{ x: 0.5, y: 0, d: E.RIGHT }]);
    S.lights = [{ x: 1, y: 0, off: 3.5 }];
    E.turn(S, E.RIGHT);
    E.step(S, 2, false);
    const c = S.cars[0] || {};
    ok(c.x <= 1 - E.LINE + 1e-6 && c.x - S.x >= E.GAP - 1e-6 && S.spd === 0 && S.red === 0 && !S.over,
      'you queue behind a car at a red light (' + S.x + ' behind ' + c.x + ')');

    S = bare(E, [{ x: 1.5, y: 0, d: E.LEFT }]);
    S.closed = ['1,0.5'];
    E.turn(S, E.RIGHT);
    E.step(S, 1.5, false);
    ok(S.x > 1.2, 'a car coming the other way has its own lane (' + S.x + ')');

    // one caught in the crossroads from the side: you wait short of it
    S = bare(E, [{ x: 1, y: 0.1, d: E.DOWN }]);
    S.zebras = [{ x: 1, y: 0.5, wait: 99, walk: 1 }];
    S.x = 0.5; E.turn(S, E.RIGHT);
    E.step(S, 0.6, false);
    ok(S.x <= 1 - E.LINE + 1e-6, 'no driving through a car on the crossroads (' + S.x + ')');

    // traffic obeys the lights: watch a car for a long time
    S = bare(E, [{ x: 0.5, y: 0, d: E.RIGHT }]);
    S.lights = [{ x: 1, y: 0, off: 0 }, { x: 1, y: 1, off: 2 }];
    let ran = 0;
    for (let n = 0; n < 4000; n++) {
      const car = S.cars[0];
      if (!car) break;
      const was = S.lights.map((l) => Math.abs(car.x - l.x) + Math.abs(car.y - l.y));
      E.step(S, 0.02, false);
      S.lights.forEach((l, i) => {
        const now = Math.abs(car.x - l.x) + Math.abs(car.y - l.y);
        if (was[i] >= E.LINE - 1e-6 && now < E.LINE - 1e-6 && E.colour(S, l, car.d % 2 ? 0 : 1) === 'red') ran++;
      });
    }
    ok(S.cars.length === 1 && !ran, 'no other car runs a red (' + ran + ')');

    // a player who wanders off at random and then sits still for two minutes
    let stuck = 0, frozen = 0, towns = 0;
    for (let n = 0; n < 60; n++) {
      const T2 = n < 12 ? E.create(n + 1) : E.create(0, n * 104729);
      let r = n + 1;
      const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
      for (let k = 0; k < 600 && !T2.over; k++) { if (rnd() < 0.08) E.turn(T2, Math.floor(rnd() * 4)); E.step(T2, 0.05, rnd() < 0.3); }
      T2.idle = true; T2.want = -1;
      const cars = T2.cars || [], still = cars.map(() => 0);
      for (let k = 0; k < 2400; k++) {
        const before = cars.map((a) => a.x + ',' + a.y);
        E.step(T2, 0.05, false);
        cars.forEach((a, i) => { still[i] = before[i] === a.x + ',' + a.y ? still[i] + 1 : 0; if (still[i] === 600) frozen++; });
      }
      drive(E, T2);
      towns++;
      if (!T2.over) stuck++;
    }
    ok(towns === 60 && !stuck && !frozen, 'every town still finishes and no car stands for good (' + stuck + ', ' + frozen + ')');
  }

  function testCourierKeys() {
    head('Corner Courier: Space still presses a focused button (#2105)');
    const src = page();
    const handler = (/window\.addEventListener\('keydown', (function \(e\) \{\n[^]*?\n  \})\);/.exec(src) || [])[1];
    ok(!!handler, 'the page has one key handler');
    if (!handler) return;
    const brakeBtn = {}, other = {};
    const press = (target) => {
      const sb = { document: { querySelector: () => null }, C: { keyIs: () => false }, brakeBtn, steer: () => {}, togglePause: () => {}, started: true, keyed: false };
      let stopped = false;
      vm.runInNewContext('(' + handler + ')', sb)({ key: ' ', target, preventDefault: () => { stopped = true; } });
      return { stopped, keyed: sb.keyed };
    };
    const button = press({ closest: () => other });
    ok(!button.stopped && !button.keyed, 'left to the button');
    const pedal = press({ closest: () => brakeBtn });
    ok(pedal.stopped && pedal.keyed, 'the pedal button brakes');
    const map = press({ closest: () => null });
    ok(map.stopped && map.keyed, 'and so does Space anywhere else');
  }

  function testCourierReplay() {
    head('Corner Courier: the last town and the daily can be driven again (#2105)');
    const src = page(), E = load();
    const finish = (/\n  function finish\(\) \{\n[^]*?\n  \}\n/.exec(src) || [''])[0];
    ok(finish.length > 0, 'the page ends a town in one function');
    const end = (level, daily) => {
      let result = null, again = null;
      const sb = {
        S: drive(E, E.create(level, 7919)), E, daily, TOWNS: E.LEVELS.length, progress: { stars: {} },
        C: { t: (k) => k, num: String, achievements: { unlock: () => {} }, stats: { daily: () => true }, shareHead: () => '', ui: { reduceMotion: () => true } },
        ctx: { store: { set: () => {} }, clearSave: () => {}, finish: (o) => { result = o; } },
        start: (l, d) => { again = [l, d]; }, paintTown: () => {}, setTimeout: (f) => f()
      };
      vm.runInNewContext(finish + '\nfinish();', sb);
      if (result && result.onAgain) result.onAgain();
      return { label: result && result.againLabel, again: String(again) };
    };
    let r = end(1, null);
    ok(r.label === 'nextB' && r.again === '2,', 'town 1 goes on to town 2 (' + r.again + ')');
    r = end(12, null);
    ok(r.label === 'again' && r.again === '12,', 'town 12 can be played again (' + r.again + ')');
    r = end(0, '2027-01-01');
    ok(r.label === 'again' && r.again === '0,2027-01-01', 'and so can the daily (' + r.again + ')');
  }

  // the town is painted once more behind the finish window; the car asked the errand after
  // the last one what it carried and threw, so the frame stopped there
  function testCourierLastFrame() {
    head('Corner Courier: the finished town still paints (#2105)');
    const src = page(), E = load();
    const lane = (/\n  function lane\(c, u\) \{\n[^]*?\n  \}\n/.exec(src) || [''])[0];
    const car = (/\n  function car\(g, u\) \{\n[^]*?\n  \}\n/.exec(src) || [''])[0];
    ok(car.length > 0, 'the page draws its car in one function');
    const S = drive(E, E.create(3));
    const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
    const sb = { S, g, CO: { traffic: [''] }, rr: () => {}, dot: () => {}, parcel: () => {} };
    let thrown = '';
    try { vm.runInNewContext(lane + car + '\ncar(g, 40);', sb); } catch (e) { thrown = e.message; }
    ok(S.over && !thrown, 'no error with every errand done' + (thrown ? ' (' + thrown + ')' : ''));
  }

  // a bare piece of the city: streets only, one errand, nobody else
  const block = (E, more) => {
    const S = E.createCity(1);
    Object.assign(S, { W: 3, H: 3, closed: [], lights: [], zebras: [], cars: [], portals: [], coins: [], x: 0, y: 0, d: E.RIGHT, i: 0 });
    S.stops = [{ x: 1.5, y: 2, kind: 'pick', who: 'parcel' }, { x: 0, y: 1.5, kind: 'home', who: 'home' }];
    S.rival = { x: 0, y: 1.5, d: E.DOWN, i: 0, hold: 0 };
    return Object.assign(S, more);
  };

  function testCourierCity() {
    head('Corner Courier: five city zones on a scrolling map, all won against the clock (#2121)');
    const E = load();
    ok(!!E.ZONES && E.ZONES.length === 5, 'five zones');
    const people = E.ZONES.map((z) => z[5]);
    ok(people[0] === 40 && people[4] === 250 && people.every((n, i) => !i || n > people[i - 1]), '40 to 250 people, more in each zone (' + people.join(' ') + ')');
    let cars = 0;
    for (let z = 1; z <= 5; z++) {
      const S = E.createCity(z);
      const dead = [];
      for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) if (E.degree(S, x, y) < 2) dead.push(x + ',' + y);
      ok(S.W >= 13 && S.H >= 12 && E.connected(S) && E.connected(E.nav(S)) && !dead.length, 'zone ' + z + ': a big town in one piece, with or without its portals');
      const kinds = S.stops.map((s) => s.kind), names = S.stops.map((s) => E.key(s.x, s.y));
      ok(kinds.includes('photo') && kinds.includes('wait') && kinds[kinds.length - 1] === 'home' && new Set(names).size === names.length, 'zone ' + z + ': photo and waiting stops among the errands');
      const taken = names.concat(S.portals.map((p) => E.key(p.x, p.y)), S.coins.map((c) => E.key(c.x, c.y)));
      ok(S.portals.length === 2 && S.coins.length === 14 && new Set(taken).size === taken.length && taken.every((k) => !S.closed.includes(k)),
        'zone ' + z + ': two portals and fourteen coins, each on its own open street');
      ok(S.cars.length > cars, 'zone ' + z + ': more traffic than the one before (' + S.cars.length + ')');
      cars = S.cars.length;
      ok(JSON.stringify(E.createCity(z)) === JSON.stringify(S), 'zone ' + z + ': the same for everyone');
      let off = 0, coins = 0;
      const ev = [];
      let n = 0;
      while (!S.over && n++ < 20000) {
        const a = E.think(S);
        if (a.turn >= 0) E.turn(S, a.turn);
        ev.push(...E.step(S, 0.05, a.brake));
        if (!onStreet(E, S)) off++;
      }
      coins = ev.filter((e) => e.t === 'coin').length;
      ok(S.over && !S.lost && S.i === S.stops.length && S.clock > 30, 'zone ' + z + ': finished with time to spare (' + Math.ceil(S.clock) + ' s left)');
      ok(!off && !S.bumps && coins === S.got && S.coins.length === 14 - S.got, 'zone ' + z + ': always on a street, no bump, coins counted');
      ok(S.beat && E.stars(S) === 3, 'zone ' + z + ': the rival can be beaten, for three stars');
      ok(E.bonus(S) === Math.ceil(S.clock) && E.score(S) === S.i * 100 + S.got * 20 + E.bonus(S) * 5 + 200, 'zone ' + z + ': the time left goes into the score');
    }
  }

  function testCourierCityRules() {
    head('Corner Courier: clock, bumps, portals, coins, stops and the rival (#2121)');
    const E = load();
    let S = block(E);
    E.step(S, 2, false);
    ok(S.clock === 240, 'the clock waits for the first swipe');
    E.turn(S, E.RIGHT);
    E.step(S, 1, false);
    ok(Math.abs(S.clock - 239) < 0.05, 'and then runs (' + S.clock + ')');

    // the road ends at a T on the edge of the map: arriving there at speed is a bump
    S = block(E, { y: 1 });
    E.step(S, 2, false);
    E.turn(S, E.RIGHT);
    E.step(S, 1, false);
    let ev = E.step(S, 2, false);
    ok(S.bumps === 1 && S.x === 2 && S.d === E.LEFT && S.idle && S.bumped && ev.some((e) => e.t === 'bump'), 'a bump turns the car round and stops it');
    ok(Math.abs(S.clock - (240 - S.t + 2 - 2)) < 0.1 && S.clock < 236, 'and costs two seconds (' + S.clock.toFixed(2) + ' at ' + S.t.toFixed(2) + ' s)');
    E.step(S, 2, false);
    ok(S.bumps === 1 && S.x === 2, 'it does not bump again by itself');
    for (let k = 0; k < 2; k++) { E.turn(S, S.d); E.step(S, 4, false); }
    ok(S.bumps === 3 && S.over && S.lost === 'walls' && E.stars(S) === 0 && E.bonus(S) === 0, 'the third bump ends the round');

    S = block(E, { y: 1 });
    E.turn(S, E.RIGHT);
    for (let n = 0; n < 200; n++) E.step(S, 0.05, S.x > 1.3);
    ok(S.bumps === 0 && S.x === 2 && S.spd === 0, 'the brake stops at the wall without a bump (' + S.x + ')');

    S = block(E, { closed: ['1.5,0'] });
    E.turn(S, E.RIGHT);
    E.step(S, 1.6, false);
    ok(S.bumps === 0 && S.x === 1 && S.y > 0, 'at a corner the car follows the road (' + S.x + ', ' + S.y + ')');

    S = block(E);
    S.clock = 0.5;
    E.turn(S, E.RIGHT);
    ev = E.step(S, 1, false);
    ok(S.over && S.lost === 'time' && S.clock === 0, 'time runs out');

    S = block(E, { portals: [{ x: 0.5, y: 0 }, { x: 0.5, y: 2 }], coins: [{ x: 1.5, y: 2 }] });
    E.turn(S, E.RIGHT);
    ev = [];
    for (let n = 0; n < 14; n++) ev.push(...E.step(S, 0.05, false));
    ok(ev.filter((e) => e.t === 'portal').length === 1 && S.y === 2 && S.x > 0.5 && S.d === E.RIGHT, 'a portal sends the car across town, still facing the same way (' + S.x + ', ' + S.y + ')');
    for (let n = 0; n < 22; n++) ev.push(...E.step(S, 0.05, false));
    ok(S.got === 1 && !S.coins.length && ev.some((e) => e.t === 'coin'), 'a coin is picked up by driving over it');

    // a photo stop takes two seconds, and every stop gives two back
    S = block(E, { x: 1.5, y: 0, idle: true, began: true });
    S.stops[0] = { x: 1.5, y: 0, kind: 'photo', who: 'photo' };
    E.step(S, 1.5, false);
    ok(S.i === 0, 'a photo takes a moment');
    const before = S.clock;
    ev = E.step(S, 0.7, false);
    ok(S.i === 1 && ev.some((e) => e.t === 'served') && Math.abs(S.clock - (before + 2 - 0.7)) < 0.05, 'and the stop adds two seconds (' + (S.clock - before).toFixed(2) + ')');

    S = block(E, { began: true });
    for (let n = 0; n < 1200 && S.rival.i < 2; n++) E.step(S, 0.05, false);
    ok(S.rival.i === 2, 'the rival drives the same round (' + S.rival.i + ')');
    S.x = 0; S.y = 1.5; S.i = 1; S.idle = true;
    E.step(S, 2, false);
    ok(S.over && !S.lost && S.beat === false && E.stars(S) === 2, 'getting home after it still wins, without the rival star');

    S = E.createCity(5);
    const a = [], b = [];
    for (let i = 0; i < 250; i++) a.push(E.folk(S, i));
    S.t += 3;
    for (let i = 0; i < 250; i++) b.push(E.folk(S, i));
    const pavement = (p) => [p[0], p[1]].some((v) => Math.abs(Math.abs(v - Math.round(v)) - 0.22) < 1e-9);
    ok(a.concat(b).every((p) => pavement(p) && p[0] > -0.3 && p[0] < S.W - 0.7 && p[1] > -0.3 && p[1] < S.H - 0.7), 'people keep to the pavements inside the map');
    ok(a.filter((p, i) => String(p) !== String(b[i])).length > 240, 'and walk');
  }

  function testCourierCityPage() {
    head('Corner Courier: a city round is saved, loaded and finished (#2121)');
    const src = page(), E = load();
    const valid = (/\n  function validSave\(v\) \{\n[^]*?\n  \}\n/.exec(src) || [''])[0];
    ok(valid.length > 0, 'the page checks a save in one function');
    const check = (s) => vm.runInNewContext(valid + '\nvalidSave(v);', { E, TOWNS: E.LEVELS.length, v: { s: JSON.parse(JSON.stringify(s)) } });
    const a = E.createCity(3);
    for (let n = 0; n < 300; n++) { const m = E.think(a); if (m.turn >= 0) E.turn(a, m.turn); E.step(a, 0.05, m.brake); }
    const b = JSON.parse(JSON.stringify(a));
    ok(a.i > 0 && check(a), 'a city round half way through can be continued');
    drive(E, a); drive(E, b);
    ok(a.over && JSON.stringify(a) === JSON.stringify(b), 'and ends the same way as the one never stored');
    ok(check(E.create(9)), 'a town saved before the city still loads');
    const broken = E.createCity(1); delete broken.rival;
    ok(!check(broken), 'a city save with parts missing is dropped');

    const finish = (/\n  function finishCity\(\) \{\n[^]*?\n  function finish\(\) \{\n[^]*?\n  \}\n/.exec(src) || [''])[0];
    ok(finish.length > 0, 'the page ends a city round');
    const end = (S, progress) => {
      let result = null, again = null;
      const sb = {
        S, E, daily: null, TOWNS: E.LEVELS.length, progress,
        C: { t: (k) => k, num: String, shareHead: () => '', ui: { reduceMotion: () => true }, achievements: { unlock: () => {} } },
        ctx: { store: { set: () => {} }, clearSave: () => {}, finish: (o) => { result = o; } },
        start: (l, d, z) => { again = z; }, paintTown: () => {}, setTimeout: (f) => f()
      };
      vm.runInNewContext(finish + '\nfinish();', sb);
      if (result && result.onAgain) result.onAgain();
      return { r: result || {}, again };
    };
    const progress = { stars: { 1: 3 } };
    let out = end(drive(E, E.createCity(1)), progress);
    ok(out.r.won === true && out.again === 2 && progress.city && progress.city[1].stars === 3 && progress.city[1].score > 0 && progress.stars[1] === 3,
      'a won zone opens the next and keeps its stars and score beside the town stars');
    const lost = E.createCity(2);
    lost.over = true; lost.lost = 'time';
    out = end(lost, progress);
    ok(out.r.won === false && out.r.title === 'timeUpT' && out.again === 2 && !progress.city[2], 'a lost zone is tried again and records nothing');
  }

  function testCourierCityWaiting() {
    head('Corner Courier: a car held at a wall says how to go on, and a reload keeps the zone (#2121)');
    const src = page(), E = load();
    const fn = (name) => (new RegExp('\\n  function ' + name + '\\([^)]*\\) \\{\\n[^]*?\\n  \\}\\n').exec(src) || [''])[0];
    const say = fn('say');
    ok(say.length > 0, 'the page words its message in one function');
    const S = block(E, { y: 1 });
    const words = () => vm.runInNewContext(say + '\nsay();', { S, E, paused: false, started: true, errand: () => 'errand', C: { t: (k) => k } });
    E.turn(S, E.RIGHT);
    for (let n = 0; n < 200; n++) E.step(S, 0.05, S.x > 1.3);
    E.step(S, 1, false);
    ok(S.x === 2 && S.spd === 0 && !S.bumps, 'the brake holds the car at the wall after it is let go (' + S.x + ')');
    ok(words() === 'errand — goT', 'the message asks for a swipe (' + words() + ')');
    E.turn(S, E.UP);
    E.step(S, 0.3, false);
    ok(words() === 'errand', 'and drops the hint once the car moves (' + words() + ')');

    const start = fn('start');
    const load_ = (/\n  var saved = ctx\.loadSave\(\);\n[^]*?\n  \} else start\([^\n]*\n/.exec(src) || [''])[0];
    ok(start.length > 0 && load_.length > 0, 'the page starts and reloads a round');
    const progress = { stars: {} };
    const sb = () => ({
      E, progress, daily: null, dailyDate: null, S: null, TOWNS: E.LEVELS.length,
      ctx: { loadSave: () => null, store: { set: () => {} } }, validSave: () => false, opened: () => 2,
      shape: () => {}, hud: () => {}, draw: () => {}, save: () => {}, C: {}
    });
    // a finished or lost round clears the save, so the next visit has only what start() kept
    const reload = () => { const b = sb(); vm.runInNewContext(start + load_, b); return b.S; };
    vm.runInNewContext(start + '\nstart(0, null, 3);', sb());
    ok(reload().city === 3, 'a reload after a zone opens that zone');
    vm.runInNewContext(start + '\nstart(2, null);', sb());
    const town = reload();
    ok(!town.city && town.level === 2, 'and after a town, the town');
  }

  return { testCourierCityWaiting, testCourierCity, testCourierCityRules, testCourierCityPage, testCourierTraffic, testCourierKeys, testCourierReplay, testCourierLastFrame, testCourierTowns, testCourierDaily, testCourierRules, testCourierSave, testCourierPage };
};
