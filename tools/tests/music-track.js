'use strict';
// #1526: the player chooses the background music. The five old moods stay as they were, five
// tracks are new, 'auto' keeps each page's own tune, and a page that never asked for music
// (#1140) stays silent whatever is chosen.
const IDS = ['garden', 'calm', 'bounce', 'dusk', 'quest', 'santur', 'music-box', 'rain', 'arcade', 'cafe'];
// main's MOODS literals before #1526, under the track id each one has now
const LEGACY = {
  garden: { root: 261.63, scale: [0, 2, 4, 7, 9], bpm: 68, pad: 'sine', lead: 'triangle', chords: [0, 5, 3, 4], air: 0.22 },
  quest: { root: 196.00, scale: [0, 2, 3, 5, 7, 10], bpm: 92, pad: 'sawtooth', lead: 'square', chords: [0, 3, 5, 3], air: 0.16 },
  calm: { root: 220.00, scale: [0, 2, 4, 7, 11], bpm: 58, pad: 'sine', lead: 'sine', chords: [0, 4, 5, 2], air: 0.26 },
  dusk: { root: 174.61, scale: [0, 3, 5, 7, 10], bpm: 74, pad: 'triangle', lead: 'triangle', chords: [0, 5, 2, 6], air: 0.2 },
  bounce: { root: 293.66, scale: [0, 2, 4, 7, 9], bpm: 104, pad: 'triangle', lead: 'square', chords: [0, 3, 4, 5], air: 0.18 }
};
const MAP = { menu: 'garden', sudoku: 'calm', dots: 'bounce', minesweeper: 'dusk', 'tower-defence': 'quest' };
// the loudest an old track gets: three pad voices and one melody note, on the widest bus
const PEAK = 3 * 0.06 + 0.035;
const LOUD = PEAK * 0.26;

module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

  // the music section of the core as shipped, run against a recording AudioContext
  function section() {
    const core = read('www/lib/chogan.js');
    const at = core.indexOf('  var TRACKS = [');
    const end = core.indexOf('  Chogan.audio = audioApi;', at);
    return at > 0 && end > at ? core.slice(at, end) : null;
  }
  function player(settings) {
    const src = section();
    if (!src) return null;
    const sources = [];
    const gains = [];
    const param = (v) => {
      const p = { value: v, events: [] };
      const put = (kind) => (value, time) => { p.events.push({ kind, value, time }); };
      p.setValueAtTime = put('set');
      p.linearRampToValueAtTime = put('lin');
      p.exponentialRampToValueAtTime = put('exp');
      p.cancelScheduledValues = () => {};
      return p;
    };
    const node = (kind, extra) => Object.assign({ kind, to: null, connect(n) { this.to = n; }, disconnect() { this.to = null; } }, extra);
    const sourceNode = (kind, extra) => {
      const n = node(kind, Object.assign({ startAt: null, stopAt: null, start(t) { this.startAt = t; sources.push(this); }, stop(t) { this.stopAt = t; } }, extra));
      return n;
    };
    const AC = {
      currentTime: 0, sampleRate: 8000, state: 'running', resume() {},
      createOscillator: () => sourceNode('osc', { type: 'sine', frequency: param(0) }),
      createBufferSource: () => sourceNode('noise', { buffer: null, loop: false }),
      createBiquadFilter: () => node('filter', { type: 'lowpass', frequency: param(0), Q: param(1) }),
      createGain: () => { const g = node('gain', { gain: param(1) }); gains.push(g); return g; },
      createBuffer: (c, len) => { const data = new Float32Array(len); return { getChannelData: () => data }; }
    };
    const musBus = node('musBus', { gain: param(0) });
    const sfxBus = node('sfxBus', { gain: param(0.5) });
    let tick = null;
    let saves = 0;
    const MathStub = Object.create(Math);
    MathStub.random = () => 0; // every optional note plays, so the loudness measured is the worst
    const ctx = {
      Chogan: {}, Math: MathStub, AC, musBus, sfxBus, audioReady: true, SFX: {},
      state: { settings: Object.assign({ music: true, sfx: false, musicTrack: 'auto' }, settings) },
      saveSettings: () => { saves++; }, ensureAudio: () => AC, now: () => AC.currentTime,
      setInterval: (f) => { tick = f; return 1; }, clearInterval: () => { tick = null; }
    };
    vm.createContext(ctx);
    vm.runInContext(src + '\nthis.x = { TRACKS: TRACKS, MOOD_TRACK: MOOD_TRACK, music: music, audioApi: audioApi };', ctx);
    return {
      ctx, AC, musBus, sources, gains, A: ctx.x.audioApi, TRACKS: ctx.x.TRACKS, MOOD_TRACK: ctx.x.MOOD_TRACK, music: ctx.x.music,
      saves: () => saves,
      run(seconds) { for (let s = 0; s < seconds && tick; s += 0.12) { AC.currentTime += 0.12; tick(); } }
    };
  }
  // the gain that shapes a source, and the bus its chain ends on
  function voice(s) {
    let n = s.to;
    while (n && n.kind === 'filter') n = n.to;
    const env = n;
    while (n && n.kind === 'gain') n = n.to;
    const events = env && env.kind === 'gain' ? env.gain.events : [];
    const peak = Math.max(0, ...events.map((e) => e.value));
    return { peak, bus: n && n.kind, start: s.startAt, end: s.loop ? Infinity : Math.max(0, ...events.map((e) => e.time)) };
  }
  function loudest(voices) {
    let max = 0;
    for (const a of voices) {
      const t = a.start + 1e-6;
      let sum = 0;
      for (const b of voices) if (b.start <= t && b.end > t) sum += b.peak;
      max = Math.max(max, sum);
    }
    return max;
  }

  function testMusicTrackDefault() {
    head('Choosing the music: the setting and the track table (#1526)');
    const core = read('www/lib/chogan.js');
    const defs = core.match(/var DEFAULT_SETTINGS = \{[\s\S]*?\n {2}\};/);
    ok(!!defs && /\bmusic: true,/.test(defs[0]), 'the music on/off switch is still a boolean setting');
    ok(!!defs && /\bmusicTrack: 'auto'/.test(defs[0]), 'the chosen track defaults to auto');
    const p = player();
    ok(!!p, 'chogan.js has a TRACKS table and the audio API to run');
    if (p) {
      ok(p.TRACKS.map((t) => t.id).join() === IDS.join(), 'the ten tracks in their order (got: ' + p.TRACKS.map((t) => t.id).join() + ')');
      ok(Array.isArray(p.ctx.Chogan.musicTracks) && p.ctx.Chogan.musicTracks.join() === IDS.join(), 'Chogan.musicTracks lists the same ids');
      for (const t of p.TRACKS) {
        ok(t.root > 0 && t.bpm > 0 && t.air > 0 && t.air <= 0.26 && t.scale.length >= 5 && t.chords.length > 0, t.id + ' has a root, tempo, scale, chords and a bus level');
      }
      for (const id of Object.keys(LEGACY)) {
        const t = Object.assign({}, p.TRACKS.find((x) => x.id === id));
        delete t.id;
        ok(JSON.stringify(Object.keys(t).sort().map((k) => [k, t[k]])) === JSON.stringify(Object.keys(LEGACY[id]).sort().map((k) => [k, LEGACY[id][k]])),
          id + ' keeps the parameters it had as a mood');
      }
      ok(JSON.stringify(Object.keys(p.MOOD_TRACK).sort().map((k) => [k, p.MOOD_TRACK[k]])) === JSON.stringify(Object.keys(MAP).sort().map((k) => [k, MAP[k]])),
        'each old mood points at its own track');
    }
    const moods = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const f = dir + '/' + e.name;
        if (e.isDirectory()) walk(f);
        else if (/\.(html|js)$/.test(e.name)) for (const m of read(f).matchAll(/(?:\bmood:\s*|audio\.music\()'([^']*)'/g)) moods.push(m[1]);
      }
    };
    walk('www');
    walk('template');
    ok(moods.length > 50, 'the moods asked for in www and the template were collected (' + moods.length + ')');
    const stray = [...new Set(moods)].filter((m) => !(p && Object.prototype.hasOwnProperty.call(p.MOOD_TRACK, m)));
    ok(!stray.length, 'every mood a page asks for has a track' + (stray.length ? ' (missing: ' + stray.join() + ')' : ''));
  }

  function testMusicTrackChoice() {
    head('Choosing the music: auto, a chosen track, silent pages (#1526)');
    let p = player();
    ok(!!p, 'the music section can be run');
    if (p) {
      for (const mood of Object.keys(MAP)) {
        p = player();
        p.A.music(mood);
        ok(p.music.mood.id === MAP[mood], 'auto plays ' + MAP[mood] + ' on a ' + mood + ' page');
        p = player({ musicTrack: 'santur' });
        p.A.music(mood);
        ok(p.music.mood.id === 'santur', 'a chosen track plays on a ' + mood + ' page too');
      }
      for (const bad of ['nope', 'toString', '__proto__', 7, undefined]) {
        p = player({ musicTrack: bad });
        p.A.music('sudoku');
        ok(p.music.mood.id === 'calm' && p.A.track() === 'auto', 'an unknown choice (' + String(bad) + ') plays as auto');
        ok(p.ctx.state.settings.musicTrack === bad && p.saves() === 0, 'and the save is not rewritten (' + String(bad) + ')');
      }
      // a page without a mood never calls music()
      p = player();
      p.A.setTrack('rain');
      p.A.unlock();
      p.A.setMusic(false);
      p.A.setMusic(true);
      p.A.setTrack('auto');
      p.run(5);
      ok(!p.music.playing && p.sources.length === 0, 'a page that never asked for music stays silent (' + p.sources.length + ' notes)');
      p = player({ music: false });
      p.A.music('menu');
      p.A.setTrack('cafe');
      ok(p.A.track() === 'cafe' && p.saves() === 1, 'choosing a track saves it');
      ok(p.ctx.state.settings.music === false && !p.music.playing && p.sources.length === 0, 'choosing does not turn music on');
      p = player();
      p.A.music('menu');
      p.A.setTrack('arcade');
      ok(p.music.playing && p.music.mood.id === 'arcade' && p.A.track() === 'arcade', 'choosing with music on restarts it with that track');
      p.A.setTrack('auto');
      ok(p.music.mood.id === 'garden', 'back to auto plays the page\'s own tune again');
      p.A.setTrack('toString');
      ok(p.ctx.state.settings.musicTrack === 'auto', 'setTrack stores only a known id');

      p = player({ musicTrack: 'rain' });
      p.A.music('menu');
      p.run(2);
      const bed = p.sources.find((s) => s.kind === 'noise' && s.loop);
      ok(!!bed && bed.stopAt === null, 'rain has a looping noise bed');
      const old = bed && bed.to;
      let out = bed;
      while (out && out.to && out.to !== p.musBus) out = out.to;
      p.A.setTrack('arcade');
      const dip = out && out.gain && out.gain.events[out.gain.events.length - 1];
      ok(!!old && !!dip && dip.value <= 0.001 && dip.time <= p.AC.currentTime + 0.15, 'switching tracks fades the old notes out before the new ones start');
      ok(!!bed && bed.stopAt !== null && bed.stopAt <= p.AC.currentTime + 0.2, 'and stops the rain');
      p = player({ musicTrack: 'rain' });
      p.A.music('menu');
      p.run(2);
      p.A.stopMusic(0.25);
      const bed2 = p.sources.find((s) => s.kind === 'noise' && s.loop);
      ok(!!bed2 && bed2.stopAt !== null && bed2.stopAt <= p.AC.currentTime + 0.35, 'stopMusic stops the rain source');
      p.A.music('menu');
      ok(p.sources.filter((s) => s.kind === 'noise' && s.loop && s.stopAt === null).length === 1, 'starting again makes exactly one new rain bed');

      // the default must sound as before: stopping or restarting the same tune leaves its notes alone
      p = player();
      p.A.music('menu');
      p.run(2);
      const run = p.sources[0].to.to;
      p.A.stopMusic(0.25);
      p.A.music('menu');
      p.run(1);
      p.A.music('menu');
      ok(!!run && run.to === p.musBus && run.gain.events.length === 0 && p.sources[p.sources.length - 1].to.to === run,
        'stopping and restarting the same tune adds no fade of its own');
      p.A.stopMusic(0.25);
      p.A.setTrack('arcade');
      ok(!!run && run.gain.events.length > 0, 'a tune changed after stopping still fades the old notes');
    }
  }

  function testMusicTrackRender() {
    head('Choosing the music: every track makes sound within the limits (#1526)');
    ok(!!player(), 'the music section can be run');
    const shapes = new Set();
    for (const id of IDS) {
      const p = player({ musicTrack: id });
      if (!p) break;
      p.A.music('menu');
      p.run(40);
      const oscs = p.sources.filter((s) => s.kind === 'osc');
      const noises = p.sources.filter((s) => s.kind === 'noise');
      ok(oscs.length >= 20, id + ' schedules notes (' + oscs.length + ' in 40 s)');
      const freqs = oscs.map((s) => s.frequency.value);
      const low = LEGACY[id] ? 85 : 109.9;
      ok(freqs.every((f) => f >= low && f <= 4000), id + ' stays in range (' + Math.min(...freqs).toFixed(0) + '-' + Math.max(...freqs).toFixed(0) + ' Hz)');
      const voices = p.sources.map(voice);
      ok(voices.every((v) => v.peak > 0 && v.bus === 'musBus'), id + ' plays every voice on the music bus, with sound effects off');
      const sum = loudest(voices);
      const air = p.music.mood.air;
      ok(sum <= PEAK + 1e-9 && sum * air <= LOUD + 1e-9, id + ' is no louder than the old tunes (' + sum.toFixed(3) + ' x ' + air + ')');
      ok(['rain', 'arcade', 'cafe'].includes(id) === noises.length > 0, id + ' uses noise only if it is rain or has percussion (' + noises.length + ')');
      shapes.add(JSON.stringify(oscs.slice(0, 12).map((s) => [s.type, Math.round(s.frequency.value), Math.round(s.startAt * 100)])));
    }
    ok(shapes.size === IDS.length, 'no two tracks open with the same notes (' + shapes.size + ' of ' + IDS.length + ')');
  }

  // 'track-<id>', not 'track_<id>': a key of the shape word_word is a plural form (#1371)
  function testMusicTrackStrings() {
    head('Choosing the music: the Profile row and its names (#1526)');
    const html = read('www/index.html');
    const block = html.match(/\n {2}C\.strings\((\{[\s\S]*?\n {2}\})\);/);
    ok(!!block, 'the menu\'s own strings were found');
    const all = block ? vm.runInNewContext('(' + block[1] + ')') : {};
    ok(LOCALE_CODES.length >= 13, 'there are locales to check (' + LOCALE_CODES.length + ')');
    const keys = ['musicTrack', 'trackAuto'].concat(IDS.map((id) => 'track-' + id));
    for (const code of LOCALE_CODES) {
      const missing = keys.filter((k) => !(all[code] && typeof all[code][k] === 'string' && all[code][k].trim()));
      ok(!missing.length, code + ' names the row and every track' + (missing.length ? ' (missing: ' + missing.join() + ')' : ''));
    }
    ok(IDS.every((id) => html.includes('C.t(\'track-' + id + '\')')), 'each track name is read by a literal key');
    const from = html.indexOf('function settingsCard()');
    const card = from > 0 ? html.slice(from, html.indexOf('function stepHello()', from)) : '';
    const at = card.indexOf('C.audio.setMusic(v)');
    const row = card.indexOf('musicTrackRow()');
    ok(at > 0 && row > at, 'the settings card has the track row');
    ok(/if \(o\.icon === 'music'\) card\.appendChild\(musicTrackRow\(\)\)/.test(card), 'directly under the Music switch');
    const fn = html.match(/function musicTrackRow\(\) \{[\s\S]*?\n {2}\}/);
    ok(!!fn && /C\.ui\.segmented\(/.test(fn[0]) && /ch-seg--wrap/.test(fn[0]) && /C\.audio\.setTrack\(/.test(fn[0]), 'it is a wrapping segmented control that sets the track');
    const prefs = html.slice(html.indexOf('function stepPrefs()'), html.indexOf('var WELCOME_STEPS'));
    ok(prefs.length > 100 && !/musicTrackRow|setTrack/.test(prefs), 'the welcome step does not ask for it');
  }

  return { testMusicTrackDefault, testMusicTrackChoice, testMusicTrackRender, testMusicTrackStrings };
};
