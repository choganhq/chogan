'use strict';
// #1882: what Critter Hop gained after its first three waves: waves 4 and 5, terrain vehicles (a spring end, a flat
// deck and spiked sides), shields and revives found on the high tiers, a heart back for every cleared wave, a respawn
// on the nearest safe ledge, and two players on one screen. Each rule is also run against a deliberately broken copy
// of the engine so it is proved able to fail. The old engine fails these checks: it has three waves, no vehicles, no
// second player and puts a hurt hero back on its last standing spot.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, os, spawnSync, ROOT, vm } = T;
  const file = path.join(ROOT, 'www/games/critterhop/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('critterhop', 'CritterHopEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, () => to) + ';this.E=CritterHopEngineFactory();', sb);
    return sb.E;
  }
  const has = (v) => typeof v === 'object' && v !== null;
  // a state with no critter alive on the field, so only the rule under test can hurt the hero (left stays above zero)
  function quiet(En, n, two, carry) {
    const S = En.newState(n, two, carry); S.al = S.al.map(() => 0); S.left = 1; S.inv = 0; if (S.q) S.q.inv = 0; return S;
  }
  function drop(S, P, x, y) { P.x = x; P.y = y; P.vx = 0; P.vy = 80; P.stand = false; P.inv = 0; }
  const veh = (En, n, k) => En.level(n).veh.find((v) => v.k === k);

  function testCritterHopVehicles() {
    head('Critter Hop: terrain vehicles');
    ok(E.WAVES === 5, 'five waves');
    ok(E.level(1).veh.length >= 1 && E.level(2).veh.length >= 1 && E.level(3).veh.length >= 1 && E.level(4).veh.length >= 2 && E.level(5).veh.length >= 3, 'every wave carries vehicles and the later ones more');
    const kinds = new Set([1, 2, 3, 4, 5].flatMap((n) => E.level(n).veh.map((v) => v.k)));
    ok(eq([...kinds].sort(), ['cliffs', 'hills', 'water']), 'three kinds of terrain vehicle: hills, cliffs and water');
    const all = [1, 2, 3, 4, 5].every((n) => E.level(n).veh.every((v, i) => {
      const Lv = E.level(n);
      return Lv.pads.some((p) => p.veh === i && !p.k) && Lv.ledges.some((l) => l.veh === i && l.y === v.y - v.h && l.x1 === v.x1 && l.x0 === v.x0 + E.SPW) && v.x1 - v.x0 > E.SPW + 10;
    }));
    ok(all, 'each vehicle is a spring pad at one end and a flat deck for the rest');

    const v = veh(E, 2, 'cliffs'), top = v.y - v.h, deckX = (v.x0 + E.SPW + v.x1) / 2, sprX = v.x0 + E.SPW / 2;
    // the deck bounces like the spring end: no points, the chain kept, no heart lost
    const D = quiet(E, 2); drop(D, D, deckX, top - 1); D.chain = 4; D.score = 40;
    const de = E.step(D, 0), dEv = de.find((e) => e.e === 'spring');
    ok(!!dEv && !D.stand && D.vy < 0 && D.chain === 4 && D.score === 40 && D.pops === 0 && D.hp === E.MAXHP && !de.some((e) => e.e === 'land' || e.e === 'chainend' || e.e === 'hurt'), 'a hero coming down on the deck is bounced, earns nothing and keeps the chain');
    let dApex = D.y; for (let i = 0; i < 300 && D.vy < 0; i++) { E.step(D, 0); dApex = Math.min(dApex, D.y); }
    ok(Math.abs(dApex - (top - 140)) < 8 && D.chain === 4 && D.hp === E.MAXHP, 'as high as the spring end throws (apex ' + dApex.toFixed(0) + ')');
    const flat = broken("} else if (best.kind === 'l' && Lv.ledges[best.i].veh !== undefined) {", '} else if (false) {');
    const F = quiet(flat, 2); drop(F, F, deckX, top - 1); F.chain = 4; flat.step(F, 0);
    ok(F.chain === 0 && F.stand, 'a deck that did not bounce would end the chain (so the deck check can fail)');
    // the spring end throws high and keeps the chain
    const Sp = quiet(E, 2); drop(Sp, Sp, sprX, top - 1); Sp.chain = 4;
    const se = E.step(Sp, 0); let apex = Sp.y; for (let i = 0; i < 300 && Sp.vy < 0; i++) { E.step(Sp, 0); apex = Math.min(apex, Sp.y); }
    const padY = top + E.SPRING_H;
    ok(se.some((e) => e.e === 'spring') && Math.abs(apex - (padY - 140)) < 8 && Sp.chain === 4 && Sp.hp === E.MAXHP, 'the spring end throws the hero as a spring pad does and keeps the chain (apex ' + apex.toFixed(0) + ')');
    // the sides are spiked
    const v4 = veh(E, 4, 'hills'), Sd = quiet(E, 4); Sd.x = v4.x1 + 2; Sd.y = E.GROUND; Sd.stand = true;
    const sde = E.step(Sd, 0);
    ok(sde.some((e) => e.e === 'spiked') && sde.some((e) => e.e === 'hurt') && Sd.hp === E.MAXHP - 1, 'touching the right side costs a heart');
    const Sl = quiet(E, 2); Sl.x = v.x0 - 2; Sl.y = E.GROUND; Sl.stand = true;
    ok(E.step(Sl, 0).some((e) => e.e === 'spiked') && Sl.hp === E.MAXHP - 1, 'and so does the left side');
    const Wk = quiet(E, 4); Wk.x = v4.x1 + 30; Wk.y = E.GROUND; Wk.stand = true; let spiked = false;
    for (let i = 0; i < 90 && !spiked; i++) { if (E.step(Wk, -1).some((e) => e.e === 'spiked')) spiked = true; if (Wk.hp < E.MAXHP) break; }
    ok(spiked && Wk.hp === E.MAXHP - 1, 'walking into the side from the ground hurts');
    // the hazard does not exist above the deck
    const Jm = quiet(E, 2); drop(Jm, Jm, deckX, top - 60); let h = false;
    for (let i = 0; i < 100; i++) if (E.step(Jm, 0).some((e) => e.e === 'hurt')) h = true;
    ok(!h && Jm.hp === E.MAXHP, 'a hero dropping from above is never hurt by the sides');

    // the checks above fail on a broken engine
    const nospike = broken("ev.push({ e: 'spiked', i: i }); hurt(S, P, ev); return;", '');
    const N1 = quiet(nospike, 2); N1.x = v.x1 + 2; N1.y = nospike.GROUND; N1.stand = true;
    ok(!nospike.step(N1, 0).some((e) => e.e === 'spiked') && N1.hp === nospike.MAXHP, 'without the spiked sides a vehicle would be harmless (so the side check can fail)');
    const nodeck = broken('o.ledges.push({ x0: v.x0 + SPW, x1: v.x1, y: top, veh: i });', '');
    const N2 = quiet(nodeck, 2); drop(N2, N2, deckX, top - 1); for (let i = 0; i < 20; i++) nodeck.step(N2, 0);
    ok(N2.y > top + 3, 'without the deck the hero would fall through the vehicle (so the deck check can fail)');
    const nospring = broken('o.pads.push({ x: v.x0 + SPW / 2, y: top + SPRING_H, k: 0, hw: SPW / 2, veh: i });', '');
    const N3 = quiet(nospring, 2); drop(N3, N3, sprX, top - 1);
    ok(!nospring.step(N3, 0).some((e) => e.e === 'spring'), 'without the spring end the pad would not throw (so the spring check can fail)');
  }

  function testCritterHopProgressMigration() {
    head('Critter Hop: progress saved before the wave reorder is remapped once');
    const eq2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const M = (p, st) => E.migrateProgress(p, st);
    // old order: 1 hills, 2 pond, 3 everything. New: 1 hills, 3 pond, 5 everything, 2 and 4 are new.
    let r = M({ done: 0 }, {});
    ok(eq2(r.progress, { done: 0, v: 2 }) && eq2(r.stars, {}) && r.changed, 'nothing cleared stays nothing cleared');
    r = M({ done: 1 }, { 1: 3 });
    ok(r.progress.done === 1 && eq2(r.stars, { 1: 3 }), 'hills cleared: wave 1 stays cleared with its stars');
    r = M({ done: 2 }, { 1: 3, 2: 2 });
    ok(r.progress.done === 1 && eq2(r.stars, { 1: 3, 3: 2 }), 'hills and pool cleared: done is 1 (the new wave 2 is open) and the pool stars move to wave 3');
    r = M({ done: 3 }, { 1: 1, 2: 2, 3: 3 });
    ok(r.progress.done === 1 && eq2(r.stars, { 1: 1, 3: 2, 5: 3 }) && E.openLevels(r.progress).length === 2, 'all three cleared: stars move to waves 1, 3 and 5, the new waves stay to be played');
    r = M(null, null);
    ok(r.progress.done === 0 && eq2(r.stars, {}), 'no saved progress is fine');
    r = M({ done: 2 }, { 1: 3, 2: 9, 4: 3, x: 1 });
    ok(eq2(r.stars, { 1: 3 }), 'junk stars are dropped');
    // once only
    const once = M({ done: 2 }, { 1: 3, 2: 2 }), twice = M(once.progress, once.stars);
    ok(!twice.changed && eq2(twice.progress, once.progress) && eq2(twice.stars, once.stars), 'a second load changes nothing');
    const later = M({ done: 4, v: 2 }, { 1: 3, 4: 2 });
    ok(!later.changed && later.progress.done === 4 && eq2(later.stars, { 1: 3, 4: 2 }), 'progress already in the new order is left alone');
    ok(E.PROG_V === 2 && E.recordWin(once.progress, 2).done === 2, 'the next win is recorded on top');
    // the page does it on load and saves it
    const m2 = broken('var PROG_V = 2,', 'var PROG_V = 1,');
    ok(m2.migrateProgress({ done: 2, v: 2 }, {}).changed === true, 'a wrong version flag would remap again (so the once-only check can fail)');
  }

  function testCritterHopItems() {
    head('Critter Hop: shields, revives, a heart for a cleared wave and the respawn');
    // where they lie
    const lv = [1, 2, 3, 4, 5].map((n) => E.level(n));
    ok(lv[0].pickups.length === 0 && lv[1].pickups.length === 0 && lv.slice(2).every((q) => q.pickups.length >= 1), 'shields and revives come with the later waves');
    ok(lv.every((q) => q.pickups.every((p) => E.supported(q, p.x, p.y) && p.y <= 160)), 'every one lies on a high tier a hero can stand on');
    ok(lv.some((q) => q.pickups.some((p) => p.k === 'sh')) && lv.some((q) => q.pickups.some((p) => p.k === 'rv')), 'both a shield and a revive can be found');
    const shieldAt = (n) => E.level(n).pickups.findIndex((p) => p.k === 'sh'), reviveAt = (n) => E.level(n).pickups.findIndex((p) => p.k === 'rv');
    const take = (En, S, P, n, i) => { const p = En.level(n).pickups[i]; P.x = p.x; P.y = p.y; P.stand = false; P.vy = 0; return En.step(S, 0); };

    // a shield takes one loss and does not stack
    const sI = shieldAt(3), A = quiet(E, 3), pit = E.level(3).pits[0];
    let ev = take(E, A, A, 3, sI);
    ok(sI >= 0 && ev.some((e) => e.e === 'shieldup') && A.shield === 1 && A.pt[sI] === 1, 'a shield is picked up from the world');
    const B = quiet(E, 3); B.shield = 1; ev = take(E, B, B, 3, sI);
    ok(B.shield === 1 && B.score === 25 && !ev.some((e) => e.e === 'shieldup'), 'a second shield does not stack: it is worth points');
    A.x = (pit.x0 + pit.x1) / 2; A.y = E.DEEP + 1; A.vy = 50; A.stand = false; A.chain = 3;
    ev = E.step(A, 0);
    ok(ev.some((e) => e.e === 'shield') && !ev.some((e) => e.e === 'hurt') && A.shield === 0 && A.hp === E.MAXHP && A.lost === 0 && A.stand && E.supported(E.level(3), A.x, A.y), 'a shield absorbs one loss, costs no heart and puts the hero back on a ledge');
    A.x = (pit.x0 + pit.x1) / 2; A.y = E.DEEP + 1; A.vy = 50; A.stand = false; A.inv = 0;
    ok(E.step(A, 0).some((e) => e.e === 'hurt') && A.hp === E.MAXHP - 1, 'the next loss costs a heart');

    // a revive stands in for the last heart, and several can be held
    const rI = reviveAt(4), R = quiet(E, 4); R.hp = 1; R.rev = 2;
    R.x = 100; R.y = E.DEEP + 1; R.stand = false; R.vy = 50;
    // wave 4 has no pit: lose the heart to a critter-free side hit instead, on a vehicle
    const vv = veh(E, 4, 'hills'); R.x = vv.x1 + 2; R.y = E.GROUND; R.stand = true; R.vy = 0;
    ev = E.step(R, 0);
    ok(ev.some((e) => e.e === 'hurt') && ev.some((e) => e.e === 'revive') && !R.out && !R.dead && R.hp === 1 && R.rev === 1 && R.lost === 1, 'at zero hearts a revive is used up and the hero goes on with one heart');
    const R2 = quiet(E, 4); R2.hp = 3; R2.rev = 1; R2.x = vv.x1 + 2; R2.y = E.GROUND; R2.stand = true; E.step(R2, 0);
    ok(R2.hp === 2 && R2.rev === 1, 'a revive is kept while hearts remain');
    const R3 = quiet(E, 4); R3.hp = 1; R3.rev = 1; R3.shield = 1; R3.x = vv.x1 + 2; R3.y = E.GROUND; R3.stand = true; E.step(R3, 0);
    ok(R3.shield === 0 && R3.rev === 1 && R3.hp === 1, 'a shield is spent before a revive');
    const R4 = quiet(E, 4); R4.hp = 1; R4.x = vv.x1 + 2; R4.y = E.GROUND; R4.stand = true; ev = E.step(R4, 0);
    ok(R4.out === 1 && R4.dead && ev.some((e) => e.e === 'dead') && R4.hp === 0, 'with no revive the last heart ends the wave');
    const Q = quiet(E, 4); ok(take(E, Q, Q, 4, rI).some((e) => e.e === 'reviveup') && Q.rev === 1, 'a revive is picked up from the world');
    const Q2 = quiet(E, 4); Q2.rev = 2; Q2.pt = Q2.pt.map(() => 0); take(E, Q2, Q2, 4, rI);
    ok(Q2.rev === 3 && E.MAXREV >= 3, 'several revives can be held');
    const Q3 = quiet(E, 4); Q3.rev = E.MAXREV; ev = take(E, Q3, Q3, 4, rI);
    ok(Q3.rev === E.MAXREV && Q3.score === 25, 'past the limit a revive is worth points');

    // a cleared wave gives a heart back
    const W1 = above(E, 1, 0); W1.al = W1.al.map((x, i) => (i === 0 ? 1 : 0)); W1.left = 1; W1.hp = 1;
    ev = E.step(W1, 0);
    ok(W1.won && ev.some((e) => e.e === 'win') && W1.hp === 2, 'clearing a wave gives one heart back');
    const W2 = above(E, 1, 0); W2.al = W2.al.map((x, i) => (i === 0 ? 1 : 0)); W2.left = 1; E.step(W2, 0);
    ok(W2.won && W2.hp === E.MAXHP, 'and never more than the full three');

    // the respawn is the nearest safe ledge
    const H = quiet(E, 1); H.sx = 400; H.sy = E.GROUND; H.x = 250; H.y = 105; H.stand = true; H.chain = 4;
    ev = []; { const Lv = E.level(1); const hit = E.respawn; hit(H, H); }
    ok(H.stand && E.supported(E.level(1), H.x, H.y) && H.y === 105 && Math.abs(H.x - 250) <= 40 && H.inv > 1, 'a hero hurt high up comes back on the nearest ledge, not on its last standing spot (' + H.x.toFixed(0) + ',' + H.y + ')');
    const Wt = quiet(E, 3); const px = (pit.x0 + pit.x1) / 2; Wt.x = px; Wt.y = E.DEEP + 1; Wt.stand = false; Wt.vy = 50; Wt.chain = 4;
    E.step(Wt, 0);
    ok(Wt.stand && E.supported(E.level(3), Wt.x, Wt.y) && Math.abs(Wt.x - px) <= 70 && Wt.chain === 4, 'a hero that fell in the water comes back close to the pit and keeps its chain (' + Wt.x.toFixed(0) + ',' + Wt.y + ')');
    // wherever a hero is hurt, in any wave, any moment, it comes back where it can stand and is not hurt at once
    let runs = 0, bad = 0;
    for (let n = 1; n <= E.WAVES; n++) {
      const Lv = E.level(n), ys = [E.GROUND, E.DEEP + 1].concat(Lv.ledges.map((l) => l.y));
      for (const t of [0, 137, 555, 1234]) for (let x = 20; x <= 460; x += 20) for (const y of ys) {
        const S = quiet(E, n); S.al = S.al.map(() => 1); S.tick = t; S.x = x; S.y = y;
        E.respawn(S, S); runs++;
        let okSpot = E.supported(Lv, S.x, S.y) && !(S.y === E.GROUND && E.inPit(Lv, S.x)) && S.stand;
        for (const v of Lv.veh) if (S.x > v.x0 - E.PW - 3 && S.x < v.x1 + E.PW + 3 && S.y > v.y - v.h + 3 && S.y - E.PH < v.y - 1) okSpot = false;
        for (let i = 0; i < Lv.critters.length; i++) {
          const c = Lv.critters[i], cx = E.critX(c, t);
          if (Math.abs(S.x - cx) < E.chw(c) + E.PW + 8 && S.y > c.y - E.chh(c) - 1 && S.y - E.PH < c.y + 1) okSpot = false;
        }
        if (!okSpot) bad++;
      }
    }
    ok(runs > 500 && bad === 0, 'after a respawn the hero stands on a surface, outside the water, the spikes and every critter (' + runs + ' spots tried, ' + bad + ' bad)');

    // mutations
    const noshield = broken('if (P.shield) { P.shield = 0; ev.push({ e: \'shield\', p: P.n }); respawn(S, P); return; }', '');
    const M1 = quiet(noshield, 3); M1.shield = 1; M1.x = (pit.x0 + pit.x1) / 2; M1.y = noshield.DEEP + 1; M1.stand = false; M1.vy = 50;
    noshield.step(M1, 0);
    ok(M1.hp === noshield.MAXHP - 1, 'without the shield rule a shielded hero would still pay a heart (so the shield check can fail)');
    const norev = broken('if (P.rev > 0) { P.rev--; P.hp = 1; ev.push({ e: \'revive\', p: P.n }); respawn(S, P); return; }', '');
    const M2 = quiet(norev, 4); M2.hp = 1; M2.rev = 2; M2.x = vv.x1 + 2; M2.y = norev.GROUND; M2.stand = true; norev.step(M2, 0);
    ok(M2.dead && M2.rev === 2, 'without the revive rule the last heart would end the wave (so the revive check can fail)');
    const nobonus = broken('for (var i = 0; i < ps.length; i++) { if (ps[i].out) { ps[i].out = 0; ps[i].hp = 1; } else if (ps[i].hp < MAXHP) ps[i].hp++; }', '');
    const M3 = above(nobonus, 1, 0); M3.al = M3.al.map((x, i) => (i === 0 ? 1 : 0)); M3.left = 1; M3.hp = 1; nobonus.step(M3, 0);
    ok(M3.won && M3.hp === 1, 'without the clear bonus no heart comes back (so the heart check can fail)');
    const stack = broken("if (P.shield) { P.score += 25; ev.push({ e: 'heartbonus', p: P.n }); } else { P.shield = 1;", 'if (false) { } else { P.shield = 2;');
    const M4 = quiet(stack, 3); M4.shield = 1; take(stack, M4, M4, 3, sI);
    ok(M4.shield === 2, 'a shield that stacked would show as two (so the stacking check can fail)');
    const farspot = broken('P.x = best.x; P.y = best.y;', 'P.x = P.sx; P.y = P.sy;');
    const M5 = quiet(farspot, 1); M5.sx = 400; M5.sy = farspot.GROUND; M5.x = 250; M5.y = 105; farspot.respawn(M5, M5);
    ok(M5.y !== 105, 'putting the hero back on its last standing spot is not the nearest ledge (so the respawn check can fail)');
  }

  function above(En, n, i) {
    const S = En.newState(n), c = En.level(n).critters[i];
    S.inv = 0; S.stand = false; S.tick = 100;
    S.x = En.critX(c, S.tick + 1); S.y = c.y - En.chh(c) - 2; S.vy = 120; S.vx = 0;
    return S;
  }

  function testCritterHopTwoPlayers() {
    head('Critter Hop: two players on one screen');
    const S = E.newState(1, true);
    ok(has(S.q) && S.q.n === 1 && S.q !== S && S.q.hp === E.MAXHP && S.q.rev === 0 && S.q.shield === 0 && S.q.x !== S.x && E.supported(E.level(1), S.q.x, S.q.y), 'a second hero stands beside the first with its own hearts and nothing held');
    ok(E.newState(1).q === null && E.players(E.newState(1)).length === 1 && E.players(S).length === 2, 'one player is still the default');
    for (let i = 0; i < 20; i++) E.step(S, 1, -1);
    ok(S.x > E.level(1).start[0] && S.q.x < E.level(1).start[0] + 24, 'each hero follows its own steering (' + S.x.toFixed(0) + ' and ' + S.q.x.toFixed(0) + ')');
    // a pop for the second hero is its own
    const P = E.newState(1, true), c = E.level(1).critters[0];
    P.tick = 100; P.inv = 0; P.q.inv = 0; P.q.stand = false; P.q.x = E.critX(c, 101); P.q.y = c.y - E.chh(c) - 2; P.q.vy = 120;
    const pe = E.step(P, 0, 0).find((e) => e.e === 'pop');
    ok(!!pe && pe.p === 1 && P.q.chain === 1 && P.q.score === 10 && P.q.pops === 1 && P.chain === 0 && P.score === 0 && E.totalScore(P) === 10, 'the pop, chain and score belong to the hero that made them');
    // hearts, shields and revives are separate
    const Q = quiet(E, 4, true); Q.q.rev = 2; Q.q.shield = 1;
    const vv = veh(E, 4, 'hills'); Q.x = vv.x1 + 2; Q.y = E.GROUND; Q.stand = true; Q.q.x = 20; Q.q.y = E.GROUND; Q.q.stand = true;
    E.step(Q, 0, 0);
    ok(Q.hp === E.MAXHP - 1 && Q.q.hp === E.MAXHP && Q.q.rev === 2 && Q.q.shield === 1 && Q.lost === 1 && Q.q.lost === 0, 'a hit on the first hero changes nothing of the second');
    const Q2 = quiet(E, 4, true); Q2.q.x = vv.x1 + 2; Q2.q.y = E.GROUND; Q2.q.stand = true; Q2.q.shield = 1; Q2.rev = 3;
    const e2 = E.step(Q2, 0, 0);
    ok(e2.some((e) => e.e === 'shield' && e.p === 1) && Q2.q.shield === 0 && Q2.q.hp === E.MAXHP && Q2.hp === E.MAXHP && Q2.rev === 3, 'a shield of the second hero takes the hit of the second hero only');
    // one out, then both out
    const O = quiet(E, 4, true); O.q.hp = 1; O.q.x = vv.x1 + 2; O.q.y = E.GROUND; O.q.stand = true; O.q.vx = 0;
    const oe = E.step(O, 0, 0);
    ok(O.q.out === 1 && O.q.hp === 0 && oe.some((e) => e.e === 'out' && e.p === 1) && !O.dead && !O.out, 'a hero with no hearts left sits out and the other plays on');
    const qx = O.q.x; for (let i = 0; i < 30; i++) E.step(O, 1, 1);
    ok(O.q.x === qx && O.x > E.level(4).start[0], 'the one who is out no longer moves');
    O.hp = 1; O.x = vv.x1 + 2; O.y = E.GROUND; O.stand = true; O.inv = 0;
    const de = E.step(O, 0, 0);
    ok(O.dead && de.some((e) => e.e === 'dead') && O.out === 1, 'when both are out the wave is lost');
    // clearing returns the one who was out with a heart
    const C = above(E, 1, 0); C.al = C.al.map((x, i) => (i === 0 ? 1 : 0)); C.left = 1; C.q = E.newState(1, true).q; C.q.out = 1; C.q.hp = 0; C.hp = 2;
    E.step(C, 0, 0);
    ok(C.won && C.q.out === 0 && C.q.hp === 1 && C.hp === 3, 'clearing the wave brings the hero who sat out back with one heart');
    ok(E.stars({ lost: 0, q: { lost: 0 } }) === 3 && E.stars({ lost: 1, q: { lost: 0 } }) === 2 && E.stars({ lost: 1, q: { lost: 1 } }) === 1, 'the stars count the hearts both heroes lost');

    // saves keep both heroes
    const T2 = E.newState(3, true); for (let i = 0; i < 40; i++) E.step(T2, 1, -1); T2.q.rev = 2; T2.shield = 1; T2.q.lost = 1; T2.q.score = 30;
    const o = JSON.parse(JSON.stringify(E.snapshot(T2))), R = E.restore(o);
    ok(!!R && has(R.q) && R.q.rev === 2 && R.shield === 1 && R.q.lost === 1 && R.q.score === 30 && R.q.stand && E.supported(E.level(3), R.q.x, R.q.y) && R.q.n === 1, 'a saved two-player wave comes back with both heroes and what they hold');
    const brk = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(brk((x) => { x.q.hp = 9; }) && brk((x) => { x.q.rev = 99; }) && brk((x) => { x.q.shield = 2; }) && brk((x) => { x.q.sx = 9999; }) && brk((x) => { x.q.n = 0; }) && brk((x) => { x.r = 1; }) && brk((x) => { x.pt = []; }), 'a damaged second hero, a wrong save revision or a lost pick-up list is refused');
    ok(brk((x) => { x.out = 1; x.hp = 0; x.q.out = 1; x.q.hp = 0; }), 'a save where both are out is refused');
    const solo = JSON.parse(JSON.stringify(E.snapshot(E.newState(1)))), sq = (f) => { const x = JSON.parse(JSON.stringify(solo)); f(x); return E.restore(x); };
    ok(E.restore(solo) !== null && E.restore(solo).q === null && sq((x) => { x.out = 1; x.hp = 0; }) === null, 'a one-player save stays one player and cannot be out');

    // the run carries hearts, shield and revives to the next wave
    const W = quiet(E, 4, true); W.hp = 2; W.shield = 1; W.rev = 2; W.q.hp = 3; W.q.rev = 1;
    const cr = E.carry(W);
    ok(eq(cr, { next: 5, hp: [2, 3], sh: [1, 0], rv: [2, 1] }) && eq(E.cleanCarry(JSON.parse(JSON.stringify(cr))), cr), 'what a hero holds is carried to the next wave');
    const N = E.newState(5, true, cr);
    ok(N.hp === 2 && N.shield === 1 && N.rev === 2 && N.q.hp === 3 && N.q.rev === 1, 'and the next wave starts with it');
    const N2 = E.newState(3, true, cr);
    ok(N2.hp === E.MAXHP && N2.shield === 0 && N2.rev === 0, 'a carry for another wave is ignored');
    const bad = [null, 'x', {}, { next: 1, hp: [3], sh: [0], rv: [0] }, { next: 6, hp: [3], sh: [0], rv: [0] }, { next: 3, hp: [0], sh: [0], rv: [0] }, { next: 3, hp: [4], sh: [0], rv: [0] }, { next: 3, hp: [3], sh: [2], rv: [0] }, { next: 3, hp: [3], sh: [0], rv: [99] }, { next: 3, hp: [3], sh: [0], rv: [-1] }, { next: 3, hp: [3.5], sh: [0], rv: [0] }];
    ok(bad.every((b) => E.cleanCarry(b) === null) && E.cleanCarry({ next: 3, hp: [2], sh: [1], rv: [1] }).hp[1] === E.MAXHP, 'a damaged carry is refused and a solo one fills in the second hero');
    const dead = quiet(E, 4); dead.hp = 0; dead.out = 1;
    ok(E.carry(dead).hp[0] === 1, 'a hero who ended a lost wave retries with one heart, never zero');

    // mutations
    const nopl = broken('if (S.q && !S.won && !S.dead) stepPlayer(S, S.q, dir2 || 0, ev);', '');
    const M = E.newState(1, true), M2 = nopl.newState(1, true); for (let i = 0; i < 20; i++) nopl.step(M2, 0, 1);
    ok(M2.q.x === M.q.x, 'without stepping the second hero it would stand still (so the steering check can fail)');
    const shared = broken('if (P.out) return;', 'if (P.out && P.n === 0) return;');
    const M3 = quiet(shared, 4, true); M3.q.out = 1; M3.q.hp = 0; M3.q.x = 50; for (let i = 0; i < 20; i++) shared.step(M3, 0, 1);
    ok(M3.q.x > 50, 'a hero who is out would move on if the rule were broken (so the sitting-out check can fail)');
    const nocarry = broken('for (var i = 0; i < ps.length; i++) { o.hp.push(Math.max(1, ps[i].hp)); o.sh.push(ps[i].shield); o.rv.push(ps[i].rev); }', '');
    ok(nocarry.carry(W).hp.length === 0 && E.carry(W).hp.length === 2, 'a carry that holds nothing would show as empty (so the carry check can fail)');
  }

  // The page is run for real: two players in headless Chrome. The seed sets the two-player key; the second row of
  // buttons is pressed with real mouse events and the first hero is steered by the page's own hook.
  async function testCritterHopTwoPage() {
    head('Critter Hop: two players in the real page');
    const http = require('http');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const chrome = ['google-chrome', 'chromium', 'chromium-browser'].map((c) => spawnSync('bash', ['-c', 'command -v ' + c], { encoding: 'utf8' }).stdout.trim()).find(Boolean);
    ok(!!chrome, 'Chrome is available');
    if (!chrome) return;
    const seed = `<!doctype html><meta charset="utf-8"><body><script>
localStorage.clear();
localStorage.setItem('chogan.app.welcomeSeen', 'true');
localStorage.setItem('chogan.critterhop.tutSeen', 'true');
localStorage.setItem('chogan.critterhop.two', 'true');
localStorage.setItem('chogan.app.settings', JSON.stringify({ lang: 'en', theme: 'light', sfx: false, music: false, haptics: false }));
location.replace('/games/critterhop/index.html');
</script>`;
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-two-root-'));
    for (const e of fs.readdirSync(path.join(ROOT, 'www'))) fs.symlinkSync(path.join(ROOT, 'www', e), path.join(root, e));
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/_seed.html') { res.setHeader('content-type', 'text/html'); res.end(seed); return; }
      const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
      res.end(fs.readFileSync(f));
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-two-'));
    const child = require('child_process').spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-component-update',
      '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let ws = null, out = null, err = null;
    try {
      const portFile = path.join(prof, 'DevToolsActivePort');
      for (let i = 0; i < 600 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
      if (!fs.existsSync(portFile)) throw new Error('Chrome did not open its debugging port');
      const dport = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const list = await (await fetch('http://127.0.0.1:' + dport + '/json/list')).json();
      ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      const pending = {}, errors = []; let id = 0;
      ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (pending[d.id]) { pending[d.id](d); return; }
        if (d.method === 'Runtime.exceptionThrown') errors.push('exception: ' + ((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description) || d.params.exceptionDetails.text));
        else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console.error: ' + d.params.args.map((a) => a.value || a.description).join(' '));
        else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && d.params.entry.source !== 'network') errors.push('log: ' + d.params.entry.text);
      };
      const send = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
      await send('Runtime.enable', {}); await send('Log.enable', {});
      await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/_seed.html' });
      for (let i = 0; i < 100 && !(await ev("location.pathname.indexOf('/games/critterhop/') === 0 && document.readyState === 'complete' && !!document.querySelector('.ct-canvas')")); i++) await sleep(100);
      await sleep(400);
      const READ = `(function () {
        var st = window.__critterhopState(), p2 = document.querySelectorAll('.ct-go--p2'), vis = !!p2.length && p2[0].getBoundingClientRect().width > 20 && !p2[0].closest('[hidden]');
        return { two: !!(st && st.q), p2: p2.length, vis: vis, x: st && st.x, qx: st && st.q && st.q.x, hearts: document.querySelectorAll('.ct-pill__value')[2].textContent, chain: document.querySelectorAll('.ct-pill__value')[3].textContent };
      })()`;
      const start = await ev(READ);
      const r = await ev(`(function () { var b = document.querySelectorAll('.ct-go--p2')[1].getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
      await sleep(500);
      const mid = await ev(READ);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
      await sleep(150);
      const still = await ev(READ); await sleep(300); const still2 = await ev(READ);
      // the hook steers both heroes
      const hook = await ev(`(function () { var a = window.__critterhopState(); var s = window.__critterhopTicks(1, 30, -1); return { dx: s.x - a.x, dq: s.q.x - a.q.x }; })()`);
      out = { start, mid, still, still2, hook, errors: errors.slice() };
    } catch (e) { err = String((e && e.message) || e); }
    finally {
      if (ws) ws.close();
      child.kill();
      await sleep(300);
      srv.close();
      fs.rmSync(prof, { recursive: true, force: true });
      fs.rmSync(root, { recursive: true, force: true });
    }
    ok(!err && !!out, 'two players were played in the page' + (err ? ': ' + err : ''));
    if (!out) return;
    ok(out.start && out.start.two && out.start.p2 === 2 && out.start.vis, 'the page opens with two players and a second row of buttons (' + JSON.stringify(out.start) + ')');
    ok(out.start && /\n/.test(out.start.hearts) && /\n/.test(out.start.chain), 'hearts and chain show a line for each hero (' + JSON.stringify(out.start && out.start.hearts) + ')');
    ok(out.mid && out.start && out.mid.qx > out.start.qx + 10 && Math.abs(out.mid.x - out.start.x) < 1, 'pressing the second hero\'s right button moves the second hero and not the first (' + JSON.stringify([out.start && out.start.qx, out.mid && out.mid.qx]) + ')');
    ok(out.still && out.still2 && out.still.qx === out.still2.qx, 'and releasing it stops the second hero');
    ok(out.hook && out.hook.dx > 5 && out.hook.dq < -5, 'the test hook steers the two heroes apart (' + JSON.stringify(out.hook) + ')');
    ok(out.errors.length === 0, 'playing two players raised no page error (' + out.errors.join(' | ') + ')');
  }

  return { testCritterHopVehicles, testCritterHopProgressMigration, testCritterHopItems, testCritterHopTwoPlayers, testCritterHopTwoPage };
};
