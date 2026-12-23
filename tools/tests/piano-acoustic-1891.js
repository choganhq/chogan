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
    const run = (withFilter, withBuffers = false) => {
      const log = [];
      const param = () => ({ sets: [], setValueAtTime(v, t) { this.sets.push(['set', v, t]); }, exponentialRampToValueAtTime(v, t) { this.sets.push(['exp', v, t]); }, setTargetAtTime() {}, cancelScheduledValues() {} });
      const node = (kind) => { const n = { kind, out: [], connect(x) { this.out.push(x); } }; log.push(n); return n; };
      const AC = {
        state: 'running', currentTime: 3,
        createOscillator() { const o = node('osc'); o.frequency = param(); o.start = () => {}; o.stop = (t) => { o.stops = (o.stops || []).concat(t); }; o.setPeriodicWave = () => {}; return o; },
        createPeriodicWave(real, imag) { return { imag }; },
        createGain() { const g = node('gain'); g.gain = param(); return g; },
        createDynamicsCompressor() { const c = node('comp'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach((k) => { c[k] = param(); }); return c; },
        resume() {}
      };
      AC.sampleRate = 44100;
      if (withBuffers) {
        const chans = new Map();
        AC.createBuffer = (c, n) => { const b = { n, d: new Float32Array(n), getChannelData() { return this.d; } }; return b; };
        AC.createBufferSource = () => { const s = node('src'); s.start = (t) => { s.started = t; }; s.stop = (t) => { s.stops = (s.stops || []).concat(t); }; return s; };
      } else {
      }
      if (withFilter) AC.createBiquadFilter = () => { const f = node('filter'); f.frequency = param(); return f; };
      const sb = { state: { settings: { sfx: true } }, AC, sfxBus: { kind: 'bus' }, audioApi: {}, ensureAudio() {}, now() { return AC.currentTime; }, Math, Float32Array };
      vm.createContext(sb);
      vm.runInContext(core.slice(a, b), sb);
      return { sb, log };
    };
    let r = run(true);
    ok(!!r.sb.audioApi.piano(220, 'acoustic'), 'an acoustic note sounds');
    const osc = r.log.find((n) => n.kind === 'osc'), f = r.log.filter((n) => n.kind === 'filter' && n.type === 'lowpass');
    ok(f.length === 1 && f[0].out[0].kind === 'gain', 'the acoustic note has one low-pass, feeding the envelope');
    ok(f.length === 1, 'the filter is a low-pass');
    const fs = f.length ? f[0].frequency.sets : [];
    ok(fs.length === 2 && fs[0][1] > fs[1][1] * 2 && fs[1][2] > fs[0][2] + 0.5, 'its cutoff starts well above where it ends and falls over the note, not instantly');
    ok(fs.length === 2 && fs[1][1] >= 220 * 2.5 - 1e-9 && fs[0][1] <= 9000, 'it never cuts the fundamental or goes past 9 kHz');
    const hi = run(true); hi.sb.audioApi.piano(1760, 'acoustic');
    const hf = hi.log.find((n) => n.type === 'lowpass').frequency.sets;
    ok(hf[0][1] <= 9000 && hf[1][1] >= 1760, 'a high note keeps its fundamental too');
    ['bright', 'rhodes', 'synth', 'musicbox', 'organ'].forEach((name) => {
      const x = run(true); x.sb.audioApi.piano(220, name);
      ok(x.log.filter((n) => n.kind === 'filter').length === 0 && x.log.filter((n) => n.kind === 'osc').length === 1 , name + ' gets no filter, its sound is unchanged');
    });
    // detune: two strings below 500 Hz, one above; bounded node count; the pair is mixed down
    const lo = run(true); lo.sb.audioApi.piano(130.8, 'acoustic');
    const los = lo.log.filter((n) => n.kind === 'osc');
    ok(los.length === 2 && los[1].frequency.sets[0][1] > los[0].frequency.sets[0][1] && los[1].frequency.sets[0][1] < los[0].frequency.sets[0][1] * 1.004, 'a low note is two strings a few cents apart');
    ok(lo.log.filter((n) => n.kind === 'gain').some((g) => g.gain.sets[0][1] < 0.7 && los.every((o) => o.out.includes(g))), 'the pair goes through a mixer that lowers the level');
    ok(run(true).sb.audioApi.piano(880, 'acoustic') && true, 'a high note plays');
    const hi2 = run(true); hi2.sb.audioApi.piano(880, 'acoustic');
    ok(hi2.log.filter((n) => n.kind === 'osc').length === 1, 'a high note is one string');
    ok(lo.log.length <= 10 && hi2.log.length <= 8, 'a note uses a bounded number of nodes (' + lo.log.length + ' low, ' + hi2.log.length + ' high)');
    // release: lifting the key stops every oscillator soon, once more
    lo.sb.AC.currentTime = 3.5;
    const h = lo.sb.audioApi.piano(130.8, 'acoustic'); h.stop(); h.stop();
    const mine = lo.log.filter((n) => n.kind === 'osc').slice(2);
    ok(mine.length === 2 && mine.every((o) => o.stops.length === 2 && o.stops[1] <= 3.5 + 0.5), 'lifting the key stops both strings within half a second, once');
    // the rendered string: a buffer per pitch, cached, finite, loud at the strike and fading
    {
      const s1 = run(true, true);
      const t1 = Date.now();
      const h1 = s1.sb.audioApi.piano(220, 'acoustic');
      const ms = Date.now() - t1;
      const src = s1.log.filter((n) => n.kind === 'src');
      ok(!!h1 && src.length === 1 && s1.log.filter((n) => n.kind === 'osc').length === 0, 'with buffers the acoustic note is one buffer source, no oscillator');
      const d = src.length ? src[0].buffer.d : new Float32Array(0);
      let finite = d.length > 0, peak = 0, early = 0, late = 0;
      for (let i = 0; i < d.length; i++) { if (!isFinite(d[i])) finite = false; const a = Math.abs(d[i]); if (a > peak) peak = a; if (i < 44100 * 0.3) early = Math.max(early, a); else if (i > d.length - 44100 * 0.3) late = Math.max(late, a); }
      ok(finite && peak > 1.5 && peak < 1.7, 'the rendered note is finite and peaks at the level the oscillator voice struck at (' + peak.toFixed(2) + ')');
      ok(early > 6 * late && d.length > 44100 * 1.5 && d.length < 44100 * 5, 'it fades over its length (' + (early / (late || 1e-9)).toFixed(0) + 'x) and is between 1.5 and 5 s long');
      ok(Math.abs(d[0]) < 0.05, 'it starts near zero, so there is no click');
      ok(ms < 250, 'rendering one note takes under 250 ms (' + ms + ' ms)');
      s1.sb.audioApi.piano(220, 'acoustic');
      ok(s1.log.filter((n) => n.kind === 'src').length === 2 && s1.log.filter((n) => n.kind === 'src')[1].buffer === src[0].buffer, 'the same pitch reuses its buffer');
      const s2 = run(true, true); s2.sb.audioApi.piano(220, 'acoustic');
      const d2 = s2.log.find((n) => n.kind === 'src').buffer.d;
      let same = d2.length === d.length; for (let i = 0; i < d.length && same; i += 997) if (d[i] !== d2[i]) same = false;
      ok(same, 'the render is the same every time');
      // sharp partials: the second partial of a low note lies above twice the pitch (stiff string)
      const s3 = run(true, true); s3.AC = null; s3.sb.audioApi.piano(130.8, 'acoustic');
      const lowBuf = s3.log.find((n) => n.kind === 'src').buffer.d, p = 44100;
      const bin = (f) => { let re = 0, im = 0; const N = 44100 * 2; for (let i = 0; i < N; i++) { const w = 2 * Math.PI * f * i / p; re += lowBuf[i] * Math.cos(w); im += lowBuf[i] * Math.sin(w); } return Math.hypot(re, im); };
      ok(bin(130.8 * 2 * 1.0002) > bin(130.8 * 2 * 0.99), 'the partials of a low note sit at or above the exact multiples');
      const hs = s1.log.filter((n) => n.kind === 'src')[0];
      s1.sb.AC.currentTime = 3.5; const h3 = s1.sb.audioApi.piano(220, 'acoustic'); h3.stop(); h3.stop();
      const last = s1.log.filter((n) => n.kind === 'src').pop();
      ok(last.stops.length === 2 && last.stops[1] <= 3.5 + 0.5, 'lifting the key stops the buffer within half a second, once');
    }
    const old = run(false);
    ok(!!old.sb.audioApi.piano(220, 'acoustic') && old.log.filter((n) => n.kind === 'osc')[0].out[0].kind === 'gain', 'an engine without BiquadFilter still plays the acoustic note');
  }
  return { testPianoAcoustic1891 };
};
