'use strict';
// #1920: two level packs for Wire Up after the 28 logic levels: a blinking LED on a clock (6 levels) and a
// 3.3 V output from resistors (6 levels). Every level carries a reference board that a bot lays tap by tap with
// the real place(), the smallest pars are proved by trying every smaller board, and each new rule is run
// again against a deliberately broken engine so it is shown able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/wireup/index.html'), 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('wireup', 'WireUpEngineFactory');
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = { self: {} }; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=WireUpEngineFactory();', sb);
    return sb.E;
  }
  const packs = () => ({ blink: (E.BLINK || []).map(E.parse), volt: (E.VOLT || []).map(E.parse) });
  // the tool that makes a character of a reference board
  function toolOf(ch) {
    if (ch === 'w') return 'w';
    for (const k of ['A', 'O', 'N']) if (E.GATE[k].indexOf(ch) >= 0) return k;
    return E.RINFO[ch] ? E.RINFO[ch].k : null;
  }
  // lay a reference with taps only, as a finger would: tap until the cell shows the wanted character
  function lay(L) {
    let g = L.g0;
    for (let i = 0; i < L.n; i++) {
      const want = L.ref.charAt(i);
      if (want === L.g0.charAt(i)) continue;
      const tool = toolOf(want);
      if (!tool) return null;
      for (let k = 0; k < 6 && g.charAt(i) !== want; k++) {
        const r = E.place(L, g, i, tool);
        if (r.err) return null;
        g = r.g;
      }
      if (g.charAt(i) !== want) return null;
    }
    return g;
  }
  // is there a winning board with fewer than n player parts? Tries every one.
  function winsBelow(L, n) {
    const free = [];
    for (let i = 0; i < L.n; i++) if (L.g0.charAt(i) === '.') free.push(i);
    const opts = [];
    L.tools.split('').forEach((k) => {
      if (k === 'w') opts.push('w');
      else if (E.GATE[k]) opts.push(...E.GATE[k].split(''));
      else if (E.RES[k]) opts.push(k, k.toUpperCase());
    });
    const g = L.g0.split('');
    function rec(from, left) {
      if (E.evaluate(L, g.join('')).ok) return true;
      if (!left) return false;
      for (let f = from; f < free.length; f++) for (const o of opts) {
        g[free[f]] = o;
        const hit = rec(f + 1, left - 1);
        g[free[f]] = '.';
        if (hit) return true;
      }
      return false;
    }
    return rec(0, n - 1);
  }

  function testBlinkVoltLevels() {
    head('Wire Up: the blinking and voltage packs');
    const P = packs();
    ok(E.LEVELS.length === 28 && P.blink.length === 6 && P.volt.length === 6, 'the 28 logic levels stay, with 6 blinking and 6 voltage levels beside them');
    for (const [name, list] of [['blink', P.blink], ['volt', P.volt]]) {
      list.forEach((L, i) => {
        const tag = name + ' ' + (i + 1);
        const g = lay(L);
        ok(g !== null && g === L.ref, tag + ': the reference is laid by real taps (rotation included)');
        ok(g !== null && E.evaluate(L, g).ok && E.validBoard(L, g), tag + ': the laid board wins and is a valid save');
        ok(E.parts(g || '') === L.par && L.par > 0, tag + ': par ' + L.par + ' is the part count of the reference');
        ok(L.budget >= L.par + 3, tag + ': budget ' + L.budget + ' leaves room over par ' + L.par);
        ok(!E.evaluate(L, L.g0).ok, tag + ': the empty board is not a win');
        ok(E.stars(L.par, L.par) === 3 && E.stars(L.budget, L.par) === 1, tag + ': stars run from three at par to one at the budget');
      });
    }
    ok(P.blink.every((L) => L.ticks === 8) && P.volt.every((L) => L.volt && L.volt.goal === 3.3 && L.volt.tol > 0 && L.volt.tol <= 0.15), 'blinking levels run 8 ticks; voltage levels aim at 3.3 V within a stated tolerance');
    // the smallest pars, proved by trying every smaller board (the big boards would take too long)
    const small = [P.blink[0], P.blink[1], P.volt[0], P.volt[1], P.volt[2], P.volt[3], P.volt[4]];
    small.forEach((L) => ok(!winsBelow(L, L.par), 'par ' + L.par + ' is the fewest parts (' + L.ref.replace(/\./g, '_') + ')'));
  }

  function testBlinkVoltRules() {
    head('Wire Up: the clock, the one allowed loop and the resistor maths');
    const P = packs();
    const B1 = P.blink[0], B2 = P.blink[1];
    ok(E.simTime(B1, B1.ref, 0).got === '10101010', 'a clock wired to an LED blinks high on the even ticks');
    ok(E.simTime(B2, B2.ref, 0).got === '01010101' && E.simTime(B2, B2.ref, 0).stable, 'a NOT between clock and LED inverts it');
    // the loop: a NOT whose output net is its own input net
    const LOOP = E.parse({ r: ['.....', '.....', '.....'], t: ['01010101'], tools: 'wN', time: 8, budget: 20 });
    const loopG = ['.www.', '.wnw.', '.....'].join('');
    const lp = E.simTime(LOOP, loopG, 0);
    ok(lp.stable, 'a NOT looped onto its own net settles, one tick behind itself');
    // two NOTs chasing each other never settle and are not a win
    const two = E.parse({ r: ['.www.', 'wn.mw', 'w...w', '.www.'], t: ['0'], tools: 'wN', time: 8 });
    ok(E.simTime(two, ['.www.', 'wn.mw', 'w...w', '.www.'].join(''), 0).stable === true, 'sanity: a ring of two NOTs with a gap is not a loop');
    const RING2 = E.parse({ r: ['.....', '.....', '.....', '.....'], t: ['0'], tools: 'wN', time: 8 });
    const unstable = ['.ww..', 'wom..', 'www..', 'w.w..'].join('');
    ok(E.simTime(RING2, unstable, 0).stable === false, 'a loop through two gates never settles');
    ok(!E.evaluate(RING2, unstable).ok, 'an unsettled board is never a win');
    ok(E.sim(E.parse({ r: ['.....', '.....', '.....'], t: ['1'], tools: 'wN' }), ['.www.', '.wnw.', '.....'].join(''), 0).stable === false, 'the old logic levels still reject a NOT on its own net');
    // voltages
    const V = P.volt;
    const r1 = E.volts(V[0], V[0].ref).reading, r4 = E.volts(V[3], V[3].ref).reading;
    ok(Math.abs(r1 - 5 * 470 / 690) < 1e-9, 'a 220 / 470 divider on 5 V reads ' + r1.toFixed(4));
    ok(Math.abs(r4 - 9 * 330 / (100 + 470 + 330)) < 1e-9, 'a three-resistor chain on 9 V reads ' + r4.toFixed(4));
    const par = E.volts(V[4], V[4].ref).reading;
    ok(Math.abs(par - 5 * 680 / (680 + 340)) < 1e-9, 'two equal resistors side by side halve their share (' + par.toFixed(4) + ')');
    ok(E.volts(V[1], V[1].ref).reading !== null && V[1].ref.indexOf('H') > 0, 'a resistor standing up joins the cells above and below it');
    const SH = E.parse({ r: ['.....', 'S.V.Z', '.....'], t: [''], tools: 'gi', budget: 6, volt: { vs: 5, goal: 3.3, tol: 0.15 } });
    const shG = ['.....', 'SwwwZ', '.....'].join('');
    ok(E.volts(SH, shG).short === true && !E.evaluate(SH, shG).ok, 'the supply wired straight to ground is a short, never a win');
    ok(E.volts(SH, SH.g0).reading === null && !E.evaluate(SH, SH.g0).ok, 'a probe that reaches nothing has no reading');
    const flat = ['.....', 'SfVfZ', '.....'].join('');
    ok(!E.evaluate(SH, flat).ok && Math.abs(E.volts(SH, flat).reading - 2.5) < 1e-9, 'equal resistors read half the supply, outside 3.3 V +/- 0.15');
    // rotation rule
    let g = SH.g0; g = E.place(SH, g, 6, 'g').g;
    ok(g.charAt(6) === 'g' && E.place(SH, g, 6, 'g').g.charAt(6) === 'G' && E.place(SH, E.place(SH, g, 6, 'g').g, 6, 'g').g.charAt(6) === 'g', 'tapping the same resistor stands it up and lays it down');
    ok(E.place(SH, E.place(SH, g, 6, 'g').g, 6, 'i').g.charAt(6) === 'I', 'another value keeps the way the resistor lies');
    ok(E.place(SH, SH.g0, 6, 'w').err === 'tool', 'a pack that offers only resistors refuses wire');

    // the checks fail on a broken engine
    const refs = (En) => P.blink.concat(P.volt).every((L) => En.evaluate(L, L.ref).ok);
    ok(refs(E), 'sanity: the real engine accepts every new reference');
    ok(!refs(broken("(c === 'C' && ck)", "(c === 'C' && !ck)")), 'a clock that starts low: the references no longer pass');
    ok(!refs(broken('var v = loop[j] ? st[j] :', 'var v = false ? st[j] :')), 'no allowed loop: the blinking reference no longer passes');
    ok(!refs(broken('g: 1 / ri.ohm', 'g: ri.ohm')), 'resistance used as conductance: the references no longer pass');
    ok(broken('<= L.volt.tol + 1e-9;\n    return { rows', '<= 5;\n    return { rows').evaluate(SH, flat).ok, 'a tolerance that ignores its limit would accept 2.5 V (caught)');
    ok(broken('if (nd in fixed && fixed[nd] !== want) short = true;', '').volts(SH, shG).short === false, 'a short that goes unnoticed is caught');
    ok(broken('if (!settled) stable = false;', '').simTime(RING2, unstable, 0).stable === true, 'an engine that skips the settle check would accept the unstable loop (caught)');
  }

  function testBlinkVoltPage() {
    head('Wire Up: packs in the page, saves and awards');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const aw = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    for (const id of ['wu-blink', 'wu-volt']) {
      const row = (aw.split('\n').find((l) => l.indexOf("id: '" + id + "'") >= 0)) || '';
      ok(new RegExp("id: '" + id + "'").test(core), id + ' is in the core award list');
      ok(['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {,]' + q + l + ": '[^']+'").test(row))), id + ' has a title and text in all ' + LOCALE_CODES.length + ' languages');
      ok(html.indexOf("'" + id + "'") > 0, id + ' is unlocked by the page');
    }
    ok(/wu-all/.test(html) && html.indexOf('packCleared') > 0, 'the all-levels award is still tied to the 28 logic levels');
    // an old save of 28 slots is padded, not thrown away
    const m = html.match(/var prog = ctx\.store\.get\('prog', null\);[\s\S]*?\n(  prog\.stars = [^\n]*)\n/);
    ok(!!m, 'the progress loader is found');
    if (m) {
      const run = (saved, n) => {
        const sb = { ctx: { store: { get: () => saved } }, LV: new Array(n).fill(0) }; vm.createContext(sb);
        vm.runInContext(m[0].replace(/^[\s\S]*?var prog/, 'var prog') + ';this.out=prog.stars.join("")', sb);
        return sb.out;
      };
      ok(run({ v: 1, stars: new Array(28).fill(3) }, 40) === '3'.repeat(28) + '0'.repeat(12), 'a save from before the packs keeps its 28 results and gains 12 empty slots');
      ok(run({ v: 1, stars: [3, 9, 'x', 2] }, 40) === '30' + '0' + '2' + '0'.repeat(36), 'junk values in a save become 0');
      ok(run(null, 40) === '0'.repeat(40) && run({ v: 2, stars: [3] }, 40) === '0'.repeat(40), 'no save, or another shape, starts clean');
    }
  }
  return { testBlinkVoltLevels, testBlinkVoltRules, testBlinkVoltPage };
};
