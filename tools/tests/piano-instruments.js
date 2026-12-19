// Piano instruments (#1743): six voices in the core's piano voice, a picker in the page.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  // The acoustic voice as origin/main built it (envelope calls and wave, for A3 and C6 at t0 = 3),
  // so "acoustic stays the same" is read against a fixed record, not against this build.
  const MAIN = {"220":{"env":[["set",0.0001,3],["exp",0.5,3.006],["exp",0.3,3.3],["exp",0.15,5.258081799446705],["exp",0.05,6.763469665744509],["exp",0.0001,7.563469665744509]],"imag":[0,0.8100000023841858,0.6000000238418579,0.20999999344348907,0,0.03200000151991844],"stops":[7.613469665744509]},"1046.5":{"env":[["set",0.0001,3],["exp",0.5,3.006],["exp",0.3,3.3],["exp",0.15,3.9480354431984033],["exp",0.05,4.580059071997339],["exp",0.0001,5.380059071997339]],"imag":[0,0.8100000023841858,0.6000000238418579,0.20999999344348907,0,0.03200000151991844],"stops":[5.430059071997339]}};
  function testPianoInstruments() {
    head('Piano: instruments (#1743)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8');
    const src = (html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//) || ['', ''])[1];
    const E = new Function(src.replace(/if \(typeof module[^\n]*\n/, '') + '\nreturn PianoEngineFactory();')();
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const NAMES = ['acoustic', 'bright', 'rhodes', 'synth', 'musicbox', 'organ'];
    ok(same(E.INSTRUMENTS, NAMES) && E.instPref && E.instPref(undefined) === 'acoustic' && E.instPref('junk') === 'acoustic' && E.instPref('organ') === 'organ' && E.instPref('__proto__') === 'acoustic', 'six instruments; a missing or unknown saved one is acoustic');

    const core = T.awardCore();
    const a = core.indexOf('/* ==== PIANO VOICE START ==== */'), b = core.indexOf('/* ==== PIANO VOICE END ==== */');
    ok(a > 0 && b > a, 'the core has the piano voice');
    const log = [];
    const param = (name) => ({ name, sets: [], setValueAtTime(v, t) { this.sets.push(['set', v, t]); }, exponentialRampToValueAtTime(v, t) { this.sets.push(['exp', v, t]); }, setTargetAtTime(v, t, c) { this.sets.push(['target', v, t, c]); }, cancelScheduledValues(t) { this.sets.push(['cancel', t]); } });
    const node = (kind) => { const n = { kind, out: [], connect(x) { this.out.push(x); } }; log.push(n); return n; };
    let waves = 0;
    const AC = {
      state: 'running', currentTime: 3,
      createOscillator() { const o = node('osc'); o.frequency = param('f'); o.start = (t) => { o.started = t; }; o.stop = (t) => { o.stops = (o.stops || []).concat(t); }; o.setPeriodicWave = (w) => { o.wave = w; }; return o; },
      createPeriodicWave(real, imag) { waves++; return { imag }; },
      createGain() { const g = node('gain'); g.gain = param('g'); return g; },
      createDynamicsCompressor() { const c = node('comp'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach((k) => { c[k] = param(k); }); return c; },
      resume() {}
    };
    const sb = { state: { settings: { sfx: true } }, AC, sfxBus: { kind: 'bus' }, audioApi: {}, ensureAudio() {}, now() { return AC.currentTime; }, Math, Float32Array };
    vm.createContext(sb);
    vm.runInContext(core.slice(a, b), sb);
    const make = (freq, inst, at) => {
      AC.currentTime = at === undefined ? 3 : at;
      const start = log.length;
      const handle = sb.audioApi.piano(freq, inst);
      const osc = log.slice(start).find((n) => n.kind === 'osc');
      return { handle, osc, env: osc && osc.out[0], rel: osc && osc.out[0].out[0] };
    };
    const levels = (v) => {
      const sum = v.osc.wave.imag.reduce((s, x) => s + x, 0);
      return v.env.gain.sets.filter((s) => s[0] === 'exp' || s[0] === 'set').map((s) => [s[2], s[1] * sum]);
    };

    // acoustic is byte-for-byte the voice of origin/main
    for (const f of ['220', '1046.5']) {
      const v = make(+f, undefined, 3), w = make(+f, 'acoustic', 3);
      const rec = (x) => ({ env: x.env.gain.sets, imag: Array.from(x.osc.wave.imag), stops: x.osc.stops });
      ok(same(rec(v), MAIN[f]) && same(rec(w), MAIN[f]), 'acoustic at ' + f + ' Hz schedules the same envelope, wave and stop as before (default and named)');
    }
    ok(NAMES.every((n) => { const v = make(220, n); return v.osc && v.osc.frequency.sets[0][1] === 220; }), 'every instrument keeps the pitch asked for (no octave shift)');
    {
      const x = make(220, 'nonsense'), y = make(220, 'acoustic');
      const w = (v) => Array.from(v.osc.wave.imag);
      ok(same(w(x), w(y)) && same(x.env.gain.sets, y.env.gain.sets) && make(220, null).osc && make(220, '__proto__').osc && same(w(make(220, '__proto__')), w(y)), 'an unknown name, null or __proto__ falls back to acoustic');
    }

    // every instrument: one oscillator, a distinct sound, matched loudness, stops on release
    const sums = {};
    for (const n of NAMES) {
      const start = log.length;
      const v = make(220, n, 10);
      const mine = log.slice(start);
      ok(!!v.handle && mine.filter((x) => x.kind === 'osc').length === 1 && v.osc.stops.length === 1 && v.osc.wave.imag.length > 3, n + ': a note is one oscillator carrying its partials');
      const lv = levels(v), strike = Math.max(...lv.map((p) => p[1]));
      sums[n] = strike;
      ok(strike > 0.5 && strike < 1.0, n + ': strike loudness ' + strike.toFixed(2) + ' sits near the acoustic 0.82 (between 0.5 and 1.0)');
      ok(lv.every((p) => isFinite(p[1]) && p[1] > 0) && lv[lv.length - 1][1] <= 0.001 && lv[lv.length - 1][0] > 10.8, n + ': the envelope ends in silence');
      AC.currentTime = 10.5;
      v.handle.stop(); v.handle.stop();
      const rs = v.rel.gain.sets;
      ok(rs.filter((s) => s[0] === 'target').length === 1 && rs.some((s) => s[0] === 'target' && s[2] === 10.5 && s[1] < 0.001) && v.osc.stops.length === 2 && v.osc.stops[1] <= 10.5 + 0.5 + 1e-9 && v.osc.stops[1] > 10.5, n + ': lifting the key fades it from that moment and stops it within half a second, once');
    }
    ok(new Set(NAMES.map((n) => JSON.stringify(Array.from(make(220, n).osc.wave.imag)))).size === 6, 'the six waves differ');
    // sustained voices hold while the key is down; struck ones decay
    {
      const lvAt = (n, t) => { const v = make(220, n, 20); const pts = levels(v); let val = pts[0][1]; for (let i = 1; i < pts.length; i++) { const [t1, v1] = pts[i], [t0, v0] = pts[i - 1]; if (20 + t >= t1) { val = v1; continue; } val = v0 * Math.pow(v1 / v0, (20 + t - t0) / (t1 - t0)); break; } return val; };
      ok(['synth', 'organ'].every((n) => lvAt(n, 4) / lvAt(n, 1) > 0.9), 'synth and organ hold their level while the key is down');
      ok(['acoustic', 'bright', 'rhodes', 'musicbox'].every((n) => lvAt(n, 1.0) < lvAt(n, 0.4)), 'acoustic, bright, rhodes and music box fade while held');
      ok(lvAt('musicbox', 1.5) < lvAt('acoustic', 1.5) && make(220, 'bright', 20).osc.stops[0] < make(220, 'acoustic', 20).osc.stops[0], 'the music box dies faster than the piano and the bright piano lives shorter');
      ok(make(220, 'synth', 20).osc.stops[0] - 20 > 8 && make(220, 'organ', 20).osc.stops[0] - 20 > 8, 'a sustained note is still stopped by itself after a while');
    }
    // the voice limit and the release-first dropping hold for every instrument
    for (const n of NAMES) {
      AC.currentTime = 1000;
      const held = make(220, n, 1000);
      for (let i = 0; i < 30; i++) { make(220 + i, n, 1000 + (i + 1) * 0.04).handle.stop(); }
      ok(held.osc.stops.length === 1, n + ': a held note survives a fast run of thirty others');
      held.handle.stop();
      const start = log.length;
      for (let i = 0; i < 30; i++) { AC.currentTime = 2000 + i * 0.06; sb.audioApi.piano(220 + i, n); }
      const ringing = log.slice(start).filter((x) => x.kind === 'osc' && x.stops[x.stops.length - 1] > 2000 + 30 * 0.06 + 0.05);
      ok(ringing.length === 10, n + ': thirty fast held notes leave the newest ten ringing (' + ringing.length + ')');
    }
    // the AudioContext is rebuilt: waves are built once per context and again for a new one
    {
      const w0 = waves;
      make(220, 'organ', 5); make(260, 'organ', 5);
      const onSame = waves - w0;
      sb.AC = Object.assign({}, AC, { currentTime: 5 });
      make(220, 'organ', 5);
      sb.AC = AC;
      ok(onSame <= 1 && waves - w0 - onSame === 1, 'a wave is built once per context and again for a new one (' + onSame + ' for two notes, then ' + (waves - w0 - onSame) + ' for the next context)');
    }

    // the page: the button, the picker, and the choice applied and remembered
    ok(/C\.audio\.piano\(E\.freq\(m\), prefs\.inst\)/.test(html) && (html.match(/C\.audio\.piano\(/g) || []).length === 1, 'every sound goes through one function that passes the chosen instrument');
    ok(/prefs\.inst = E\.instPref\(prefs\.inst\)/.test(html) && /prefs\.inst = E\.instPref\(id\); savePrefs\(\)/.test(html) && /function savePrefs\(\) \{ ctx\.store\.set\('prefs', prefs\); \}/.test(html), 'the choice is cleaned on load and saved in the same prefs as the other settings');
    ok(/instBtn, modeBtn, pedalBtn, fxBtn, recBtn, playRecBtn, listenBtn, gear\]/.test(html) && /instBtn\.addEventListener\('click', showInstruments\)/.test(html) && /role: 'radiogroup'/.test(html) && /aria-checked/.test(html) && /closeButton: true/.test(html.slice(html.indexOf('function showInstruments'))), 'the top bar has the instrument button before the gear; the picker is a labelled group of tiles and closes with Escape or ×');
    const icons = html.slice(html.indexOf('var INST_ICONS'), html.indexOf('function showInstButton'));
    ok(icons.length > 200 && E.INSTRUMENTS.every((id) => new RegExp('\\n    ' + id + ": '<").test(icons)), 'each instrument has its own icon, drawn inline');
    ok(!/https?:\/\/[^'" ]*\.(svg|png)/.test(icons), 'the icons are inline, no files');
    const blockOf = (l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return m ? m[1] : ''; };
    const keys = ['pnInst', 'pnInstAcoustic', 'pnInstBright', 'pnInstRhodes', 'pnInstSynth', 'pnInstMusicbox', 'pnInstOrgan'];
    ok(LOCALE_CODES.length === 14 && LOCALE_CODES.every((l) => keys.every((k) => new RegExp(k + ": '[^']+'").test(blockOf(l)))), 'the picker title and the six names exist in all 14 languages');
    ok(keys.every((k) => html.indexOf("C.t('" + k + "'") > 0), 'every one is asked for with a literal key');
    // persistence: run the page's own prefs lines against a fake store
    const lines = html.match(/var prefs = ctx\.store\.get\('prefs', null\) \|\| \{\};[\s\S]*?prefs\.inst = E\.instPref\(prefs\.inst\);/);
    const run = (saved) => new Function('ctx', 'E', lines[0] + '\nreturn prefs;')({ store: { get: () => saved } }, E);
    ok(!!lines && run(null).inst === 'acoustic' && run({}).inst === 'acoustic' && run({ inst: 'organ' }).inst === 'organ' && run({ inst: 'x' }).inst === 'acoustic', 'a saved instrument is read back; an old save without one is acoustic');
  }
  return { testPianoInstruments };
};
