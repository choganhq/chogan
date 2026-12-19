// Piano sustain pedal (#1745): the core voice keeps lifted notes ringing while it is down, the page has the button.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  function testPianoPedal() {
    head('Piano: sustain pedal (#1745)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8');
    const core = T.awardCore();
    const a = core.indexOf('/* ==== PIANO VOICE START ==== */'), b = core.indexOf('/* ==== PIANO VOICE END ==== */');
    ok(a > 0 && b > a, 'the core has the piano voice');
    const param = () => ({ sets: [], setValueAtTime(v, t) { this.sets.push(['set', v, t]); }, exponentialRampToValueAtTime(v, t) { this.sets.push(['exp', v, t]); }, setTargetAtTime(v, t, c) { this.sets.push(['target', v, t, c]); }, cancelScheduledValues(t) { this.sets.push(['cancel', t]); } });
    const log = [];
    const node = (kind) => { const n = { kind, out: [], connect(x) { this.out.push(x); } }; log.push(n); return n; };
    const AC = {
      state: 'running', currentTime: 3,
      createOscillator() { const o = node('osc'); o.frequency = param(); o.start = () => {}; o.stop = (t) => { o.stops = (o.stops || []).concat(t); }; o.setPeriodicWave = () => {}; return o; },
      createPeriodicWave() { return {}; },
      createGain() { const g = node('gain'); g.gain = param(); return g; },
      createDynamicsCompressor() { const c = node('comp'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach((k) => { c[k] = param(); }); return c; },
      resume() {}
    };
    const sb = { state: { settings: { sfx: true } }, AC, sfxBus: {}, audioApi: {}, ensureAudio() {}, now() { return AC.currentTime; }, Math, Float32Array };
    vm.createContext(sb);
    vm.runInContext(core.slice(a, b), sb);
    const P = sb.audioApi;
    ok(typeof P.pianoPedal === 'function', 'the core offers a pedal switch');
    const make = (freq, inst, at) => {
      AC.currentTime = at;
      const start = log.length;
      const handle = P.piano(freq, inst);
      const osc = log.slice(start).find((n) => n.kind === 'osc');
      return { handle, osc, rel: osc.out[0].out[0] };
    };
    const targets = (v) => v.rel.gain.sets.filter((s) => s[0] === 'target');
    // the slow fade a lifted-under-the-pedal note gets (#1745) is the only target before a cut
    const cuts = (v) => targets(v).filter((s) => s[3] < 1);

    // pedal up (the default): lifting a key releases at once, as before
    {
      const v = make(220, 'acoustic', 10);
      AC.currentTime = 10.5; v.handle.stop();
      ok(targets(v).length === 1 && v.osc.stops.length === 2, 'pedal up: a lifted key is released at once');
    }
    // pedal down: a lifted key keeps its own decay, then lets go when the pedal comes up
    for (const n of ['acoustic', 'bright', 'rhodes', 'synth', 'musicbox', 'organ']) {
      const v = make(220, n, 100);
      ok(P.pianoPedal(true) === true, n + ': the pedal goes down');
      AC.currentTime = 100.5; v.handle.stop(); v.handle.stop();
      ok(cuts(v).length === 0 && v.osc.stops.length === 1, n + ': a key lifted under the pedal is not cut (' + cuts(v).length + ' cuts)');
      const slow = targets(v);
      ok(slow.length === 1 && slow[0][3] >= 1 && slow[0][2] === 100.5, n + ': it sinks over a few seconds, slower than any normal release');
      AC.currentTime = 101;
      P.pianoPedal(false);
      const t = targets(v).slice(1);
      ok(t.length === 1 && t[0][2] === 101 && t[0][1] < 0.001 && v.osc.stops.length === 2 && v.osc.stops[1] > 101 && v.osc.stops[1] <= 101.5 + 1e-9, n + ': pedal up releases it from that moment, within half a second');
      P.pianoPedal(false);
      ok(targets(v).length === 2, n + ': a second pedal-up releases nothing twice');
    }
    // a key still down when the pedal comes up is untouched; one lifted before the pedal went down is already gone
    {
      const held = make(220, 'acoustic', 200);
      const early = make(330, 'acoustic', 200);
      AC.currentTime = 200.1; early.handle.stop();
      P.pianoPedal(true);
      AC.currentTime = 201; P.pianoPedal(false);
      ok(targets(held).length === 0, 'pedal up never touches a key that is still down');
      ok(targets(early).length === 1 && targets(early)[0][2] === 200.1, 'a key lifted before the pedal went down was released then');
    }
    // the voice limit still drops pedal-held notes before keys that are still down
    {
      AC.currentTime = 300;
      const held = make(110, 'acoustic', 300);
      P.pianoPedal(true);
      for (let i = 0; i < 30; i++) { make(220 + i, 'acoustic', 300 + (i + 1) * 0.04).handle.stop(); }
      ok(held.osc.stops.length === 1, 'under the pedal a held key survives thirty lifted notes');
      const start = log.length;
      for (let i = 0; i < 30; i++) { make(400 + i, 'acoustic', 400 + i * 0.06); }
      const ringing = log.slice(start).filter((x) => x.kind === 'osc' && x.stops[x.stops.length - 1] > 400 + 30 * 0.06 + 0.05);
      ok(ringing.length === 10, 'thirty held notes leave the newest ten ringing (' + ringing.length + ')');
      P.pianoPedal(false);
    }
    // the pedal never loses notes it should free: held list is released and emptied
    {
      P.pianoPedal(true);
      const vs = [1, 2, 3].map((i) => make(200 + i, 'organ', 500));
      vs.forEach((v) => v.handle.stop());
      AC.currentTime = 502; P.pianoPedal(false);
      ok(vs.every((v) => cuts(v).length === 1), 'every note the pedal held is released when it comes up');
    }

    // striking a key again under the pedal restarts that note: the old pedal-held voice is damped fast (#1745)
    {
      const old = make(262, 'acoustic', 600);
      P.pianoPedal(true);
      AC.currentTime = 600.5; old.handle.stop();
      const other = make(330, 'acoustic', 600.6);
      AC.currentTime = 600.7; other.handle.stop();
      const again = make(262, 'acoustic', 601);
      const c = cuts(old);
      ok(c.length === 1 && c[0][2] === 601 && c[0][3] <= 0.02 && old.osc.stops[old.osc.stops.length - 1] <= 601.1 + 1e-9, 'pressing a pedal-held key again cuts the old voice of that note within 0.1 s');
      ok(cuts(other).length === 0, 'a different pedal-held note keeps ringing');
      ok(cuts(again).length === 0, 'the new voice rings');
      AC.currentTime = 602; P.pianoPedal(false);
      ok(cuts(old).length === 1, 'pedal up does not cut the replaced voice twice');
      ok(cuts(other).length === 1, 'pedal up still releases the other note');
      // a key held down while pressed again (no earlier lift) is a plain second voice
      P.pianoPedal(true);
      const d1 = make(440, 'organ', 700), d2 = make(440, 'organ', 701);
      ok(cuts(d1).length === 0 && cuts(d2).length === 0, 'a key still down is not cut by a second press');
      P.pianoPedal(false);
    }

    // the page
    ok(/pedalBtn, fxBtn, recBtn, playRecBtn, listenBtn, gear\]/.test(html) && /'aria-pressed', prefs\.pedal \? 'true' : 'false'/.test(html), 'the top bar has a pedal button, lit through aria-pressed');
    const icon = (html.match(/function showPedalButton[\s\S]*?\n  \}/) || [''])[0];
    ok(/<svg viewBox="0 0 24 24"/.test(icon) && !/https?:|\.svg|\.png/.test(icon), 'the pedal icon is drawn inline');
    ok(/e\.code === 'Space'/.test(html) && /togglePedal\(\)/.test(html.slice(html.indexOf("e.code === 'Space'"), html.indexOf("e.code === 'Space'") + 400)), 'Space toggles the pedal');
    ok(html.indexOf("e.code === 'Space'") < html.indexOf("if (prefs.mode === 'chords') {\n      var dg"), 'Space is read before any mode-specific key handling, so it works in every mode');
    ok(/prefs\.pedal = prefs\.pedal === true/.test(html) && /prefs\.pedal = !prefs\.pedal; savePrefs\(\)/.test(html) && /C\.audio\.pianoPedal\(prefs\.pedal\)/.test(html), 'the state is cleaned on load, saved with the other prefs, and sent to the core');
    const sm = html.slice(html.indexOf('function setMode'), html.indexOf('function applyMode'));
    ok(/allOff\(\); damp\(\);/.test(sm), 'changing the play mode lets everything go, pedal-held notes included');
    ok(/window\.addEventListener\('blur', function \(\) \{ allOff\(\); damp\(\)/.test(html) && /C\.onPause\([^\n]*allOff\(\); damp\(\)/.test(html), 'a lost window or a pause damps the pedal-held notes too');
    const blockOf = (l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return m ? m[1] : ''; };
    ok(LOCALE_CODES.length === 14 && LOCALE_CODES.every((l) => /pnPedal: '[^']+'/.test(blockOf(l))), 'the pedal label exists in all 14 languages');
    ok(html.indexOf("C.t('pnPedal'") > 0, 'the label is asked for with a literal key');
    ok(/kb\('Space', C\.t\('pnPedal'\)\)/.test(html), 'the help lists Space');
  }
  return { testPianoPedal };
};
