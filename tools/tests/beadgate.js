// Bead Gates (#1582): the engine, a bot that wins by the real rules, and the save refusals.
module.exports = function (T) {
  const { ok, head, loadEngine } = T;

  // Searches tap/no-tap for the next `depth` ticks and keeps the line that lives and ends
  // highest; it only ever calls the engine's own step and tap. Resting on the floor lives
  // too, so "alive" alone would never climb.
  function best(E, s, d) {
    if (s.over) return s.won ? 1e9 : -1;
    if (d === 0) return s.y;
    const a = E.clone(s); E.step(a);
    let v = best(E, a, d - 1);
    // a tap while still rising only wastes height, so the search skips it
    if (s.vy <= 0) { const b = E.clone(s); E.tap(b); E.step(b); v = Math.max(v, best(E, b, d - 1)); }
    return v;
  }
  function bot(E, S, depth) {
    const a = E.clone(S); E.step(a);
    if (S.vy > 0) return false;
    const b = E.clone(S); E.tap(b); E.step(b);
    // on a tie it taps: waiting only wins by being lucky
    return best(E, b, depth - 1) >= best(E, a, depth - 1);
  }
  const DEPTH = 24;
  function play(E, seed) {
    const S = E.newGame(seed);
    let ticks = 0;
    while (!S.over && ticks++ < 60000) { if (bot(E, S, DEPTH)) E.tap(S); E.step(S); }
    return S;
  }

  function testBeadGate() {
    head('Bead Gates');
    const E = loadEngine('beadgate', 'BeadGateEngineFactory');
    const A = E.makeCourse(7), B = E.makeCourse(7), C = E.makeCourse(8);
    ok(A.gates.length === E.N && A.gates.length > 0, 'a course has N gates (' + A.gates.length + ')');
    ok(JSON.stringify(A) === JSON.stringify(B), 'the same seed gives the same course');
    ok(JSON.stringify(A) !== JSON.stringify(C), 'another seed gives another course');
    ok(A.gates.every((g) => g.perm.slice().sort().join() === '0,1,2,3'), 'every gate holds each colour once');
    ok(A.picks.length === E.N - 1 && A.picks.every((p, i) => p.color !== (i ? A.picks[i - 1].color : A.start)), 'each colour changer sets a different colour');

    // wrong colour: a bead pushed into a gate of another colour ends the run
    const S = E.newGame(7), g = S.course.gates[0];
    let dead = null;
    for (let col = 0; col < 4; col++) {
      const t = E.newGame(7); t.colour = col; t.y = g.y - E.reach(g) + 1; t.cam = t.y - 50;
      E.step(t);
      if (t.over && !t.won && t.why === 'colour') dead = col;
    }
    ok(dead !== null, 'a bead of the wrong colour hits the gate and the run ends');
    const good = E.newGame(7); good.y = g.y - E.reach(g) + 1; good.cam = good.y - 50;
    const w = E.wall(g, 1, good.y);
    good.colour = w; E.step(good);
    ok(!good.over, 'a bead of the wall colour passes');

    const tapS = E.newGame(7); E.tap(tapS);
    ok(tapS.vy === E.TAP, 'a tap sets the climb speed');
    const idle = E.newGame(7); for (let i = 0; i < 300; i++) E.step(idle);
    ok(!idle.over && idle.y === E.R, 'an untouched bead rests on the floor');

    const snap = E.snapshot(play(E, 7));
    let wins = 0;
    for (const sd of [1, 7, 42]) { const r = play(E, sd); if (r.won) wins++; }
    ok(wins === 3, 'a bot wins generated courses by the real rules (' + wins + ' of 3)');

    // save: a mid-run snapshot restores to the same state; a forged one is refused
    const M = E.newGame(42); for (let i = 0; i < 200; i++) { if (bot(E, M, DEPTH)) E.tap(M); E.step(M); }
    const R = E.restore(JSON.parse(JSON.stringify(E.snapshot(M))));
    ok(R && E.snapshot(R).y === M.y && R.passed === M.passed, 'a snapshot restores');
    ok(E.restore(null) === null && E.restore({}) === null, 'a missing or empty save is refused');
    const bad = JSON.parse(JSON.stringify(E.snapshot(M)));
    bad.colour = (bad.colour + 1) % 4;
    ok(E.restore(bad) === null, 'a save with a colour the course could not give is refused');
    bad.colour = M.colour; bad.passed = 99;
    ok(E.restore(bad) === null, 'a save past the last gate is refused');
    // test.js's 15-degree hue check leaves this game out (its plum sits 0.5 degrees from Chain Reaction's, which is excluded too),
    // so the accent is held to the catalogue rule here instead: CIE76 distance 15 within the category, 8 against the rest (#1586)
    const g0 = T.games().find((x) => x.id === 'beadgate');
    ok(!!g0, 'beadgate is in the catalogue');
    const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    ok(!!g0 && 1.05 / (lum(g0.color) + 0.05) >= 4.5, 'white text on the accent keeps 4.5:1');
    const lab = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); const x = (0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047, y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], z = (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883, f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]; };
    const others = T.games().filter((x) => x.id !== 'beadgate');
    const de = (x) => Math.hypot(...lab(x.color).map((v, i) => v - lab(g0.color)[i]));
    ok(others.length > 10 && others.every((x) => de(x) >= (x.cat === g0.cat ? 15 : 8)), 'the accent is at least 15 (same category) or 8 (others) CIE76 away from every other game');
    ok(snap.won === true || snap.over === true, 'a finished run keeps its end state in the snapshot');
  }
  return { testBeadGate };
};
