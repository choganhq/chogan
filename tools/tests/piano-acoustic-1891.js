'use strict';
// #1891: the acoustic voice loses its upper partials over the note (a falling low-pass), the
// way a struck string does; every other instrument is unchanged.
module.exports = function (T) {
  const { ok, head, vm } = T;
  function testPianoAcoustic1891() {
    head('Piano: acoustic voice darkens over the note (#1891)');
    const core = T.awardCore();
    const a = core.indexOf('/* ==== PIANO VOICE START ==== */'), b = core.indexOf('/* ==== PIANO VOICE END ==== */');
    ok(a > 0 && b > a, 'the core has the piano voice');
    const run = (withFilter) => {
      const log = [];
      const param = () => ({ sets: [], setValueAtTime(v, t) { this.sets.push(['set', v, t]); }, exponentialRampToValueAtTime(v, t) { this.sets.push(['exp', v, t]); }, setTargetAtTime() {}, cancelScheduledValues() {} });
      const node = (kind) => { const n = { kind, out: [], connect(x) { this.out.push(x); } }; log.push(n); return n; };
      const AC = {
        state: 'running', currentTime: 3,
        createOscillator() { const o = node('osc'); o.frequency = param(); o.start = () => {}; o.stop = () => {}; o.setPeriodicWave = () => {}; return o; },
        createPeriodicWave(real, imag) { return { imag }; },
        createGain() { const g = node('gain'); g.gain = param(); return g; },
        createDynamicsCompressor() { const c = node('comp'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach((k) => { c[k] = param(); }); return c; },
        resume() {}
      };
      if (withFilter) AC.createBiquadFilter = () => { const f = node('filter'); f.frequency = param(); return f; };
      const sb = { state: { settings: { sfx: true } }, AC, sfxBus: { kind: 'bus' }, audioApi: {}, ensureAudio() {}, now() { return AC.currentTime; }, Math, Float32Array };
      vm.createContext(sb);
      vm.runInContext(core.slice(a, b), sb);
      return { sb, log };
    };
    let r = run(true);
    ok(!!r.sb.audioApi.piano(220, 'acoustic'), 'an acoustic note sounds');
    const osc = r.log.find((n) => n.kind === 'osc'), f = r.log.filter((n) => n.kind === 'filter');
    ok(f.length === 1 && osc.out[0] === f[0] && f[0].out[0].kind === 'gain', 'the acoustic note runs oscillator, one filter, then the envelope');
    ok(f.length === 1 && f[0].type === 'lowpass', 'the filter is a low-pass');
    const fs = f.length ? f[0].frequency.sets : [];
    ok(fs.length === 2 && fs[0][1] > fs[1][1] * 2 && fs[1][2] > fs[0][2] + 0.5, 'its cutoff starts well above where it ends and falls over the note, not instantly');
    ok(fs.length === 2 && fs[1][1] >= 220 * 2.5 - 1e-9 && fs[0][1] <= 9000, 'it never cuts the fundamental or goes past 9 kHz');
    const hi = run(true); hi.sb.audioApi.piano(1760, 'acoustic');
    const hf = hi.log.find((n) => n.kind === 'filter').frequency.sets;
    ok(hf[0][1] <= 9000 && hf[1][1] >= 1760, 'a high note keeps its fundamental too');
    ['bright', 'rhodes', 'synth', 'musicbox', 'organ'].forEach((name) => {
      const x = run(true); x.sb.audioApi.piano(220, name);
      ok(x.log.filter((n) => n.kind === 'filter').length === 0, name + ' gets no filter, its sound is unchanged');
    });
    const old = run(false);
    ok(!!old.sb.audioApi.piano(220, 'acoustic') && old.log.filter((n) => n.kind === 'osc')[0].out[0].kind === 'gain', 'an engine without BiquadFilter still plays the acoustic note');
  }
  return { testPianoAcoustic1891 };
};
