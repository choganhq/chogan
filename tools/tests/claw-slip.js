'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  // #1302: a held toy slips at a speed set by how far off its middle the claw closed, so a
  // grip near the middle reaches the chute and a looser one only from near it; and a toy
  // that leaves the claw is seen to fall, into the chute or back to the floor
  function testClawSlip() {
    head('Grabber slip and fall (#1302)');
    const t0 = Date.now();
    const E = loadEngine('claw', 'ClawEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/claw/index.html'), 'utf8');

    // a grab at q times the grip tolerance, aimed where the toy will be when the claw lands
    function grab(B, id, q) {
      const Rd = E.round(B), t = Rd.toys.find((o) => o.id === id);
      Rd.cx = E.lead(Rd, t, Rd.clock) + q * E.tolA(t);
      const A = E.drop(Rd), ss = [];
      let n = 0, slipAt = -1, guard = 0;
      while (!A.done && guard++ < 5000) {
        const ev = E.step(Rd, A);
        // count only the lift and the carry, where a toy slides; the claw closing does not
        if (A.held && (A.phase === 'up' || A.phase === 'carry')) { n++; ss.push(A.s); }
        if (slipAt < 0 && ev.some((e) => e[0] === 'slip' && e[1] === id && !e[2])) slipAt = n;
      }
      return { got: Rd.got.includes(id), slipAt, ss, Rd, t };
    }
    const B1 = E.level(1), byX = B1.toys.slice().sort((a, b) => a.x - b.x), nearT = byX[0], farT = byX[byX.length - 1];
    ok(nearT.k === farT.k && farT.x - nearT.x > 40, 'level 1 has the same kind of toy near the chute and at the far end (' + nearT.k + ' at ' + nearT.x.toFixed(0) + ' and ' + farT.x.toFixed(0) + ')');
    // the old rule let a loose grip go at the same point of the trip wherever the toy lay
    const nearLoose = grab(B1, nearT.id, 1.4), farLoose = grab(B1, farT.id, 1.4);
    ok(nearLoose.got && !farLoose.got && farLoose.slipAt > 0, 'the same loose grip (1.4 × the tolerance) reaches the chute from near it and slips from the far end');
    const farFirmish = grab(B1, farT.id, 0.9), farGood = grab(B1, farT.id, 0.6);
    ok(!farFirmish.got && farGood.got, 'from the far end even a grip inside the tolerance slips if it is not near the middle (0.9 slips, 0.6 holds)');
    // speed of the slip: proportional to the offset, so twice as far off holds half as long
    const a = grab(B1, farT.id, 1.6), b = grab(B1, farT.id, 1.2);
    const ra = b.slipAt / a.slipAt;
    ok(a.slipAt > 0 && b.slipAt > 0 && Math.abs(ra - 1.6 / 1.2) < 0.05 && Math.abs(a.slipAt - E.holdSteps(1.6)) <= 1, 'the time a grip holds goes as 1 / offset (' + a.slipAt + ' and ' + b.slipAt + ' steps, ratio ' + ra.toFixed(2) + ')');
    ok(a.ss.length > 10 && a.ss.every((s, i) => i === 0 || s >= a.ss[i - 1]) && a.ss[0] < 0.1 && a.ss[a.ss.length - 1] > 0.9, 'a slipping toy slides out step by step, so the page can draw it going (A.s from ' + (a.ss[0] || 0).toFixed(2) + ' to ' + (a.ss[a.ss.length - 1] || 0).toFixed(2) + ')');
    const dead = grab(B1, farT.id, 0);
    ok(dead.got && dead.ss.every((s) => s === 0), 'dead centre never slides at all');

    // near the middle always reaches the chute: every toy of every machine and of a run of
    // daily boards, aimed true, with a grip of 0.7 × the tolerance
    let toys = 0, held = 0;
    const boards = [];
    for (let L = 1; L <= E.LEVELS; L++) boards.push(E.level(L));
    for (let s = 0; s < 8; s++) boards.push(E.daily(20261129 + s * 7919));
    for (const B of boards) for (const t of B.toys) { toys++; if (grab(B, t.id, 0.7).got) held++; }
    ok(toys > 60 && held === toys, 'a grip within 0.7 × the tolerance reaches the chute from anywhere (' + held + ' of ' + toys + ' toys on ' + boards.length + ' boards)');

    // where the toy leaves the claw travels with the event, for the page's fall
    const evs = (() => { const Rd = E.round(B1), t = Rd.toys.find((o) => o.id === farT.id); Rd.cx = t.x + 1.5 * E.tolA(t); return E.finishDrop(Rd, E.drop(Rd)); })();
    const sl = evs.find((e) => e[0] === 'slip');
    ok(!!sl && sl.length === 5 && sl[4] > E.TOP && sl[4] < E.FLOOR && sl[3] > B1.P.chute && sl[3] < farT.x + farT.r, 'a slip says where the toy left the claw (' + (sl && sl.length === 5 ? sl[3].toFixed(1) + ', ' + sl[4].toFixed(1) : 'no point') + ')');
    const dv = (() => { const Rd = E.round(B1), t = Rd.toys.find((o) => o.id === nearT.id); Rd.cx = t.x; return E.finishDrop(Rd, E.drop(Rd)).find((e) => e[0] === 'deliver'); })();
    ok(!!dv && dv.length === 5 && dv[4] > E.TOP && dv[4] < E.FLOOR, 'a delivery says where the toy left the claw');

    // the fall itself: from rest, faster every moment, and it stops where it lands
    const hasFall = typeof E.fall === 'function' && typeof E.fallTime === 'function';
    ok(hasFall, 'the engine gives the page a fall to draw (E.fall, E.fallTime)');
    if (hasFall) {
      const f = (s) => E.fall(20, 120, s).y;
      const steps = [0, 0.1, 0.2, 0.3].map(f);
      ok(steps[0] === 20 && steps[2] - steps[1] > steps[1] - steps[0] && steps[3] - steps[2] > steps[2] - steps[1] && E.fall(20, 120, 5).done && E.fall(20, 120, 5).y === 120 && !E.fall(20, 120, 0.1).done, 'a dropped toy falls from rest, faster and faster, and stops where it lands (' + steps.map((v) => v.toFixed(1)).join(', ') + ')');
      const ft = E.fallTime(E.TOP + E.PRONG, E.FLOOR - 3);
      ok(ft > 0.4 && ft < 1.2, 'a fall from the top takes a moment to see (' + ft.toFixed(2) + ' s)');
    }

    // the page draws both falls with the engine's fall, hides a toy while it falls back to the
    // floor, and lands it at once with reduced motion
    ok(/function dropped\(id, x, y\)/.test(html) && /dropped\(e\[1\], e\[3\], e\[4\]\)/.test(html) && /delivered\(e\[1\], e\[2\], e\[3\], e\[4\]\)/.test(html), 'the page takes slip and delivery points from the events');
    ok((html.match(/E\.fall\(f\.y, land, f\.t\)/g) || []).length === 2 && /if \(!falling\[to\.id\]\) drawToy/.test(html) && /E\.heldPos\(Rd, A\)/.test(html), 'falls are drawn and timed with E.fall, a falling toy is not also drawn on the floor, and a held toy is drawn sliding');
    // the engine's helpers are private to it: the first draft of the chute fall called clamp()
    // from the page and threw on every frame of a delivery (seen only in Playwright)
    const page = html.slice(html.indexOf('/* ==== ENGINE END ==== */'));
    const priv = ['clamp', 'rng', 'tolA', 'lead'].filter((f) => new RegExp('[^.\\w]' + f + '\\(').test(page) && !new RegExp('function ' + f + '\\(').test(page));
    ok(page.length > 1000 && priv.length === 0, 'the page calls no engine-private helper (' + (priv.join(', ') || 'none') + ')');
    ok(/if \(!t \|\| C\.ui\.reduceMotion\(\)\)/.test(html) && /if \(!C\.ui\.reduceMotion\(\)\) falls\.push/.test(html), 'with reduced motion a toy lands at once');

    // saves: a round under the old rule would replay with catches the player never saw
    const R = E.round(E.level(3)); E.finishDrop(R, E.drop(R));
    const snap = JSON.parse(JSON.stringify(E.snapshot(R)));
    ok(snap.v === 3 && !!E.restore(snap) && E.restore(Object.assign({}, snap, { v: 2 })) === null, 'saves are version 3 and a version 2 round is refused');

    // the help and the tutorial tell the new rule in every language
    const blockOf = (l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return m ? m[1] : ''; };
    const en = blockOf('en');
    ok(/the sooner the toy slides out/.test(en) && /near the chute/.test(en) && !/slips on the way/.test(html), 'the English help says the slip depends on the offset and the distance, and no language keeps the old line');
    const both = LOCALE_CODES.filter((l) => { const s = blockOf(l), r = (s.match(/cwRules: '([^']*)'/) || [])[1] || '', u = (s.match(/cwTutText2: '([^']*)'/) || [])[1] || ''; return r.length > 200 && u.length > 30; });
    ok(both.length === LOCALE_CODES.length, 'help and tutorial text exist in all ' + LOCALE_CODES.length + ' languages');

    // the daily board stays winnable and not trivial under the new rule, over many days:
    // perfect timing gets three stars, a player off by up to AIM frames clears the median,
    // random presses almost never get three stars, and no single fixed hold does
    const days = [];
    for (let s = 0; s < 6; s++) {
      const B = E.daily(20261201 + s * 104729), th = E.thresholds(B);
      const perfect = E.play(B, E.skilled(1, 0)).score;
      let rn3 = 0, fix = 0;
      for (let i = 0; i < 40; i++) if (E.play(B, E.randomPlayer(7000 + i)).score >= th[2]) rn3++;
      for (let h = 1; h <= E.maxHold(B); h += 3) fix = Math.max(fix, E.play(B, E.fixedPlayer(h)).score);
      days.push({ th, perfect, rn3: rn3 / 40, fix });
    }
    ok(days.length === 6 && days.every((d) => d.perfect >= d.th[2]), 'perfect timing earns three stars on every daily board tried (' + days.map((d) => d.perfect + '≥' + d.th[2]).join(', ') + ')');
    ok(days.every((d) => d.rn3 <= 0.1) && days.reduce((s, d) => s + d.rn3, 0) / days.length <= 0.04, 'random drops rarely get three stars on a daily board (' + days.map((d) => Math.round(d.rn3 * 100) + '%').join(', ') + ')');
    ok(days.every((d) => d.fix < d.th[2]), 'no fixed hold gets three stars on a daily board (' + days.map((d) => d.fix + '<' + d.th[2]).join(', ') + ')');

    const ms = Date.now() - t0;
    ok(ms < 8000, 'the Grabber slip tests finish in under 8 s (' + ms + ' ms)');
  }
  return { testClawSlip };
};
