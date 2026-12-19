// Piano FX (#1746): reverb, echo and chorus on the shared piano bus, a button and a picker in the page.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  function testPianoFx() {
    head('Piano: effects (#1746)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/piano/index.html'), 'utf8');
    const src = (html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//) || ['', ''])[1];
    const E = new Function(src.replace(/if \(typeof module[^\n]*\n/, '') + '\nreturn PianoEngineFactory();')();
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    ok(!!E.fxPref && same(E.FX, ['reverb', 'echo', 'chorus']) && same(E.fxPref(undefined), { reverb: false, echo: false, chorus: false }) && same(E.fxPref('junk'), { reverb: false, echo: false, chorus: false }) && same(E.fxPref({ echo: true, chorus: 1, reverb: 'yes' }), { reverb: false, echo: true, chorus: false }), 'three effects; a missing, foreign or non-true value is off');

    const core = T.awardCore();
    const a = core.indexOf('/* ==== PIANO VOICE START ==== */'), b = core.indexOf('/* ==== PIANO VOICE END ==== */');
    ok(a > 0 && b > a, 'the core has the piano voice');
    const log = [];
    const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
    const node = (kind) => { const n = { kind, out: [], connect(x) { this.out.push(x); }, disconnect(x) { this.out = this.out.filter((y) => y !== x); } }; log.push(n); return n; };
    const mkAC = () => ({
      state: 'running', currentTime: 3, sampleRate: 8000,
      createOscillator() { const o = node('osc'); o.frequency = param(); o.start = () => {}; o.stop = () => {}; o.setPeriodicWave = () => {}; return o; },
      createPeriodicWave(r, i) { return { imag: i }; },
      createGain() { const g = node('gain'); g.gain = param(); return g; },
      createDelay() { const d = node('delay'); d.delayTime = param(); return d; },
      createConvolver() { return node('conv'); },
      createBuffer(ch, len) { const data = [new Float32Array(len), new Float32Array(len)]; return { len, getChannelData: (c) => data[c] }; },
      createDynamicsCompressor() { const c = node('comp'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach((k) => { c[k] = param(); }); return c; },
      resume() {}
    });
    let AC = mkAC();
    const sb = { state: { settings: { sfx: true } }, AC, sfxBus: { kind: 'bus' }, audioApi: {}, ensureAudio() {}, now() { return AC.currentTime; }, Math, Float32Array, Object };
    vm.createContext(sb);
    vm.runInContext(core.slice(a, b), sb);
    ok(typeof sb.audioApi.pianoFx === 'function', 'the core exposes audioApi.pianoFx');
    const comp = () => log.find((n) => n.kind === 'comp' && n.ringed !== true);
    // all off: the graph is the old one (compressor to the bus, nothing else on it)
    let start = log.length;
    sb.audioApi.pianoFx({});
    sb.audioApi.piano(220, 'acoustic');
    let mine = log.slice(start), c = mine.find((n) => n.kind === 'comp');
    ok(c && c.out.length === 1 && c.out[0] === sb.sfxBus && !mine.some((n) => ['delay', 'conv'].includes(n.kind)), 'effects off: the compressor feeds only the bus, no effect node exists');
    ok(mine.filter((n) => n.kind === 'osc').length === 1, 'a note is still one oscillator');
    // reverb on
    start = log.length;
    sb.audioApi.pianoFx({ reverb: true });
    mine = log.slice(start);
    ok(c.out.length === 2 && c.out[0] === sb.sfxBus && mine.filter((n) => n.kind === 'conv').length === 1 && mine.find((n) => n.kind === 'conv').buffer.len > 8000, 'reverb: the dry path stays, one convolver with a generated impulse is added after the compressor');
    sb.audioApi.pianoFx({ reverb: true, echo: true, chorus: true });
    ok(c.out.length === 4 && log.filter((n) => n.kind === 'delay').length === 2, 'echo and chorus add one delay each (three effects, two delays, one convolver)');
    // notes struck now add no effect nodes
    start = log.length;
    for (let i = 0; i < 10; i++) sb.audioApi.piano(220 + i, 'organ');
    ok(!log.slice(start).some((n) => ['delay', 'conv'].includes(n.kind)) && log.slice(start).filter((n) => n.kind === 'osc').length === 10, 'no per-note effect nodes; ten notes are ten oscillators');
    // off again: disconnected, dry path intact; on again: no second build
    sb.audioApi.pianoFx({});
    ok(c.out.length === 1 && c.out[0] === sb.sfxBus, 'switching all off disconnects the sends and leaves the dry path');
    const n0 = log.length;
    sb.audioApi.pianoFx({ reverb: true });
    ok(log.length === n0 && c.out.length === 2, 'switching on again reuses the nodes already built');
    // a new AudioContext gets a fresh bus with the choice applied
    AC = mkAC(); sb.AC = AC;
    start = log.length;
    sb.audioApi.piano(220, 'acoustic');
    mine = log.slice(start);
    const c2 = mine.find((n) => n.kind === 'comp');
    ok(c2 && c2 !== c && c2.out.length === 2 && mine.filter((n) => n.kind === 'conv').length === 1, 'a rebuilt context builds the bus again with the chosen effect');
    sb.audioApi.pianoFx({});
    ok(c2.out.length === 1, 'and can switch it off');

    // the page
    ok(/prefs\.fx = E\.fxPref\(prefs\.fx\)/.test(html) && /function savePrefs\(\) \{ ctx\.store\.set\('prefs', prefs\); \}/.test(html) && /prefs\.fx\[id\] = !prefs\.fx\[id\]; savePrefs\(\); applyFx\(\)/.test(html) && /C\.audio\.pianoFx\(prefs\.fx\)/.test(html), 'the choice is cleaned on load, saved in the page prefs and handed to the sound');
    ok(/instBtn, modeBtn, pedalBtn, fxBtn, recBtn/.test(html) && /fxBtn\.addEventListener\('click', showEffects\)/.test(html) && /closeButton: true/.test(html.slice(html.indexOf('function showEffects'))) && /aria-pressed/.test(html.slice(html.indexOf('function showEffects'))), 'the top bar has the FX button; the picker has three toggles and closes with Escape or ×');
    const icons = html.slice(html.indexOf('var FX_ICONS'), html.indexOf('function fxIcon'));
    ok(icons.length > 150 && ['fx', 'reverb', 'echo', 'chorus'].every((id) => new RegExp('\\n    ' + id + ": '<").test(icons)) && !/https?:/.test(icons), 'the button and each effect have an inline icon');
    const blockOf = (l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return m ? m[1] : ''; };
    const keys = ['pnFx', 'pnFxReverb', 'pnFxEcho', 'pnFxChorus'];
    ok(LOCALE_CODES.length === 14 && LOCALE_CODES.every((l) => keys.every((k) => new RegExp(k + ": '[^']+'").test(blockOf(l)))), 'the title and the three names exist in all 14 languages');
    ok(keys.every((k) => html.indexOf("C.t('" + k + "'") > 0), 'every one is asked for with a literal key');
    const lines = html.match(/var prefs = ctx\.store\.get\('prefs', null\) \|\| \{\};[\s\S]*?prefs\.fx = E\.fxPref\(prefs\.fx\);/);
    const run = (saved) => new Function('ctx', 'E', lines[0] + '\nreturn prefs;')({ store: { get: () => saved } }, E);
    ok(!!lines && same(run(null).fx, { reverb: false, echo: false, chorus: false }) && same(run({}).fx, run(null).fx) && run({ fx: { echo: true } }).fx.echo === true && run({ fx: { echo: true } }).fx.reverb === false, 'a saved choice is read back; an old save has every effect off');
  }
  return { testPianoFx };
};
