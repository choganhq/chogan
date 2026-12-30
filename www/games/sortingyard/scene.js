// Sorting Yard's drawing: low-poly models and the scene, seen by a fixed tilted camera (the 2.5D look). All of it is
// drawn in code. The colours are the game's own: a board has to look the same in the light and the dark theme.
(function () {
  'use strict';
  const G = window.YardGL, Sim = window.YardSim, { HW, MOUTH, DEPTH } = Sim;
  const KINDS = [
    { name: 'red', c: '#dd1f2a' }, { name: 'blue', c: '#1f62e6' }, { name: 'yellow', c: '#ffdc24' },
    { name: 'green', c: '#23a14b' }, { name: 'purple', c: '#8a3fc7' }, { name: 'pink', c: '#ff8cc6' },
    { name: 'orange', c: '#ff8a1c' }, { name: 'aqua', c: '#1fd0cf' }, { name: 'white', c: '#fbfaf3' }, { name: 'black', c: '#2a2c35' },
    { name: 'lime', c: '#b4e61e' }, { name: 'brown', c: '#8a4f2c' }
  ];

  // ---------- tiny modelling kit: every model is one mesh with painted points ----------
  let small = false;   // the little ones are seen by the hundred, so they get fewer faces
  const box = G.box, rock = G.rock, shade = G.shade;
  const cyl = (a, b, h, s = 12) => G.tube(a, b, h, small ? Math.min(s, 8) : s);
  const ball = (r, w = 12, h = 9) => G.orb(r, small ? r < .1 ? 4 : Math.min(w, 8) : w, small ? r < .1 ? 3 : Math.min(h, 5) : h);
  const cone = (r, h, s = 10) => G.tube(0, r, h, s);
  const hoop = (r, t, arc = Math.PI * 2) => G.hoop(r, t, arc);
  const P = (geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => ({ geo, color, pos, rot, scl });
  const at = (parts, x, y, z, ry = 0, s = 1) => { const m = G.place([x, y, z], [0, ry, 0], [s, s, s]); return parts.map(p => Object.assign({}, p, { m: p.m ? G.mul(m, p.m) : m })); };
  const quadUp = (x, z) => ({ p: [-x, 0, -z, -x, 0, z, x, 0, z, -x, 0, -z, x, 0, z, x, 0, -z], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0] });
  const SKIN = ['#f2c49b', '#8d5a3b', '#d99f6f', '#f6d3b3', '#6f4630', '#c58a5c'];

  // ---------- the things that move around the track (front is +z) ----------
  const ITEM = {
    west(k) {
      const c = KINDS[k].c, d = shade(c, -.28), skin = SKIN[k % 6], y = 1.08;
      const a = [P(cyl(.2, .43, .78), c, [0, .45, 0]), P(cyl(.44, .44, .08), d, [0, .1, 0]), P(ball(.29), skin, [0, .98, 0]), P(ball(.05, 6, 5), '#2b1a12', [-.1, 1, .27]), P(ball(.05, 6, 5), '#2b1a12', [.1, 1, .27]),
        P(ball(.11, 8, 6), skin, [-.36, .5, .1]), P(ball(.11, 8, 6), skin, [.36, .5, .1])];
      const hats = [
        [P(cyl(.52, .52, .06, 16), c, [0, y + .06, 0]), P(cyl(.22, .29, .28), c, [0, y + .2, 0]), P(cyl(.3, .3, .07), d, [0, y + .11, 0])],
        [P(ball(.38), c, [0, y - .06, -.08], [0, 0, 0], [1, .95, .95]), P(cyl(.4, .36, .1, 14), shade(c, .35), [0, y - .02, .14], [Math.PI / 2 - .3, 0, 0])],
        [P(cyl(.42, .42, .05, 16), c, [0, y + .06, 0]), P(cyl(.29, .27, .46), c, [0, y + .3, 0]), P(cyl(.3, .3, .08), d, [0, y + .14, 0])],
        [P(cyl(.62, .56, .07, 18), c, [0, y + .05, 0]), P(cone(.27, .4), c, [0, y + .26, 0]), P(cyl(.25, .29, .07), d, [0, y + .12, 0])],
        [P(ball(.33), c, [0, y + .02, 0], [0, 0, 0], [1, .6, 1]), P(cyl(.24, .24, .05), d, [0, y - .02, .24], [.15, 0, 0])]
      ];
      return a.concat(hats[k % 5], P(box(.44, .4, .2), '#7a4a28', [0, .58, -.28]), P(cyl(.1, .1, .56, 8), '#d9c39a', [0, .84, -.3], [0, 0, Math.PI / 2]));
    },
    post(k) {   // a delivery man with a box in his arms, all in his colour
      const c = KINDS[k].c, d = shade(c, k === 9 ? .3 : -.28), skin = SKIN[(k * 5 + 3) % 6], y = 1, tape = k === 8 ? '#e0352f' : '#fff3d6', pants = '#2f3b52';
      const a = [P(cyl(.11, .12, .34, 7), pants, [-.15, .2, 0]), P(cyl(.11, .12, .34, 7), pants, [.15, .2, 0]), P(box(.18, .12, .3), '#2a211c', [-.15, .06, .05]), P(box(.18, .12, .3), '#2a211c', [.15, .06, .05]), P(cyl(.26, .33, .54), c, [0, .6, -.05]), P(ball(.28), skin, [0, y, -.05]), P(ball(.05, 6, 5), '#1d1512', [-.1, y + .02, .21]), P(ball(.05, 6, 5), '#1d1512', [.1, y + .02, .21])];
      for (const x of [-.36, .36]) a.push(P(cyl(.08, .1, .5, 7), c, [x, .64, .2], [1.25, 0, 0]), P(ball(.09, 7, 5), skin, [x, .54, .46]));
      const v = [
        [P(box(.68, .52, .5), c, [0, .62, .52]), P(box(.16, .54, .52), tape, [0, .62, .52])],
        [P(box(.6, .36, .46), c, [0, .54, .5]), P(box(.62, .1, .48), tape, [0, .54, .5]), P(box(.46, .28, .4), d, [0, .86, .5]), P(box(.12, .3, .42), tape, [0, .86, .5])],
        [P(box(.84, .3, .5), c, [0, .56, .52]), P(box(.14, .32, .52), tape, [-.2, .56, .52]), P(box(.14, .32, .52), tape, [.2, .56, .52])],
        [P(cyl(.29, .29, .6, 12), c, [0, .62, .52]), P(cyl(.31, .31, .1, 12), d, [0, .9, .52]), P(cyl(.3, .3, .1, 12), tape, [0, .6, .52])],
        [P(box(.54, .66, .46), c, [0, .66, .5]), P(box(.56, .12, .48), tape, [0, .78, .5]), P(box(.12, .68, .48), tape, [0, .66, .5])]
      ];
      const cap = k % 2 ? [P(ball(.31), c, [0, y + .08, -.07], [0, 0, 0], [1, .9, 1]), P(box(.42, .05, .26), d, [0, y + .12, .24], [.1, 0, 0])] : [P(cyl(.36, .3, .16, 14), c, [0, y + .28, -.06]), P(cyl(.3, .3, .1, 14), d, [0, y + .16, -.05]), P(box(.42, .05, .24), '#22262e', [0, y + .14, .24], [.15, 0, 0])];
      return a.concat(cap, v[k % 5]);
    },
    air(k) {
      const c = KINDS[k].c, d = shade(c, -.3), skin = SKIN[(k * 5 + 1) % 6], hair = ['#3a2418', '#17130f', '#a0632c', '#d9b060', '#5b3420'][k % 5], y = 1;
      const a = [P(cyl(.13, .15, .3), '#33415c', [-.14, .16, 0]), P(cyl(.13, .15, .3), '#33415c', [.14, .16, 0]), P(cyl(.24, .37, .62), c, [0, .58, 0]), P(ball(.29), skin, [0, y, 0]), P(ball(.05, 6, 5), '#1d1512', [-.1, y + .02, .27]), P(ball(.05, 6, 5), '#1d1512', [.1, y + .02, .27]), P(cyl(.08, .1, .44, 8), c, [-.34, .58, .06], [-.35, 0, -.25]), P(cyl(.08, .1, .44, 8), c, [.34, .58, .06], [-.35, 0, .25])];
      const h = [
        [P(ball(.33), c, [0, y + .07, -.02], [0, 0, 0], [1, .9, 1]), P(cyl(.24, .24, .05), d, [0, y + .1, .26]), P(box(.56, .6, .28), d, [0, .66, -.32])],
        [P(ball(.33), hair, [0, y + .06, -.06]), P(ball(.17), hair, [0, y + .38, -.12]), P(cyl(.34, .34, .09, 14), c, [0, y + .16, -.05], [-.3, 0, 0]), P(box(.24, .5, .4), c, [.48, .36, -.14]), P(box(.04, .4, .2), '#dfe6ee', [.48, .78, -.14])],
        [P(cyl(.58, .62, .06, 18), c, [0, y + .12, 0]), P(ball(.3), c, [0, y + .14, 0], [0, 0, 0], [1, .85, 1]), P(cyl(.31, .31, .07), d, [0, y + .2, 0]), P(box(.5, .4, .2), d, [0, .62, -.28])],
        [P(ball(.33), c, [0, y + .06, -.02]), P(ball(.12), shade(c, .5), [0, y + .43, 0]), P(cyl(.34, .34, .12, 14), shade(c, .35), [0, y + .08, 0]), P(box(.24, .5, .4), d, [.48, .36, -.14]), P(box(.04, .4, .2), '#dfe6ee', [.48, .78, -.14])],
        [P(ball(.33), hair, [0, y + .06, -.05]), P(ball(.13), c, [-.32, y, 0]), P(ball(.13), c, [.32, y, 0]), P(G.hoop(.33, .05, Math.PI), c, [0, y + .02, 0]), P(box(.6, .64, .3), c, [0, .68, -.33]), P(box(.4, .26, .08), d, [0, .56, -.5])]
      ];
      return a.concat(h[k % 5]);
    }
  };

  // ---------- containers. z=0 is the open end at the track, +z points away ----------
  const wheel = (x, z, r, c, hub) => [P(cyl(r, r, .16, 14), c, [x, r, z], [0, 0, Math.PI / 2]), P(cyl(r * .72, r * .72, .18, 14), hub, [x, r, z], [0, 0, Math.PI / 2]), P(cyl(r * .22, r * .22, .24, 8), c, [x, r, z], [0, 0, Math.PI / 2])];
  // painted lines on the floor mark the four slots
  const slots = c => [1.05, 2.05, 3.05].map(z => P(box(1.46, .03, .07), c, [0, .61, z]));
  // black and yellow stripes: this one empties completely
  const hazard = (x, y) => [-x, x].flatMap(X => Array.from({ length: 12 }, (_, i) => P(box(.2, .4, .36), i % 2 ? '#1d1d22' : '#ffd21f', [X, y, .2 + i * .36])));
  const BOXES = {
    west(sp, dump) {
      const w = '#a8642f', dk = '#7a431d', side = sp == null ? w : KINDS[sp].c, a = [P(box(1.6, .16, 4.15), '#c98a4b', [0, .52, 2.1]), ...slots('#9a5f2c')];
      for (const x of [-.82, .82]) a.push(P(box(.12, .3, 4.15), side, [x, .74, 2.1]), P(box(.13, .1, 4.2), sp == null ? '#c17a3d' : shade(side, .3), [x, .94, 2.1]), P(box(.14, .5, .12), dk, [x, .74, .1]), P(box(.14, .5, .12), dk, [x, .74, 1.45]), P(box(.14, .5, .12), dk, [x, .74, 2.8]));
      a.push(P(box(1.76, .46, .12), side, [0, .8, 4.15]));
      for (const x of [-.94, .94]) a.push(...wheel(x, .9, .55, '#5b3115', '#d9a366'), ...wheel(x, 3.4, .46, '#5b3115', '#d9a366'));
      const cv = sp == null ? '#fff4dc' : shade(side, .45);
      a.push(P(G.tube(.86, .86, .55, 14, false, -Math.PI / 2, Math.PI), cv, [0, .78, 4.42], [-Math.PI / 2, 0, 0], [1, 1, .72]));
      for (const x of [-.4, .4]) {
        const h = x < 0 ? '#8a4b22' : '#5c3420', m = '#2e1a10';
        a.push(P(ball(.34), h, [x, .78, 5.5], [0, 0, 0], [.85, .85, 1.5]), P(cyl(.13, .2, .5, 8), h, [x, 1.08, 6], [.7, 0, 0]), P(ball(.17), h, [x, 1.28, 6.24], [.5, 0, 0], [.85, .85, 1.5]), P(box(.07, .42, .22), m, [x, 1.2, 5.9], [.7, 0, 0]), P(cyl(.04, .07, .5, 6), m, [x, .75, 4.96], [-.4, 0, 0]));
        for (const [dx, dz] of [[-.13, -.32], [.13, -.32], [-.13, .32], [.13, .32]]) a.push(P(cyl(.07, .06, .56, 6), h, [x + dx, .28, 5.5 + dz]));
      }
      a.push(P(box(.08, .08, 1.7), dk, [0, .55, 5]));
      return dump ? a.concat(hazard(.83, .8)) : a;
    },
    post(sp, dump) {
      const body = sp == null ? '#ffffff' : KINDS[sp].c, trim = sp == null ? '#f2542d' : shade(body, sp === 8 ? -.3 : .4), a = [P(box(1.7, .16, 4.2), '#8c98a6', [0, .52, 2.1]), ...slots('#66727f'), P(box(1.5, .2, 5.4), '#30363f', [0, .36, 2.8])];
      for (const x of [-.86, .86]) a.push(P(box(.12, .46, 4.2), body, [x, .74, 2.1]), P(box(.13, .14, 4.2), trim, [x, .7, 2.1]));
      a.push(P(box(1.84, .7, .12), body, [0, .84, 4.2]));
      a.push(P(box(1.7, .8, 1.15), body, [0, .82, 4.95]), P(box(1.5, .3, .8), body, [0, 1.3, 4.78]), P(box(1.4, .3, .06), '#24435c', [0, 1.27, 5.2], [-.35, 0, 0]), P(box(1.72, .16, 1.17), trim, [0, .72, 4.95]), P(box(1.74, .16, .14), '#3b424c', [0, .44, 5.56]));
      for (const x of [-.6, .6]) a.push(P(cyl(.13, .13, .06, 10), '#ffe58a', [x, .84, 5.54], [Math.PI / 2, 0, 0]), P(box(.24, .1, .08), '#e0352f', [x, .5, -.02]));
      for (const x of [-.8, .8]) for (const z of [.95, 4.9]) a.push(...wheel(x, z, .4, '#20242b', '#c9d1da'));
      return dump ? a.concat(hazard(.87, .84)) : a;
    },
    air(sp, dump) {
      const body = sp == null ? '#ffffff' : shade(KINDS[sp].c, .12), trim = sp == null ? '#1f6fd1' : shade(KINDS[sp].c, sp === 8 ? -.35 : -.3), a = [P(box(1.5, .14, 4.3), '#aebccb', [0, .53, 2.15]), ...slots('#7f90a1')];
      a.push(P(G.tube(.93, .93, 4.3, 18, false, -Math.PI / 2, Math.PI), body, [0, .66, 2.15], [Math.PI / 2, 0, 0], [1, 1, .55]));
      for (const x of [-.88, .88]) { a.push(P(box(.12, .34, 4.3), body, [x, .78, 2.15]), P(box(.14, .1, 4.3), trim, [x, .72, 2.15])); for (let z = .5; z < 4.2; z += .5) a.push(P(box(.15, .13, .2), '#24435c', [x, .87, z])); }
      a.push(P(G.orb(.93, 18, 8, Math.PI / 2), body, [0, .74, 4.28], [Math.PI / 2, 0, 0], [1, 1.5, .72]), P(box(1.7, .66, .08), trim, [0, .92, 4.26]), P(box(1, .16, .3), '#24435c', [0, 1.18, 5.05], [.55, 0, 0]), P(ball(.3, 10, 8), trim, [0, .72, 5.6], [0, 0, 0], [1, .9, 1]));
      for (const s of [-1, 1]) {
        a.push(P(box(.24, .1, 1.05), '#dfe7ef', [s * .98, .62, 2.35], [0, s * .32, 0]), P(box(.14, .13, 1), trim, [s * 1.04, .63, 2.3], [0, s * .32, 0]), P(cyl(.2, .17, .7, 12), '#6d7a89', [s * .92, .34, 2.8], [Math.PI / 2, 0, 0]));
        a.push(P(box(.1, .32, .7), trim, [s * 1, .98, .42], [-.2, 0, 0]), P(cyl(.16, .16, .14, 10), '#20242b', [s * .5, .16, 1.9], [0, 0, Math.PI / 2]));
      }
      a.push(P(cyl(.16, .16, .14, 10), '#20242b', [0, .16, 4.6], [0, 0, Math.PI / 2]));
      return dump ? a.concat(hazard(.89, .86)) : a;
    }
  };

  // wings, for whoever has free space on both sides. They slide out of the hull. The spaceships carry rockets on theirs.
  const WINGS = {
    air: sp => { const body = sp == null ? '#ffffff' : shade(KINDS[sp].c, .12), trim = sp == null ? '#1f6fd1' : shade(KINDS[sp].c, sp === 8 ? -.35 : -.3); return [-1, 1].flatMap(s => [P(box(1.5, .1, .95), body, [s * 1.3, .66, 2.55], [0, s * .3, 0]), P(box(1.5, .11, .2), trim, [s * 1.36, .66, 2.2], [0, s * .3, 0]), P(box(.12, .34, .6), trim, [s * 2, .82, 2.3]), P(cyl(.2, .17, .7, 12), '#6d7a89', [s * 1.42, .42, 2.75], [Math.PI / 2, 0, 0]), P(cyl(.21, .21, .1, 12), trim, [s * 1.42, .42, 3.12], [Math.PI / 2, 0, 0])]); },
    space: sp => { const c = sp == null ? '#eef1fb' : KINDS[sp].c, t = sp == null ? '#7b5cf0' : shade(c, sp === 8 ? -.35 : -.3); return [-1, 1].flatMap(s => [P(box(1.4, .12, 1.3), c, [s * 1.25, .62, 2.3], [0, s * .42, 0]), P(box(1.4, .13, .24), t, [s * 1.3, .62, 2.85], [0, s * .42, 0]), P(cyl(.24, .24, 1.3, 12), t, [s * 1.86, .66, 1.75], [Math.PI / 2, 0, 0]), P(cone(.24, .5, 12), c, [s * 1.86, .66, 2.65], [Math.PI / 2, 0, 0]), P(cyl(.22, .32, .3, 12), '#5a6188', [s * 1.86, .66, .98], [Math.PI / 2, 0, 0]), P(cone(.24, .7, 10), '#ff8a1f', [s * 1.86, .66, .55], [-Math.PI / 2, 0, 0]), P(cone(.14, .45, 8), '#ffe58a', [s * 1.86, .72, .62], [-Math.PI / 2, 0, 0])]); }
  };

  // covers that close over a sorted container, in the colour it holds
  const half = (r, l, y, z, c, sy = 1) => P(G.tube(r, r, l, 16, false, -Math.PI / 2, Math.PI), c, [0, y, z], [-Math.PI / 2, 0, 0], [1, 1, sy]);
  const LID = {
    west: k => { const c = KINDS[k].c, d = shade(c, k === 9 ? .3 : -.22); return [half(.84, 4, .9, 2.08, c, .95), ...[.12, 1.4, 2.7, 4.02].map(z => half(.88, .12, .9, z, d, .96))]; },
    post: k => { const c = KINDS[k].c, d = shade(c, k === 9 ? .3 : -.22); return [P(box(1.86, .72, 4.24), c, [0, 1.3, 2.1]), P(box(1.7, .06, 4.06), shade(c, .18), [0, 1.68, 2.1]), ...[.7, 1.65, 2.6, 3.55].map(z => P(box(1.9, .74, .08), d, [0, 1.3, z]))]; },
    air: k => { const c = KINDS[k].c, d = shade(c, k === 9 ? .3 : -.22); return [half(.93, 4.3, .84, 2.15, c, .8), ...[.1, 4.2].map(z => half(.96, .14, .84, z, d, .81)), P(box(.3, .06, 4), shade(c, .35), [0, 1.57, 2.15])]; }
  };

  // what a tunnel runs through: a mountain, a building, or a highway above. q: middle and half sizes of its plot
  // clear: is this spot, with this much round it, off the road?
  function landmark(th, q, rnd, clear) {
    const a = [], X = q.hx, Z = q.hz, put = (g, c, x, y, z, r, s) => a.push(P(g, c, [q.x + x, y, q.z + z], r, s));
    if (q.style === 0) {
      const C = THEMES[th].hill;
      // one row of big peaks along the longer side, each a stack of rough rings, with foothills in the corners
      const long = Math.max(X, Z), r = Math.min(X, Z), n = Math.max(1, Math.round(long / r * 1.15)), gapU = n > 1 ? (long - r) * 2 / (n - 1) : 0;
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? -long + r + i * gapU : 0, w = (rnd() - .5) * r * .25, x = X >= Z ? u : w, z = X >= Z ? w : u, h = (n > 2 && i !== n >> 1 ? 2.1 : 2.7) + rnd() * .35; let y = 0, t = rnd() * 3;
        for (const [a, b, f, c] of [[.8, 1.1, .34, C[0]], [.52, .82, .3, C[1]], [.27, .55, .22, C[2]], [.03, .29, .2, C[3]]]) { put(cyl(r * a, r * b, h * f, 8), c, x, y + h * f / 2, z, [0, t, 0]); y += h * f; t += .3; }
        for (let k = 0; k < 4; k++) { const e = k * 1.57 + rnd(); put(rock(r * .3), C[1], x + Math.cos(e) * r * .55, h * .42, z + Math.sin(e) * r * .55, [rnd() * 3, rnd() * 3, 0], [1, 1.2, 1]); }
      }
      if (n < 2) for (const u of [-1, 1]) for (const w of [-1, 1]) { const t = [rnd() * 3, rnd() * 3, 0]; if (clear(q.x + u * X * .8, q.z + w * Z * .8, r * .46)) put(rock(r * .42), C[0], u * X * .8, .3, w * Z * .8, t, [1.1, 1, 1.1]); }
      for (let k = 0; k < 7; k++) { const s = rnd() < .5, u = rnd() < .5 ? 1 : -1, w = (rnd() < .5 ? 1 : -1) * (.62 + rnd() * .34), g = .45 + rnd() * .35, t = [rnd() * 3, rnd() * 3, 0], x = s ? u * X * .96 : w * X, z = s ? w * Z : u * Z * .96; if (clear(q.x + x, q.z + z, g * 1.2)) put(rock(g), C[k & 1], x, .25, z, t, [1.2, .9, 1]); }
    } else if (THEMES[th].bare) {   // a plain block with a lid
      const C = THEMES[th].house; put(box(X * 2, 1.5, Z * 2), C[0], 0, .75, 0); put(box(X * 2 + .2, .16, Z * 2 + .2), C[1], 0, 1.55, 0);
    } else if (q.style === 1) {
      const C = THEMES[th].house, roof = THEMES[th].roof, h = 1.75, sx = X - .2, sz = Z - .2, big = sx > sz;
      put(box(sx * 2, h, sz * 2), C[0], 0, h / 2, 0); put(box(sx * 2 + .3, .16, sz * 2 + .3), C[3], 0, h, 0);
      if (roof === 'gable') { const l = Math.max(sx, sz) * 2 + .2, w = Math.min(sx, sz); for (const s of [-1, 1]) put(box(big ? l : w * 1.2, .14, big ? w * 1.2 : l), s < 0 ? C[1] : shade(C[1], -.15), big ? 0 : s * w * .5, h + .42, big ? s * w * .5 : 0, big ? [s * .58, 0, 0] : [0, 0, -s * .58]); }
      else if (roof === 'dome') {
        const m = Math.min(sx, sz), n = Math.max(1, Math.round(Math.max(sx, sz) / m)), step = n > 1 ? (Math.max(sx, sz) - m) * 2 / (n - 1) : 0;
        for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * step; put(G.orb(m * .86, 16, 8, Math.PI / 2), i & 1 ? C[0] : C[1], big ? u : 0, h, big ? 0 : u, [0, 0, 0], [1, .62, 1]); put(cyl(m * .9, m * .9, .14, 16), C[2], big ? u : 0, h + .1, big ? 0 : u); put(ball(.2, 8, 6), C[2], big ? u : 0, h + m * .56, big ? 0 : u); }
      } else {
        put(box(sx * 2 - .5, .12, sz * 2 - .5), C[1], 0, h + .1, 0); put(box(sx * 1.2, .5, sz * 1.2), th === 'air' ? C[2] : C[0], 0, h + .38, 0); put(box(sx * 1.25, .1, sz * 1.25), C[3], 0, h + .66, 0);
        for (const [u, v] of [[-.72, -.72], [.72, .72]]) { put(box(.6, .35, .6), '#8c98a6', u * sx, h + .3, v * sz); put(cyl(.18, .18, .1, 10), '#5d6873', u * sx, h + .5, v * sz); }
      }
      for (const s of [-1, 1]) { for (let u = -sx + .55; u < sx - .3; u += .8) if (Math.abs(u) > 1.3 || sx > 3) put(box(.45, .5, .06), C[2], u, 1.2, s * (sz + .02)); for (let u = -sz + .55; u < sz - .3; u += .8) if (Math.abs(u) > 1.3 || sz > 3) put(box(.06, .5, .45), C[2], s * (sx + .02), 1.2, u); }
    } else {
      // a highway that crosses over the loop and runs on past both edges of the map
      const c = THEMES[th].cross, h = 1.4, L = 80, w = X * 2;
      put(box(w - .2, h, L), c[0], 0, h / 2, 0); put(box(w, .12, L), c[1], 0, h, 0); put(box(w - .5, .05, L), c[2], 0, h + .08, 0);
      for (let u = -L / 2; u < L / 2; u += 1.6) for (const o of [-w / 4, w / 4]) put(box(.1, .03, .8), '#fff3c9', o, h + .12, u);
      for (const o of [-.08, .08]) put(box(.07, .03, L), '#ffd84a', o, h + .12, 0);
      for (const s of [-1, 1]) for (let u = -L / 2, k = 0; u < L / 2; u += .8, k++) put(box(.16, .26, .8), k & 1 ? '#f4f1e8' : c[3], s * (X - .16), h + .2, u);
    }
    return a;
  }

  // ---------- themes ----------
  const pine = (h = 1) => [P(cyl(.14, .2, .6, 7), '#6d4526', [0, .3, 0]), P(ball(.85 * h, 9, 7), '#3f9a45', [0, 1.3 * h, 0], [0, 0, 0], [1, 1.15, 1]), P(ball(.6 * h, 8, 6), '#5bb755', [-.25, 1.75 * h, .2])];
  const cactus = [P(cyl(.24, .28, 1.7, 9), '#3f8f4f', [0, .85, 0]), P(ball(.24, 9, 6), '#3f8f4f', [0, 1.7, 0]), P(cyl(.14, .14, .5, 7), '#3f8f4f', [.4, .85, 0], [0, 0, Math.PI / 2]), P(cyl(.14, .14, .6, 7), '#4ba35c', [.62, 1.1, 0]), P(cyl(.14, .14, .4, 7), '#3f8f4f', [-.36, .6, 0], [0, 0, Math.PI / 2]), P(cyl(.14, .14, .5, 7), '#4ba35c', [-.54, .8, 0]), P(ball(.12, 6, 5), '#ff6f91', [0, 1.95, 0])];
  const rocks = [P(rock(.7), '#b5623c', [0, .3, 0], [.4, .2, 0], [1.2, .8, 1]), P(rock(.45), '#c97a4e', [.8, .2, .3], [1, .4, 0])];
  const mesa = [P(cyl(1.6, 2.1, 1.3, 9), '#b5532f', [0, .6, 0]), P(cyl(1.4, 1.6, .7, 9), '#d0703f', [0, 1.6, 0]), P(cyl(1.3, 1.35, .15, 9), '#e79a62', [0, 2, 0])];
  const barrel = [P(cyl(.3, .3, .7, 10), '#8a4f26', [0, .35, 0]), P(cyl(.33, .33, .1, 10), '#4a4038', [0, .2, 0]), P(cyl(.33, .33, .1, 10), '#4a4038', [0, .55, 0])];
  const house = (wall, roof) => [P(box(2.2, 1.4, 1.9), wall, [0, .7, 0]), P(cyl(0.01, 1.85, 1.1, 4), roof, [0, 1.92, 0], [0, Math.PI / 4, 0], [1.05, 1, .95]), P(box(.45, .8, .08), '#6b3f2a', [0, .4, .97]), P(box(.45, .4, .08), '#9fdcff', [.7, .8, .97]), P(box(.45, .4, .08), '#9fdcff', [-.7, .8, .97]), P(box(.3, .7, .3), '#9c5540', [.6, 2, -.3])];
  const chairs = [-.7, 0, .7].flatMap(x => [P(box(.58, .12, .55), '#1f6fd1', [x, .42, 0]), P(box(.58, .5, .1), '#2f86ec', [x, .7, -.3], [-.15, 0, 0])]).concat(P(box(2.1, .1, .1), '#7d8894', [0, .25, 0]), P(box(.08, .3, .5), '#7d8894', [-.9, .15, 0]), P(box(.08, .3, .5), '#7d8894', [.9, .15, 0]));
  const plant = [P(cyl(.36, .26, .5, 10), '#ffffff', [0, .25, 0]), P(ball(.45, 8, 6), '#2e9a52', [0, .8, 0]), P(ball(.32, 8, 6), '#53bd6b', [.2, 1.1, .1])];
  const tuft = (c, f) => [P(cone(.06, .34, 4), c, [0, .15, 0]), P(cone(.05, .26, 4), shade(c, .12), [.1, .12, .03], [0, 0, -.35]), P(cone(.05, .26, 4), shade(c, -.1), [-.09, .12, -.02], [0, 0, .35]), ...(f ? [P(ball(.08, 6, 4), f, [.02, .36, .02]), P(ball(.07, 6, 4), f, [.17, .28, .08])] : [])];
  const lamp = [P(cyl(.06, .09, 1.8, 6), '#3b424c', [0, .9, 0]), P(box(.6, .07, .1), '#3b424c', [.22, 1.8, 0]), P(ball(.14, 7, 5), '#ffe9a3', [.46, 1.7, 0])], bench = [P(box(1.1, .08, .4), '#a8642f', [0, .34, 0]), P(box(1.1, .3, .07), '#8a4b22', [0, .58, -.2], [-.15, 0, 0]), ...[-.42, .42].map(x => P(box(.08, .34, .36), '#3b424c', [x, .17, 0]))];
  const hydrant = [P(cyl(.17, .2, .5, 9), '#e0352f', [0, .25, 0]), P(ball(.18, 8, 5), '#e0352f', [0, .52, 0]), P(cyl(.08, .08, .56, 7), '#ffd23f', [0, .36, 0], [0, 0, Math.PI / 2])], mailbox = [P(box(.42, .5, .4), '#2b6be4', [0, .5, 0]), P(cyl(.2, .2, .42, 10), '#2b6be4', [0, .75, 0], [0, 0, Math.PI / 2]), P(box(.26, .05, .05), '#fff', [0, .7, .2]), ...[-.15, .15].map(x => P(box(.07, .26, .3), '#24303f', [x, .13, 0]))], planter = [P(box(.9, .3, .9), '#c3bcae', [0, .15, 0]), P(cyl(.07, .1, .6, 6), '#6d4526', [0, .55, 0]), P(ball(.5, 8, 6), '#4d9c49', [0, 1.15, 0]), P(ball(.32, 7, 5), '#63b558', [.16, 1.45, .1])];
  const cart = [P(box(1, .3, 1.6), '#ffce1f', [0, .4, 0]), P(box(.7, .5, .5), '#e0352f', [0, .8, .35]), P(box(.6, .4, .5), '#2b6be4', [0, .75, -.4]), ...[-.5, .5].flatMap(x => [-.5, .5].map(z => P(cyl(.18, .18, .12, 9), '#222831', [x, .18, z], [0, 0, Math.PI / 2])))];
  // a house with a pitched roof, door to the front; h is up to the eaves
  const gable = (w, h, d, wall, roof, trim = '#fff3dc', glass = '#9fdcff') => { const up = d * .38, l = Math.hypot(d / 2, up) + .2, t = Math.atan2(up, d / 2); return [P(box(w, h, d), wall, [0, h / 2, 0]), P(box(w - .1, up * .7, d * .4), wall, [0, h + up * .3, 0]), ...[-1, 1].map(s => P(box(w + .35, .13, l), s < 0 ? shade(roof, -.12) : roof, [0, h + up / 2, s * d / 4], [s * t, 0, 0])), P(box(w + .37, .1, .16), trim, [0, h + up + .04, 0]), P(box(w * .2, h * .62, .08), shade(wall, -.45), [0, h * .31, d / 2 + .02]), ...[-1, 1].map(s => P(box(w * .2, h * .34, .08), glass, [s * w * .31, h * .55, d / 2 + .02]))]; };
  const mast = (h, c, x = 0, z = 0) => [P(cyl(.05, .06, h, 6), '#dfe5ea', [x, h / 2, z]), P(box(.85, .5, .05), c, [x + .44, h - .3, z])];
  // a town building: floors of windows, and something on the roof
  const block = (w, d, n, wall, trim, top) => {
    const h = n * .72 + .25, a = [P(box(w, h, d), wall, [0, h / 2, 0]), P(box(w + .12, .12, d + .12), trim, [0, h, 0]), P(box(w - .2, .04, d - .2), shade(wall, -.22), [0, h + .07, 0]), P(box(w + .04, .62, .06), shade(trim, -.1), [0, .33, d / 2]), P(box(w * .24, .5, .08), '#2b3646', [0, .27, d / 2 + .03]), P(box(w * .8, .1, .34), trim, [0, .7, d / 2 + .16], [.25, 0, 0])], m = Math.max(2, Math.floor(w / .5));
    for (let f = 1; f < n; f++) for (let i = 0; i < m; i++) a.push(P(box(w / m * .56, .4, .06), (f + i + top) % 3 ? '#a9dcf5' : '#ffe9a3', [(i - (m - 1) / 2) * w / m, f * .72 + .42, d / 2]));
    if (top === 0) a.push(P(box(.5, .3, .5), '#c2cad2', [-w * .2, h + .2, 0]), P(cyl(.15, .15, .08, 9), '#6d7883', [-w * .2, h + .38, 0]));
    else if (top === 1) a.push(P(cyl(.3, .3, .5, 9), '#a8642f', [w * .18, h + .45, -d * .12]), P(cone(.36, .26, 9), '#7a431d', [w * .18, h + .82, -d * .12]), ...[-.16, .16].map(x => P(box(.06, .3, .06), '#4b3a2c', [w * .18 + x, h + .15, -d * .12])));
    else if (top === 2) a.push(P(box(w * .6, .1, d * .5), '#6fbf5c', [0, h + .1, 0]), P(ball(.22, 7, 5), '#4d9c49', [-w * .16, h + .28, 0]), P(ball(.18, 7, 5), '#5fb257', [w * .16, h + .25, .08]));
    else a.push(P(box(w * .4, .42, d * .4), wall, [0, h + .24, -d * .15]), P(box(w * .44, .08, d * .44), trim, [0, h + .47, -d * .15]), P(cyl(.025, .025, .8, 5), '#5a6673', [w * .3, h + .4, -d * .2]));
    return a;
  };
  const DECK = {};   // places whose containers hold everyone at more than one height
  const CENTRE = {
    west: [P(box(3.6, 1.7, 1.9), '#c9793e', [0, .85, -.5]), P(box(3.8, 1.05, .2), '#e08d4a', [0, 1.95, .45]), P(box(2.3, .5, .22), '#fff0cf', [0, 2, .56]), P(box(3.9, .12, 1), '#8a4b22', [0, 1.3, .95], [.12, 0, 0]), P(box(3.8, .14, 1.2), '#a8642f', [0, .1, .95]), ...[-1.8, -.6, .6, 1.8].map(x => P(cyl(.07, .07, 1.2, 6), '#7a431d', [x, .65, 1.4])), P(box(.7, 1, .08), '#5b2c16', [0, .62, .47]), P(box(.6, .5, .08), '#ffe08a', [-1.15, .8, .47]), P(box(.6, .5, .08), '#ffe08a', [1.15, .8, .47]), ...at(barrel, -2.4, 0, .9), ...at(barrel, 2.5, 0, .5), ...at(cactus, 3.1, 0, -.8, .6), ...at(rocks, -3, 0, -.8)],
    post: [P(box(4, 1.5, 2.2), '#f3efe6', [0, .75, -.4]), P(box(4.2, .3, 2.4), '#f2542d', [0, 1.6, -.4]), P(box(2.1, .6, .2), '#1c4f8f', [0, 1.55, .85]), P(box(1.5, .1, .24), '#fff', [0, 1.6, .85]), ...[-1.25, 0, 1.25].map(x => P(box(.95, .95, .1), '#8fa3b5', [x, .5, .72])), P(box(.7, .7, .7), '#d9a45f', [-1.4, .35, 1.6], [0, .3, 0]), P(box(.5, .5, .5), '#c58d49', [-.7, .25, 1.75]), P(box(.6, .6, .6), '#d9a45f', [1.5, .3, 1.6], [0, -.2, 0]), ...at(pine(.8), 3, 0, .2), ...at(pine(.7), -3, 0, -.3)],
    air: [P(cyl(1.5, 1.6, .9, 20), '#ffffff', [0, .45, 0]), P(cyl(1.62, 1.62, .1, 20), '#ffce1f', [0, .95, 0]), P(cyl(.12, .12, 1.4, 8), '#5a6673', [0, 1.6, 0]), P(box(2.4, .9, .16), '#17202b', [0, 2, .1], [-.25, 0, 0]), ...[0, 1, 2].map(i => P(box(1.9, .1, .05), i === 1 ? '#7dff9a' : '#ffce1f', [0, 2.22 - i * .23, .24 + (i - 1) * .06], [-.25, 0, 0])), ...at(chairs, -2.7, 0, .2, .5), ...at(chairs, 2.7, 0, .2, -.5), ...at(plant, -1.9, 0, -1.4), ...at(plant, 1.9, 0, -1.4)]
  };
  // what stands in a town's inner courtyards
  const CITY = [[block(2.2, 1.8, 3, '#e9d8c0', '#8a4b3a', 0), 1, 1.45, 2.6], [block(2.2, 1.8, 2, '#c9694f', '#ffffff', 1), 1, 1.45, 1.9], [block(1.8, 1.6, 4, '#8fb0c9', '#ffffff', 2), 1, 1.25, 3.3], [[P(cyl(1.3, 1.4, .3, 16), '#d8dde2', [0, .15, 0]), P(cyl(1.15, 1.15, .06, 16), '#5fb4dd', [0, .3, 0]), P(cyl(.2, .28, .9, 8), '#c3cad1', [0, .6, 0]), P(cyl(.55, .3, .16, 12), '#d8dde2', [0, 1.1, 0]), P(ball(.2, 8, 6), '#bfe6fa', [0, 1.28, 0])], 1.4, 1.4, 1.3]];
  const THEMES = {
    west: { big: [
      [[P(box(2.6, 1.3, 1.8), '#b87a45', [0, .65, -.2]), P(box(2.7, 2, .16), '#d99a5b', [0, 1, .72]), P(box(1.9, .4, .1), '#fff0cf', [0, 1.62, .82]), P(box(2.8, .1, .9), '#8a4b22', [0, 1.12, 1.1], [.14, 0, 0]), P(box(.55, .85, .08), '#5b2c16', [0, .45, .82]), ...[-.85, .85].map(x => P(box(.5, .45, .08), '#ffe08a', [x, .65, .82])), ...[-1.25, 1.25].map(x => P(cyl(.06, .06, 1.1, 6), '#7a431d', [x, .55, 1.45]))], 3, 1.75, 2],
      [[...[[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].map(([x, z]) => P(cyl(.06, .08, 1.5, 6), '#7a431d', [x, .75, z])), P(cyl(.8, .75, 1.1, 12), '#a8642f', [0, 2, 0]), P(cyl(.82, .82, .1, 12), '#5a4a3c', [0, 1.75, 0]), P(cyl(.83, .83, .1, 12), '#5a4a3c', [0, 2.3, 0]), P(cone(.95, .55, 12), '#7a3f20', [0, 2.8, 0])], 2, 1.05, 3],
      [[...[[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]].map(([x, z]) => P(cyl(.05, .07, 2.4, 5), '#8a5a34', [x * .8, 1.2, z * .8])), P(box(.7, .1, .7), '#6b4426', [0, 2.35, 0]), P(cyl(.12, .12, .4, 8), '#5a4a3c', [0, 2.5, .3], [Math.PI / 2, 0, 0]), ...[0, 1, 2, 3, 4, 5].map(i => P(box(.26, 1, .05), i % 2 ? '#e7ded0' : '#d0432f', [Math.sin(i * 1.047) * .55, 2.5 + Math.cos(i * 1.047) * .55, .52], [0, 0, -i * 1.047]))], 1.5, 1.1, 3.2],
      [gable(2.3, 1.1, 1.7, '#c9793e', '#8a4b22', '#e0a870', '#ffe08a'), 2, 1.55, 1.8],
      [[P(cyl(.75, .8, .5, 12), '#9c8a78', [0, .25, 0]), P(cyl(.6, .6, .06, 12), '#3f7f9c', [0, .5, 0]), ...[-.7, .7].map(x => P(box(.1, 1.5, .1), '#7a431d', [x, .8, 0])), P(box(1.8, .12, 1), '#8a4b22', [0, 1.6, 0], [.2, 0, 0]), P(box(.3, .3, .3), '#a8642f', [0, 1, 0])], 1.2, 1, 1.7]
    ], ground: '#eab676', inner: '#dfa562', road: '#a9693a', edge: '#7b4522', mark: '#925630', lane: '#cf9455', base: 'west', wall: 'fence', walls: ['#7b4522', '#a5683a'], paint: '#bb7f43', roof: 'gable', hill: ['#a34d2b', '#bb6238', '#d68550', '#f0b583'], house: ['#c9793e', '#8a4b22', '#ffe08a', '#a8642f'], cross: ['#9c6a3f', '#7a4a26', '#e2b27a', '#5b3115'], deck: ['#8a4b22', '#6f3b1a'], hood: ['#94877f', '#82766f', '#5b3115'], sky: '#fff0d6', sun: '#ffe2b0', along: [[barrel, 2, .35], [[P(cyl(.07, .08, 1.5, 6), '#7a431d', [0, .75, 0]), P(box(.5, .06, .08), '#7a431d', [.22, 1.45, 0]), P(box(.2, .28, .2), '#ffd98a', [.42, 1.22, 0]), P(box(.24, .06, .24), '#3b2a1c', [.42, 1.39, 0])], 2, .25, 1], [[P(cyl(.06, .07, 1.2, 6), '#7a431d', [0, .6, 0]), P(box(.9, .26, .07), '#d99a5b', [.12, 1.05, 0], [0, 0, .06]), P(box(.8, .24, .07), '#c98a4b', [-.1, .74, 0], [0, 0, -.08])], 1.4, .4], [[P(cyl(.6, .6, .1, 14), '#7a431d', [0, .55, 0], [1.2, 0, 0]), P(cyl(.45, .45, .12, 14), '#e0a868', [0, .55, 0], [1.2, 0, 0]), P(cyl(.12, .12, .16, 8), '#5b3115', [0, .55, 0], [1.2, 0, 0])], 1, .55]], loose: .9, tries: 120, scatter: [[cactus, 5], [rocks, 3], [mesa, 1.6]], small: [[cactus, 2], [rocks, 2]], bits: [[tuft('#a8904a'), 3], [[P(rock(.12), '#b5623c', [0, .05, 0]), P(rock(.08), '#c97a4e', [.2, .04, .08])], 2]] },
    post: { city: true, top: 'pave', ground: '#7d8590', inner: '#97cf78', road: '#d3cdbf', edge: '#f4f1e8', mark: '#9a917f', lane: '#4d5663', base: 'post', wall: 'kerb', walls: ['#f4f1e8', '#aeb4ba'], line: '#ffffff', hill: ['#5c9a52', '#74857a', '#93a196', '#ffffff'], house: ['#e9e2d4', '#c9563c', '#8fd0f0', '#b9b1a2'], cross: ['#b8c0c8', '#8f99a3', '#4b525c', '#f2542d'], deck: ['#c3cad2', '#a9b2bc'], hood: ['#b8c0c8', '#a7b0b9', '#c9563c'], sky: '#e8f6ff', sun: '#fff4d8', along: [[lamp, 4, .3, 1], [bench, 2, .5], [hydrant, 1.5, .25], [mailbox, 1.5, .3], [planter, 3, .45]], apart: 2.6, tries: 60, scatter: [[planter, 2]], small: [[pine(.7), 5], [pine(.55), 3], [bench, 1]], bits: [[tuft('#6fb35a'), 1]] },
    air: { wide: true, slabs: true, big: [
      [[P(cyl(.45, .6, 2.2, 10), '#f1f5f8', [0, 1.1, 0]), P(cyl(.95, .6, .4, 10), '#c9d4dd', [0, 2.35, 0]), P(cyl(.85, .95, .5, 10), '#24435c', [0, 2.75, 0]), P(cyl(.98, .98, .1, 10), '#1f6fd1', [0, 3.05, 0]), P(cyl(.03, .03, .8, 5), '#e0352f', [0, 3.5, 0])], 2, 1.05, 3.4],
      [[P(G.tube(1.25, 1.25, 2.2, 14, false, -Math.PI / 2, Math.PI), '#c9d4dd', [0, 0, 0], [-Math.PI / 2, 0, 0], [1, 1, 1.05]), P(box(1.9, 1, .08), '#6d7a89', [0, .5, 1.1]), ...[-.62, 0, .62].map(x => P(box(.05, 1, .1), '#aebccb', [x, .5, 1.12])), P(box(1.4, .22, .1), '#ffce1f', [0, 1.14, 1.12])], 2, 1.65, 1.4],
      [[P(box(3, 1, 1.5), '#f1f5f8', [0, .5, -.1]), P(box(3.2, .16, 1.7), '#1f6fd1', [0, 1.05, -.1]), ...[-1.05, -.35, .35, 1.05].map(x => P(box(.58, .6, .08), '#5fb4dd', [x, .5, .66])), P(box(1.2, .4, .1), '#17202b', [0, 1.35, .4]), P(box(.9, .08, .12), '#ffce1f', [0, 1.35, .42])], 2, 1.85, 1.5],
      [[P(cyl(.75, .75, 1.1, 14), '#ffffff', [0, .55, 0]), P(cyl(.77, .77, .16, 14), '#e0352f', [0, .75, 0]), P(cyl(.5, .75, .2, 14), '#dfe7ef', [0, 1.2, 0])], 1.4, .85, 1.3],
      [[P(cyl(.26, .2, 2.2, 10), '#ffffff', [0, .55, 0], [Math.PI / 2, 0, 0]), P(box(3, .08, .55), '#ff7a14', [0, .72, .25]), P(box(1.1, .07, .35), '#ff7a14', [0, .6, -.95]), P(box(.07, .5, .4), '#ff7a14', [0, .85, -.95]), P(box(.1, .9, .06), '#33415c', [0, .55, 1.16]), P(box(.34, .2, .5), '#24435c', [0, .8, .55]), ...[-.4, .4].map(x => P(cyl(.12, .12, .08, 8), '#20242b', [x, .14, .3], [0, 0, Math.PI / 2]))], 2, 1.6, 1]
    ], ground: '#8d9baa', inner: '#2c7f8f', road: '#e9e4d8', edge: '#6fc0e8', mark: '#ffc917', lane: '#74828f', base: 'air', wall: 'glass', walls: ['#a9e0f7', '#4b5b6b'], line: '#c9c1ae', hill: ['#69757f', '#84919c', '#a3b0bb', '#ffffff'], house: ['#f1f5f8', '#1f6fd1', '#5fb4dd', '#c9d4dd'], cross: ['#b8c0c8', '#8f99a3', '#4b525c', '#f2542d'], deck: ['#e4ebf1', '#c2cdd7'], hood: ['#d5dfe8', '#c2cfdb', '#1f6fd1'], sky: '#eaf6ff', sun: '#fff6e6', along: [[[P(cone(.3, .7, 10), '#ff7a14', [0, .4, 0]), P(box(.7, .08, .7), '#ff7a14', [0, .04, 0]), P(cyl(.17, .22, .14, 10), '#fff', [0, .42, 0])], 2, .35], [[P(cyl(.12, .16, .2, 8), '#33415c', [0, .1, 0]), P(ball(.14, 8, 5), '#5fd0ff', [0, .24, 0])], 3, .2], [cart, 1, .9]], apart: 2.4, tries: 60, scatter: [[cart, 1.6], [[P(box(1.7, .7, 1), '#c9d4dd', [0, .45, 0]), P(box(1.72, .12, 1.02), '#1f6fd1', [0, .5, 0]), P(box(.5, .4, .9), '#24435c', [.95, .4, 0]), ...[-.6, .7].map(x => P(cyl(.2, .2, 1.1, 9), '#222831', [x, .2, 0], [Math.PI / 2, 0, 0]))], 1.5], [[0, 1, 2].flatMap(i => [P(box(.7, .5, .6), ['#c58d49', '#d9a45f', '#8fa3b5'][i], [i * .75 - .75, .3, i % 2 * .3])]), 1]], small: [[plant, 2], [chairs, 2]] }
  };

  // the other places live in places.js
  const more = window.YardPlaces({ P, box, cyl, ball, cone, rock, at, half, shade, wheel, slots, hazard, gable, mast, block, tuft, lamp, KINDS, SKIN, G });
  for (const id in more) { const m = more[id]; ITEM[id] = m.item; BOXES[id] = m.box; LID[id] = m.lid; CENTRE[id] = m.centre(); THEMES[id] = m.scene(); if (m.deck) DECK[id] = m.deck; }

  // ---------- the scene ----------
  // canvas: where to draw. digits: how the page writes numbers. ink: signs in black on white, for e-readers. Returns null without WebGL.
  // easy: how much was left out the last time, 0 for nothing up to 4.
  function Stage(canvas, digits, ink, easy) {
    const rd = G.create(canvas); if (!rd) return null;
    const cache = new Map(), live = new Map(), pose = new Map(), crowd = [], tags = [], pictures = {}, view = { l: -1, r: 1, t: 1, b: -1, right: [1, 0, 0], up: [0, 1, 0], dir: [0, 0, 1] };
    let ground = null, T = null, eco = easy || 0, theme = '', yaw = 0, glow = [], back = [0, 0, 0], sky = [1, 1, 1], sun = [1, 1, 1], sunDir = [0, 1, 0], V = null, sunV = null, wings = null;
    const geo = (key, make) => { if (!cache.has(key)) cache.set(key, G.fuse(make())); return cache.get(key); };

    // round badges, drawn once on a small canvas: a colour, a countdown, a tick, four arrows for "empties itself"
    function picture(key, paint) {
      if (!pictures[key]) { const c = document.createElement('canvas'); c.width = c.height = 96; paint(c.getContext('2d')); pictures[key] = c; }
      return pictures[key];
    }
    const disc = (g, fill, line, w) => { g.fillStyle = fill; g.strokeStyle = line; g.lineWidth = w; g.beginPath(); g.arc(48, 48, 41, 0, 7); g.fill(); g.stroke(); };
    const sign = (g, k, x, y, s) => {   // the sign of a colour, so colour is never the only clue. Drawn, since fonts differ in their symbols
      const poly = (n, r, turn, inner) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = turn + i / n * Math.PI * 2, q = inner && i & 1 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }, up = -Math.PI / 2;
      const dot = (u, v, r) => { g.beginPath(); g.arc(x + u * s, y + v * s, r * s, 0, 7); g.fill(); };
      if (k === 0) dot(0, 0, .8); else if (k === 1) poly(3, s, up); else if (k === 2) g.fillRect(x - s * .75, y - s * .75, s * 1.5, s * 1.5); else if (k === 3) poly(10, s * 1.05, up, .45); else if (k === 4) poly(4, s, 0);
      else if (k === 5) { dot(-.4, -.25, .45); dot(.4, -.25, .45); g.beginPath(); g.moveTo(x - s * .8, y - s * .02); g.lineTo(x, y + s * .9); g.lineTo(x + s * .8, y - s * .02); g.fill(); }
      else if (k === 6) { g.fillRect(x - s * .28, y - s * .9, s * .56, s * 1.8); g.fillRect(x - s * .9, y - s * .28, s * 1.8, s * .56); }
      else if (k === 7) { g.beginPath(); g.arc(x, y, s * .9, .6, 5.7); g.arc(x + s * .45, y, s * .62, 5.2, 1.1, true); g.fill(); }
      else if (k === 8) poly(6, s, up); else if (k === 9) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-s * .26, -s, s * .52, s * 2); g.fillRect(-s, -s * .26, s * 2, s * .52); g.restore(); }
      else if (k === 10) poly(3, s, -up); else { dot(0, -.45, .42); dot(-.45, .15, .42); dot(.45, .15, .42); g.fillRect(x - s * .12, y, s * .24, s * .9); }
    };
    const badge = k => picture('k' + k, g => { disc(g, ink ? '#fff' : KINDS[k].c, ink ? '#000' : '#fff', 9); g.fillStyle = ink ? '#000' : [2, 5, 7, 8, 10].includes(k) ? '#1b1b22' : '#fff'; sign(g, k, 48, 48, 21); });
    const clock = n => picture('n' + n, g => {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill(); g.fillStyle = n <= 3 ? '#ff3b26' : '#ff9d1c'; g.beginPath(); g.moveTo(48, 48); g.arc(48, 48, 42, -Math.PI / 2, -Math.PI / 2 + n / Sim.WARN * Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(48, 48, 29, 0, 7); g.fill(); g.fillStyle = '#1d1d22'; g.font = '800 38px Vazirmatn, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(digits(n), 48, 50);
    });
    const tick = () => picture('tick', g => { disc(g, '#2fae4a', '#fff', 8); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 12; g.beginPath(); g.moveTo(29, 50); g.lineTo(43, 64); g.lineTo(68, 34); g.stroke(); });
    const dumpBadge = () => picture('dump', g => {
      disc(g, '#ffd21f', '#1d1d22', 8); g.lineCap = 'round'; g.lineWidth = 9;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, C = Math.cos(a), S = Math.sin(a), q = (r, t) => [48 + C * r - S * t, 48 + S * r + C * t]; g.beginPath(); g.moveTo(...q(7, 0)); g.lineTo(...q(29, 0)); g.moveTo(...q(18, -9)); g.lineTo(...q(29, 0)); g.lineTo(...q(18, 9)); g.stroke(); }
    });

    function ribbon(a, b, y, color, skip) {
      const v = [], n = T.n;
      for (let i = 0; i < n; i++) {
        const p = T.pt[i], q = T.pt[(i + 1) % n]; if ((p.hid && !p.dip) || (q.hid && !q.dip) || Math.abs(p.y - q.y) > .5 || (skip && skip(i))) continue; const w = (s, o) => [s.x + s.nx * o, y + s.y, s.z + s.nz * o];
        v.push(...w(p, a), ...w(q, b), ...w(p, b), ...w(p, a), ...w(q, a), ...w(q, b));
      }
      return flat(v, color);
    }
    // every ramp into the ground: its mouth, the way down, and the hole it needs in the ground
    const cuttings = () => !T.ramp ? [] : T.tunnels.flatMap(([a, l]) => [[a, 1], [a + l - 1, -1]]).map(([i, s]) => {
      const p = T.pt[i % T.n], fx = Math.round(p.tx) * s, fz = Math.round(p.tz) * s, r = HW + .3, ex = p.x + fx * Sim.RAMP, ez = p.z + fz * Sim.RAMP;
      return { p, fx, fz, x0: Math.min(p.x, ex) - (fz ? r : 0), x1: Math.max(p.x, ex) + (fz ? r : 0), z0: Math.min(p.z, ez) - (fx ? r : 0), z1: Math.max(p.z, ez) + (fx ? r : 0) };
    });
    // a flat piece of ground, with the holes left out
    function land(x0, x1, z0, z1, y, color) {
      let list = [[x0, x1, z0, z1]];
      for (const h of cuttings()) list = list.flatMap(([a, b, c, d]) => {
        if (h.x0 >= b || h.x1 <= a || h.z0 >= d || h.z1 <= c) return [[a, b, c, d]];
        const l = Math.max(a, h.x0), r = Math.min(b, h.x1); return [[a, l, c, d], [r, b, c, d], [l, r, c, h.z0], [l, r, h.z1, d]].filter(q => q[1] - q[0] > .001 && q[3] - q[2] > .001);
      });
      return flat(list.flatMap(([a, b, c, d]) => [a, y, c, b, y, d, b, y, c, a, y, c, a, y, d, b, y, d]), color);
    }
    // an island: foam, sand and grass, cut into strips so that a ramp can still lead down through it
    function isle(parts, C, x, z, X, Z) {
      for (const [g, y, c] of [[.45, .017, C.isle[0]], [0, .021, C.isle[1]], [-.8, .025, C.isle[2]]]) {
        const a = X + g, b = Z + g, n = Math.max(12, Math.round(b * 14)); if (a < .4 || b < .4) continue;
        const at = w => { const u = Math.pow(1 - Math.pow(Math.min(1, Math.abs(w / b)), 3.2), 1 / 3.2) * a, m = Math.sin((z + w) * 2.1 + x) * .16; return [x - u + m, x + u + m * .6, z + w]; };
        if (!T.ramp) { const v = []; for (let k = 0; k < n; k++) { const [l, q, f] = at(-b + k * 2 * b / n), [L, Q, F] = at(-b + (k + 1) * 2 * b / n); v.push(l, y, f, L, y, F, q, y, f, q, y, f, L, y, F, Q, y, F); } parts.push(flat(v, c)); continue; }
        for (let k = 0; k < n; k++) { const w = -b + (k + .5) * 2 * b / n, u = Math.pow(1 - Math.pow(Math.abs(w / b), 3.2), 1 / 3.2) * a, m = Math.sin((z + w) * 2.1 + x) * .16; parts.push(land(x - u + m, x + u + m * .6, z + w - b / n, z + w + b / n, y, c)); }
      }
    }
    // an uneven patch of another shade, and what lies far below the track in space: moved back along the line of sight,
    // so it stays where it is on the screen, behind everything and out of reach of any shadow
    function patch(x, z, r, y, color, rnd, long = 1, turn = 0) {
      const v = [], n = 28, p1 = rnd() * 6, p2 = rnd() * 6, k = Array.from({ length: n }, (_, i) => 1 + .15 * Math.sin(i / n * 12.566 + p1) + .09 * Math.sin(i / n * 18.85 + p2)), at = i => { const a = i / n * Math.PI * 2, u = Math.cos(a) * r * k[i % n] * long, w = Math.sin(a) * r * k[i % n]; return [x + u * Math.cos(turn) - w * Math.sin(turn), y, z + u * Math.sin(turn) + w * Math.cos(turn)]; };
      for (let i = 0; i < n; i++) v.push(x, y, z, ...at(i), ...at(i + 1)); return flat(v, color);
    }
    const blend = (a, b, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - f) + parseInt(b.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');
    const deep = (x, z, t) => [x - Math.sin(yaw) * .5 * t, -.866 * t, z - Math.cos(yaw) * .5 * t];
    function heavens(parts, C, rnd, ex, ez) {
      const spot = () => [(rnd() - .5) * 2 * ex, (rnd() - .5) * 2 * ez];
      for (let k = 0; k < 7; k++) { const [x, z] = spot(), c = C.nebula[k % C.nebula.length], turn = rnd() * 3; for (let q = 0; q < 7; q++) { const p = deep(x + (rnd() - .5) * 2, z + (rnd() - .5) * 2, 92 - k * .5 - q * .06); parts.push(patch(p[0], p[2], 7.5 - q * 1.05, p[1], blend(C.ground, c, (q + 1) / 7), rnd, 1.7, turn)); } }
      for (let k = 0; k < 420; k++) { const [x, z] = spot(), r = rnd() < .12 ? .1 : .035 + rnd() * .035, p = deep(x, z, 84); parts.push(P(ball(r, 5, 3), ['#ffffff', '#cfe0ff', '#fff3c9', '#ffd9ea'][k & 3], p)); if (r === .1) parts.push(P(box(.7, .02, .025), '#dfe9ff', p, [0, yaw, 0]), P(box(.025, .02, .7), '#dfe9ff', p, [0, yaw, 0])); }
      const seen = []; for (let k = 0, n = 0; k < 60 && n < 5; k++) {
        const [x, z] = spot(), r = [3.4, 2.5, 1.9, 1.4, 1][n]; if (Math.abs(x) > ex - 6 || Math.abs(z) > ez - 6 || seen.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 3)) continue;
        seen.push([x, z, r]); const [c, ring] = C.planets[n], p = deep(x, z, 74), up = [Math.sin(yaw) * .5, .866, Math.cos(yaw) * .5]; n++;
        parts.push(P(ball(r, 22, 14), c, p));
        for (let q = 0; q < 5; q++) { const a = rnd() * 6.28, b = rnd() * .75, u = Math.cos(a) * b, w = Math.sin(a) * b, m = .14 + rnd() * .16, h = Math.sqrt(1 - b * b) - m * .8; parts.push(P(ball(r * m, 12, 8), shade(c, q % 2 ? .16 : -.16), [p[0] + r * (up[0] * h + Math.cos(yaw) * u + Math.sin(yaw) * -.866 * w), p[1] + r * (up[1] * h + .5 * w), p[2] + r * (up[2] * h - Math.sin(yaw) * u + Math.cos(yaw) * -.866 * w)])); }
        if (ring) for (const [f, t] of [[1.5, .07], [1.75, .05], [1.95, .03]]) parts.push(P(hoop(r * f, r * t), ring, p, [Math.PI / 2 - .35, yaw, 0], [1, 1, .3]));
      }
    }
    // square plates under the road, alternating shades and seams
    function tiles(C) {
      const out = [], S = Sim.TILE, h = S / 2, [ox, oz] = T.cells[0], sq = (x, z, r, y, c) => land(x - r, x + r, z - r, z + r, y, c);
      if (C.slabs) for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) if ((i + j) & 1) out.push(sq(ox % S + i * S, oz % S + j * S, h, .008, shade(C.ground, .1)));
      if (C.top === 'plank') {   // a wooden pier: boards across, with dark gaps, no two neighbours alike
        out.push(ribbon(-HW - .28, HW + .28, .03, shade(C.road, -.45)));
        for (let k = 0; k < 3; k++) out.push(ribbon(-HW - .16, HW + .16, .04, shade(C.road, [0, -.1, .12][k]), i => ((i >> 1) * 7 % 5 % 3) !== k));
        T.pt.forEach((p, i) => { if (i % 2 || (p.hid && !p.dip)) return; const w = (u, v) => [p.x + p.tx * u + p.nx * v, .045 + p.y, p.z + p.tz * u + p.nz * v], a = .022, b = HW + .16; out.push(flat([...w(-a, -b), ...w(a, b), ...w(a, -b), ...w(-a, -b), ...w(-a, b), ...w(a, b)], shade(C.road, -.5))); });
        return out;
      }
      if (C.top === 'pave') {   // a sidewalk: pale slabs in two rows
        out.push(ribbon(-HW - .28, HW + .28, .03, shade(C.road, -.3)), ribbon(-HW + .01, HW + .1, .04, C.road, i => (i >> 2) & 1), ribbon(-HW + .01, HW + .1, .04, shade(C.road, .16), i => !((i >> 2) & 1)), ribbon(-.02, .02, .045, shade(C.road, -.2)));
        return out;
      }
      if (C.bare) return [ribbon(-HW - .28, -HW, .03, shade(C.road, -.2)), ribbon(HW, HW + .28, .03, shade(C.road, -.2)), ribbon(-HW, HW, .04, C.road)];
      const odd = i => { const p = T.pt[i]; return (Math.round((p.x - ox) / S) + Math.round((p.z - oz) / Sim.ACROSS)) & 1; };
      out.push(ribbon(-HW - .28, HW + .28, .03, shade(C.road, -.35)));
      out.push(ribbon(-HW + .01, HW + .1, .04, C.road, i => odd(i)), ribbon(-HW + .01, HW + .1, .04, shade(C.road, C.base === 'air' ? -.07 : .07), i => !odd(i)));
      return out;
    }
    function flat(v, color) {
      // face every triangle upwards
      for (let i = 0; i < v.length; i += 9) { const c = (v[i + 5] - v[i + 2]) * (v[i + 6] - v[i]) - (v[i + 3] - v[i]) * (v[i + 8] - v[i + 2]); if (c < 0) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k], v[i + 3 + k]]; }
      return P({ p: v, n: v.map((_, i) => i % 3 === 1 ? 1 : 0) }, color);
    }
    const quad = (d, u0, u1, v0, v1, y, color) => { const w = (u, v) => [d.x + d.tx * u + d.nx * v, y, d.z + d.tz * u + d.nz * v]; return flat([...w(u0, v0), ...w(u1, v1), ...w(u1, v0), ...w(u0, v0), ...w(u0, v1), ...w(u1, v1)], color); };

    // the ground inside the loop: cut the outline into triangles, one ear at a time
    function fill(ring, out) {
      const q = ring.filter((p, i) => i % 2 === 0), turnOf = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x); let area = 0;
      q.forEach((p, i) => { const n = q[(i + 1) % q.length]; area += p.x * n.z - n.x * p.z; }); const way = area < 0 ? -1 : 1;
      for (let guard = q.length * q.length, i = 0; q.length > 2 && guard--; i++) {
        i %= q.length; const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], t = turnOf(a, b, c) * way;
        if (t < -1e-9 || (t > 1e-9 && q.some(p => p !== a && p !== b && p !== c && turnOf(a, b, p) * way > 0 && turnOf(b, c, p) * way > 0 && turnOf(c, a, p) * way > 0))) continue;
        out.push(a.x, .015, a.z, b.x, .015, b.z, c.x, .015, c.z); q.splice(i, 1); i--;
      }
    }

    function build(track, th, seed, same) {
      rd.free(ground); if (!same) { live.clear(); pose.clear(); crowd.length = tags.length = 0; glow = []; }   // same: only a bay was added
      if (th !== theme) cache.forEach((m, key) => { if (key !== 'chip') { rd.free(m); cache.delete(key); } });   // one place's models at a time
      T = track; theme = th; const C = THEMES[th]; back = G.rgb(C.ground); sky = G.rgb(C.sky).map(q => q * .58); sun = G.rgb(C.sun).map(q => q * .55);
      let s = seed || 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const parts = C.space ? [] : [land(-80, 80, -80, 80, 0, C.ground)];
      // a loop that crosses itself is filled in as two halves
      let halves = T.open || C.space ? [] : [T.pt]; if (T.cross && !C.space) { const near = T.pt.map((p, i) => [Math.hypot(p.x - T.cross.x, p.z - T.cross.z), i]).sort((a, b) => a[0] - b[0]), i0 = near[0][1], i1 = near.find(q => Math.abs(q[1] - i0) > 20 && Math.abs(q[1] - i0) < T.n - 20)[1], a = Math.min(i0, i1), b = Math.max(i0, i1); halves = [T.pt.slice(a, b), [...T.pt.slice(b), ...T.pt.slice(0, a)]]; }
      const sv = []; for (const h of halves) fill(h, sv);
      parts.push(flat(sv, C.inner), ...tiles(C));
      const gateAt = (i, side) => T.docks.some(d => { if (d.side !== side) return false; const a = Math.abs(d.i - i); return Math.min(a, T.n - a) < 4.3; }), gate = i => gateAt(i, 1), gate2 = i => gateAt(i, -1);
      const base = C.base;
      if (C.top || C.bare) ;
      else if (base === 'west') { parts.push(ribbon(-.46, -.34, .05, C.mark), ribbon(.34, .46, .05, C.mark)); }
      else if (base === 'post') parts.push(ribbon(-.07, .07, .05, C.mark, i => i % 8 > 3), ribbon(-HW + .08, -HW + .14, .05, C.line, gate2), ribbon(HW - .14, HW - .08, .05, C.line, gate));
      else if (base === 'air') parts.push(ribbon(-HW + .16, -HW + .22, .05, C.line, gate2), ribbon(HW - .22, HW - .16, .05, C.line, gate));
      // arrows show which way traffic goes
      const nA = Math.round(T.len / 9);
      for (let k = 0; k < nA; k++) { const m = Math.round((k + .5) * T.n / nA), d = T.pt[m % T.n]; if ([-3, 0, 3].some(q => T.pt[(m + q + T.n) % T.n].hid)) continue; const w = (u, v) => [d.x + d.tx * u + d.nx * v * .7, .06 + d.y, d.z + d.tz * u + d.nz * v * .7]; for (const o of [0, .5]) parts.push(flat([...w(o + .45, 0), ...w(o, .55), ...w(o - .28, .55), ...w(o + .45, 0), ...w(o - .28, .55), ...w(o + .17, 0), ...w(o + .45, 0), ...w(o, -.55), ...w(o - .28, -.55), ...w(o + .45, 0), ...w(o - .28, -.55), ...w(o + .17, 0)], C.mark)); }
      // bridge: solid ramps up to a deck with room to pass underneath
      const deck = C.deck;
      T.pt.forEach((p, i) => { if (p.y < .04) return; const ry = Math.atan2(p.tx, p.tz), open = C.space || p.y > 1.235, h = open ? .2 : p.y; parts.push(P(box(HW * 2 + .5, h, .3), deck[(i >> 1) & 1], [p.x, p.y - h / 2 - .09, p.z], [0, ry, 0])); });
      // tunnels: an arch with a dark mouth at each end, and a landmark that hides the way between
      const look = C.hood;
      if (C.isle) T.sites.forEach(q => isle(parts, C, q.x, q.z, q.hx + 1.5, q.hz + 1.5));
      if (!T.ramp && !C.space) {
        // the road in sight, and a little way into each tunnel
        const seen = T.pt.filter((p, i) => !p.hid || T.tunnels.some(([a, l]) => [a, a + l - 1].some(e => { const k = Math.abs(((e - i) % T.n + T.n) % T.n); return Math.min(k, T.n - k) < 6; })));
        const clear = (x, z, r) => seen.every(p => Math.hypot(p.x - x, p.z - z) > HW + .3 + r);
        T.sites.forEach(q => parts.push(...landmark(th, q, rnd, clear)));
      }
      // ramps: a cutting with walls, and a dark opening below ground level at its far end
      for (const { p, fx, fz } of cuttings()) {
        const c = C.cross, L = Sim.RAMP, ry = Math.atan2(fx, fz), put = (g, col, u, y, v) => parts.push(P(g, col, [p.x + fz * u + fx * v, y, p.z - fx * u + fz * v], [0, ry, 0])), W = HW + .42;
        for (const s of [-1, 1]) { put(box(.24, 2.4, L), c[1], s * W, -1.2, L / 2); for (let k = 0; k < 8; k++) put(box(.28, .24, L / 8), k & 1 ? '#f4f1e8' : c[3], s * W, .12, (k + .5) * L / 8); }
        put(box(W * 2 + .28, .85, .3), c[1], 0, -.2, L + .1); for (let k = 0; k < 6; k++) put(box((W * 2 + .28) / 6, .12, .34), k & 1 ? '#f4f1e8' : c[3], (k - 2.5) * (W * 2 + .28) / 6, .28, L + .1);
        put(box(W * 2, 2, .1), '#1a1512', 0, -1.5, L + .12);
      }
      if (C.space) {   // out there a way through is a gate: a ring of panels with lit gaps around a field of energy, leaning towards the viewer
        const D = [Math.sin(yaw) * .5, .866, Math.cos(yaw) * .5], R = 1.34;
        for (const [a, l] of T.tunnels) for (const [i, s] of [[a, 1], [a + l - 1, -1]]) {
          const p = T.pt[i % T.n], n = [-p.tx * s + D[0] * .75, D[1] * .75, -p.tz * s + D[2] * .75], flat = Math.hypot(n[0], n[2]), tip = -Math.atan2(n[1], flat), gate = [];
          for (const [r, h, c] of [[R - .05, .06, '#2a1a6b'], [R * .84, .08, '#5a35d6'], [R * .78, .1, '#33208a'], [R * .58, .12, '#3fb8e8'], [R * .52, .14, '#4a2fb8'], [R * .3, .16, '#7df5ee'], [R * .22, .18, '#f2ffff']]) gate.push(P(cyl(r, r, h, 26), c, [0, 0, 0], [tip + Math.PI / 2, 0, 0]));
          gate.push(P(hoop(R + .06, .13), '#2f3654', [0, 0, 0], [tip, 0, 0]), P(hoop(R - .06, .07), '#5cf0e6', [0, 0, 0], [tip, 0, 0]));
          const put = (g, c, t, r) => gate.push(P(g, c, [Math.sin(t) * r, Math.cos(t) * r * Math.cos(tip), Math.cos(t) * r * Math.sin(tip)], [tip, 0, -t]));
          for (let k = 0; k < 12; k++) { const t = (k + .5) * Math.PI / 6; put(box(.6, .3, .46), k % 3 === 1 ? '#7b5cf0' : '#eef1fb', t, R + .16); put(box(.1, .2, .5), '#5cf0e6', k * Math.PI / 6, R + .16); }
          for (const t of [Math.PI / 4, -Math.PI / 4, Math.PI * .75, -Math.PI * .75]) { put(box(.5, .34, .62), '#4a5273', t, R + .32); put(box(.22, .4, .3), '#ff5c8a', t, R + .36); }
          parts.push(...at(gate, p.x + p.tx * s * .15, .5, p.z + p.tz * s * .15, Math.atan2(n[0], n[2])));
        }
      }
      const arch = (p, r, h, t) => [p.x + p.nx * Math.cos(t) * r, .02 + Math.sin(t) * h, p.z + p.nz * Math.cos(t) * r];
      const skin = (tris, from, color) => {   // triangles turned to face away from a point
        const n = [];
        for (let i = 0; i < tris.length; i += 9) {
          const q = tris.slice(i, i + 9), u = [q[3] - q[0], q[4] - q[1], q[5] - q[2]], v = [q[6] - q[0], q[7] - q[1], q[8] - q[2]]; let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(m[0], m[1], m[2]) || 1;
          if (m[0] * ((q[0] + q[3] + q[6]) / 3 - from[0]) + m[1] * ((q[1] + q[4] + q[7]) / 3 - from[1]) + m[2] * ((q[2] + q[5] + q[8]) / 3 - from[2]) < 0) { m = m.map(x => -x); for (let k = 0; k < 3; k++) { tris[i + 3 + k] = q[6 + k]; tris[i + 6 + k] = q[3 + k]; } }
          for (let k = 0; k < 3; k++) n.push(m[0] / l, m[1] / l, m[2] / l);
        }
        parts.push(P({ p: tris, n }, color));
      };
      if (!T.ramp) for (const [a, l] of T.tunnels) {
        if (C.space) break;
        const first = a + T.n - 1;   // the last point in the open, so that both mouths stand clear of what hides the way
        const hood = (i, r, h, color) => { const p = T.pt[i % T.n], q = T.pt[(i + 1) % T.n], v = []; for (let k = 0; k < 10; k++) { const t = k * Math.PI / 10, u = t + Math.PI / 10, A = arch(p, r, h, t), B = arch(p, r, h, u), E = arch(q, r, h, t), F = arch(q, r, h, u); v.push(...A, ...B, ...F, ...A, ...F, ...E); } skin(v, [(p.x + q.x) / 2, 0, (p.z + q.z) / 2], color); };
        for (let k = 0; k < 5; k++) { hood(first + k, HW + .3, 1.12, look[(k >> 1) & 1]); hood(a + l - 1 - k, HW + .3, 1.12, look[(k >> 1) & 1]); }
        for (const i of [first, a + l - 1]) hood(i, HW + .4, 1.26, look[2]);
        for (const [i, s] of [[first % T.n, -1], [(a + l) % T.n, 1]]) {
          const p = T.pt[i], v = [], face = [], behind = [p.x - p.tx * s, .4, p.z - p.tz * s], o = k => [p.x + p.tx * s * k, 0, p.z + p.tz * s * k], add = (q, k) => [q[0] + o(k)[0] - p.x, q[1], q[2] + o(k)[2] - p.z];
          for (let k = 0; k < 10; k++) { const t = k * Math.PI / 10, u = t + Math.PI / 10, A = arch(p, HW + .12, .98, t), B = arch(p, HW + .12, .98, u), E = arch(p, HW + .4, 1.26, t), F = arch(p, HW + .4, 1.26, u); v.push(p.x, .06, p.z, ...A, ...B); face.push(...add(A, .02), ...add(B, .02), ...add(F, .02), ...add(A, .02), ...add(F, .02), ...add(E, .02)); }
          skin(v, behind, '#1a1512'); skin(face, behind, shade(look[2], .15));
        }
      }
      // walls
      for (let i = 0; i < T.n; i++) for (const side of [-1, 1]) {
        if (gateAt(i, side) || T.pt[i].hid) continue; const p = T.pt[i], Y = p.y, o = side * (HW + .12), x = p.x + p.nx * o, z = p.z + p.nz * o, ry = Math.atan2(p.tx, p.tz);
        if (C.wall === 'fence') { if (i % 6 === 0) parts.push(P(cyl(.1, .12, .72, 6), C.walls[0], [x, Y + .34, z])); parts.push(P(box(.09, .1, .3), C.walls[1], [x, Y + .5, z], [0, ry, 0])); }
        else if (C.wall === 'kerb') parts.push(P(box(.24, .2, C.bare ? .4 : .29), C.walls[i % 8 < 4 ? 0 : 1], [x, Y + .1, z], [0, ry, 0]));
        else { parts.push(P(box(.1, .42, .29), C.walls[0], [x, Y + .22, z], [0, ry, 0]), P(box(.16, .1, .29), C.walls[1], [x, Y + .46, z], [0, ry, 0])); }
      }
      // docks
      T.docks.forEach((d, di) => {
        const ry = Math.atan2(d.nx, d.nz);
        if (!C.afloat && !C.bare) parts.push(quad(d, -1.1, 1.1, HW + .1, HW + 34, .012, C.lane), quad(d, -1.04, 1.04, HW + .3, HW + 6.9, .016, shade(C.lane, di % 2 ? .12 : -.08)));
        if (C.afloat === 'pier') for (const u of [-1.1, 1.1]) {   // a narrow landing stage on both sides of the ship
          const f = (g, c, v, y) => parts.push(P(g, c, [d.x + d.tx * u + d.nx * v, y, d.z + d.tz * u + d.nz * v], [0, ry, 0]));
          for (let k = 0; k < 12; k++) f(box(.3, .1, .3), shade(C.paint, k % 2 ? .22 : .06), HW + .3 + k * .32, .14); for (const v of [HW + .5, HW + 2.1, HW + 3.8]) f(cyl(.09, .1, .42, 6), shade(C.paint, -.25), v, .2);
        }
        const paint = C.paint || '#ffce1f';
        if (base === 'west') { if (!C.afloat) parts.push(quad(d, -.95, -.7, HW + .3, HW + 34, .02, paint), quad(d, .7, .95, HW + .3, HW + 34, .02, paint)); for (let k = 0; k < 4; k++) parts.push(P(box(1.9, .1, .17), shade(paint, k % 2 ? .16 : -.08), [d.x + d.nx * (HW + .02 + k * .18), .1, d.z + d.nz * (HW + .02 + k * .18)], [0, ry, 0])); }
        if (base === 'post') { for (let k = 0; k < 6; k++) parts.push(quad(d, -.95 + k * .32, -.79 + k * .32, HW + .08, HW + .5, .055, paint)); parts.push(quad(d, -1.2, -1.1, HW + .4, HW + 6.4, .02, C.line), quad(d, 1.1, 1.2, HW + .4, HW + 6.4, .02, C.line)); }
        if (base === 'air') { if (!C.space) parts.push(quad(d, -.09, .09, HW + 1, HW + 34, .03, paint)); parts.push(quad(d, -1, 1, HW - .05, HW + .6, .055, paint)); for (const u of [-1.05, 1.05]) parts.push(P(box(.18, .75, .6), '#4b5b6b', [d.x + d.tx * u + d.nx * (HW + .25), .37, d.z + d.tz * u + d.nz * (HW + .25)], [0, ry, 0])); }
      });
      if (C.bare) { wings = null; ground = G.fuse(parts); return; }   // nothing but the track and what drives on it
      // centrepiece where the loop has most space, then scattered scenery
      // both are asked tens of thousands of times for one map, so they work on plain lists of numbers
      const road = T.pt.filter((p, i) => i % 3 === 0 && !p.hid), rx = Float64Array.from(road, p => p.x), rz = Float64Array.from(road, p => p.z), ox = Float64Array.from(T.pt, p => p.x), oz = Float64Array.from(T.pt, p => p.z);
      const near = (x, z) => {
        let m = 1e9; for (let i = 0; i < rx.length; i++) { const a = rx[i] - x, b = rz[i] - z, q = a * a + b * b; if (q < m) m = q; } m = Math.sqrt(m);
        for (const q of T.sites) m = Math.min(m, Math.max(Math.abs(q.x - x) - q.hx, Math.abs(q.z - z) - q.hz) + HW + .3); return m;
      };
      const inside = (x, z) => {
        let c = false; if (T.open) return c;
        for (let i = 0, n = ox.length, j = n - 1; i < n; j = i++) { const a = oz[i], b = oz[j]; if ((a > z) !== (b > z) && x < (ox[j] - ox[i]) * (z - a) / (b - a) + ox[i]) c = !c; }
        return c;
      };
      let bx = 0, bz = 0, br = 0; for (let x = -15; x <= 15; x += .5) for (let z = -7; z <= 7; z += .5) if (inside(x, z)) { const r = near(x, z) - Math.abs(x) * .02; if (r > br) { br = r; bx = x; bz = z; } }
      const room = br - HW - .35, big = Math.min(1.7, room / 3); if (big > .4) parts.push(...at(CENTRE[th], bx, 0, bz, yaw, big));
      const put = big > .4 ? [[bx, bz, 2.4 * big, 0]] : [];
      const bag = list => { const sum = list.reduce((q, l) => q + l[1], 0); let r = rnd() * sum; for (const l of list) if ((r -= l[1]) <= 0) return l; return list[0]; };
      // Scenery keeps out of the bays that are there from the start. What stands where a later one opens is taken away
      // then, and all the rest stays as it was.
      const lane = (d, x, z, r) => { const dx = x - d.x, dz = z - d.z; return Math.abs(dx * d.tx + dz * d.tz) < (C.wide ? 2.3 : 1.25) + r && dx * d.nx + dz * d.nz > 0; };
      const free = (x, z, r, gap) => near(x, z) > HW + .45 + r && !put.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + gap) && !T.docks.slice(0, T.first).some(d => lane(d, x, z, r)) && !T.sites.some(q => !T.ramp && q.style === 2 && Math.abs(q.x - x) < q.hx + r + .4);
      // would something this tall, seen from the front, stand before the road or a parked container?
      const cam = [Math.sin(yaw), Math.cos(yaw)], hides = (x, z, r, h) => { for (let e = r * .5; e < r * .85 + h * .58; e += .4) for (const s of [-.7, 0, .7]) { const u = x - cam[0] * e + cam[1] * s * r, v = z - cam[1] * e - cam[0] * s * r; if (near(u, v) < HW + .15 || T.docks.slice(0, T.first).some(d => { const dx = u - d.x, dz = v - d.z, w = dx * d.nx + dz * d.nz; return Math.abs(dx * d.tx + dz * d.tz) < 1.05 && w > 0 && w < MOUTH + DEPTH; })) return true; } return false; };
      const add = (x, z, r, make) => { put.push([x, z, r]); const turn = yaw + (C.city ? 0 : (rnd() - .5) * .5), kept = !T.docks.slice(T.first).some(d => lane(d, x, z, r)); if (kept) parts.push(...at(make, x, 0, z, turn, 1)); };
      let ex = 0, ez = 0; T.pt.forEach(p => { ex = Math.max(ex, Math.abs(p.x)); ez = Math.max(ez, Math.abs(p.z)); }); ex += 11; ez += 11;
      const spot = () => [(rnd() - .5) * 2 * ex, (rnd() - .5) * 2 * ez];
      if (C.space) heavens(parts, C, rnd, ex + 6, ez + 6);
      else if (!C.slabs) for (let k = 0; k < 15; k++) { const [x, z] = spot(), g = 2 + rnd() * 3.6; if (!cuttings().some(h => x > h.x0 - g * 1.9 && x < h.x1 + g * 1.9 && z > h.z0 - g * 1.9 && z < h.z1 + g * 1.9)) parts.push(patch(x, z, g, .002 + k * .0006, shade(C.ground, C.shades ? C.shades[k % 2] : k % 2 ? .07 : -.05), rnd, 1.5, rnd() * 3)); }
      // the middle never gets a container place, so the largest things of the theme stand there, as large as fits
      // An open track has no middle: there only a pocket between its own bends counts.
      const pocket = (x, z) => { let k = 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (T.pt.some(p => { if (p.hid) return false; const a = (p.x - x) * u + (p.z - z) * v, b = (p.x - x) * v + (p.z - z) * u; return a > 0 && a < 9 && Math.abs(b) < .3; })) k++; return k > 2 && !T.docks.concat(T.spare || []).some(d => lane(d, x, z, -.6)); };
      const middle = T.open ? pocket : inside;
      // on water the middle is an island: sand up to the road, grass further in
      if (C.isle) for (let x = -ex; x <= ex; x += .7) for (let z = -ez; z <= ez; z += .7) if (middle(x, z)) {
        let g = Math.min(2.4, near(x, z) - HW + .2); while (T.open && g > .2 && T.docks.concat(T.spare || []).some(d => lane(d, x, z, g))) g -= .2; const y = T.open ? .008 : .013; if (T.open && g > .7) parts.push(P(cyl(g, g, .01, 14), C.isle[1], [x, y, z])); if (g > 1.4) parts.push(P(cyl(g - .9, g - .9, .02, 14), C.isle[2], [x, y + .004, z]));
      }
      const heart = C.heart || C.big || CITY; let last = null;
      for (let k = 0; k < 9; k++) {
        let at0 = null, most = 0; for (let x = -ex; x <= ex; x += .5) for (let z = -ez; z <= ez; z += .5) if (middle(x, z)) { let g = near(x, z) - HW - .4; for (const q of put) g = Math.min(g, Math.hypot(q[0] - x, q[1] - z) - q[2] - .25); for (const d of T.docks.concat(T.spare || [])) if (g > most && lane(d, x, z, g)) g = 0; if (g > most) { most = g; at0 = [x, z]; } }
        if (!at0 || most < .75) break;
        let pick = null, f = 0; for (let q = 0; q < 6 && !pick; q++) { const l = bag(heart); if (l === last && q < 4) continue; f = Math.min(1.45, most / l[2]); while (f > .55 && hides(at0[0], at0[1], l[2] * f, l[3] * f)) f -= .1; if (f > .55) pick = l; }
        if (!pick) { put.push([at0[0], at0[1], .5]); continue; }
        last = pick; put.push([at0[0], at0[1], pick[2] * f]); parts.push(...at(pick[0], at0[0], C.space ? -.6 : 0, at0[1], yaw, f));
      }
      // things that belong beside the road stand there, in a row, and nowhere else
      if (C.along) { let k = 0; const step = Math.round((C.apart || 3.4) / .25); for (let i = Math.floor(rnd() * step); i < T.n; i += step) {
        const p = T.pt[i], [make, , r, along] = bag(C.along), side = k++ % 2 ? 1 : -1, o = HW + .62 + r, x = p.x + p.nx * o * side, z = p.z + p.nz * o * side; if (p.hid || p.y > .01 || !free(x, z, r, .15)) continue;
        put.push([x, z, r]); if (!T.docks.slice(T.first).some(d => lane(d, x, z, r))) parts.push(...at(make, x, 0, z, along ? Math.atan2(p.nz * side, -p.nx * side) : yaw));
      } }
      // where it is town and where it is woods
      const w0 = rnd() * 6, w1 = rnd() * 6, town = (x, z) => C.city !== 'mix' || Math.sin(x * .24 + w0) + Math.sin(z * .27 + w1) + Math.sin((x + z) * .15 + w0) * .6 > .15;
      if (C.city) {   // blocks on a grid, large ones first, each as tall as the view allows
        const wall = ['#e9d8c0', '#c9694f', '#dfe5ea', '#a9b8c6', '#e8b36a', '#b98a72', '#8fb0c9', '#d9c7b8'], trim = ['#ffffff', '#8a4b3a', '#5d6b7a', '#f2542d', '#2f6f8f'];
        for (const [w, d, tries] of [[2.5, 2.1, 500], [1.9, 1.7, 700], [1.4, 1.3, 900]]) for (let k = 0; k < tries; k++) {
          const [x, z] = spot().map(q => Math.round(q / .35) * .35), W = yaw ? d : w, D = yaw ? w : d, r = Math.max(w, d) / 2;
          if (!town(x, z) || inside(x, z) || [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => near(x + a * W / 2, z + b * D / 2) < HW + .6) || put.some(q => Math.abs(q[0] - x) < (q[3] || q[2] * 2) / 2 + W / 2 + .3 && Math.abs(q[1] - z) < (q[4] || q[2] * 2) / 2 + D / 2 + .3)) continue;
          if (T.docks.slice(0, T.first).some(q => lane(q, x, z, (q.tx ? W : D) / 2)) || T.sites.some(q => !T.ramp && q.style === 2 && Math.abs(q.x - x) < q.hx + W / 2 + .4)) continue;
          let n = 2 + Math.floor(rnd() * 5); while (n > 1 && hides(x, z, r, n * .72 + .4)) n--;
          const c = [Math.floor(rnd() * wall.length), Math.floor(rnd() * trim.length), Math.floor(rnd() * 4)]; if (hides(x, z, r, n * .72 + .3)) continue;
          put.push([x, z, r, W, D]); if (T.docks.slice(T.first).some(q => lane(q, x, z, (q.tx ? W : D) / 2))) continue;
          if (C.city === 'mix') parts.push(P(box(W + .7, .02, D + .7), '#b3b9bd', [x, .008 + (k % 9) * .0004, z])); parts.push(...at(block(w, d, n, wall[c[0]], trim[c[1]], c[2]), x, 0, z, yaw));
        }
      }
      if (C.big) for (let k = 0, n = 0; k < 420 && n < (C.most || 26); k++) {
        const [x, z] = spot(), [make, , r, h] = bag(C.big), f = .85 + rnd() * .25; if (middle(x, z) || !free(x, z, r * f, C.space ? 1.6 : .5) || hides(x, z, r * f, h * f)) continue;
        n++; if (C.isle && make.isle) isle(parts, C, x, z, r * f, r * f); add(x, z, r * f, at(make, 0, C.space ? -.6 : 0, 0, 0, f));
      }
      // the rest grows and lies in groups of a kind, large and small together
      for (let k = 0; k < (C.tries || 260); k++) {
        const [x0, z0] = spot(), isIn = middle(x0, z0), [make, w] = bag(isIn ? C.small : C.scatter), many = isIn ? 1 + Math.floor(rnd() * 2) : w >= 3 ? 2 + Math.floor(rnd() * 5) : 1;
        for (let q = 0; q < many; q++) {
          const a = rnd() * 6.28, l = q ? .9 + rnd() * 1.5 : 0, x = x0 + Math.cos(a) * l, z = z0 + Math.sin(a) * l, f = (isIn ? .6 : .72) + rnd() * (isIn ? .25 : .5) - (q ? .12 : 0), r = f * .72;
          if (middle(x, z) !== isIn || !free(x, z, r, q ? -.12 : isIn ? .3 : C.loose || .3)) continue; add(x, z, r, at(make, 0, C.space ? -.8 - rnd() : 0, 0, rnd() * .6 - .3, f));
        }
      }
      // tufts, flowers and pebbles
      if (C.bits) for (let k = 0; k < 130; k++) { const [x, z] = spot(); if (free(x, z, .15, .05) && !(C.isle && middle(x, z))) add(x, z, .15, bag(C.bits)[0]); }
      // which bays are too close to the road for wings, and whose container would be in their way
      const across = (d, e) => { for (const u of [-2.15, -1.6, 1.6, 2.15]) for (const v of [1, 2, 3, 3.6]) { const x = d.x + d.tx * u + d.nx * (MOUTH + v), z = d.z + d.tz * u + d.nz * (MOUTH + v), dx = x - e.x, dz = z - e.z, w = dx * e.nx + dz * e.nz; if (Math.abs(dx * e.tx + dz * e.tz) < 1.1 && w > 0 && w < MOUTH + DEPTH + .8) return true; } return false; };
      // a ramp is only a low kerb, wings pass over it; a building or a gate beside the bay is really in the way
      const beside = (x, z) => T.pt.some((p, i) => i % 3 === 0 && !p.hid && Math.hypot(p.x - x, p.z - z) < HW + .25) || (!T.ramp && T.sites.some(q => q.style !== 2 && Math.abs(q.x - x) < q.hx - .4 && Math.abs(q.z - z) < q.hz - .4));
      wings = !C.wide ? null : T.docks.map((d, i) => ({ tight: [-2.15, 2.15].some(u => [.5, 2, 3.6].some(v => beside(d.x + d.tx * u + d.nx * (MOUTH + v), d.z + d.tz * u + d.nz * (MOUTH + v)))), by: T.docks.map((e, j) => j).filter(j => j !== i && across(d, T.docks[j])) }));
      ground = G.fuse(parts);
    }

    // for slow devices: first simpler shadows and fewer pixels, then no shadows and still fewer pixels. Returns the step reached
    function easier() { if (eco < 4) eco++; return eco; }
    const SHARP = [2, 1.6, 1.25, 1.25, 1];
    // a ball as big as a mesh, to cast its shadow
    function lump(m) {
      const p = new Float32Array(m.data), lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < p.length; i += 5) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p[i + j]); hi[j] = Math.max(hi[j], p[i + j]); }
      const at = [0, 1, 2].map(j => (lo[j] + hi[j]) / 2), r = [0, 1, 2].map(j => (hi[j] - lo[j]) / 2 * .92); return [P(G.orb(1, 6, 4), '#ffffff', at, [0, 0, 0], r)];
    }
    const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
    // an upright box of light or sight, as the 4x4 matrix WebGL wants: right, up, towards the eye, how far off the eye is
    function frame(R, U, D, far, l, r, b, t, near, end) {
      const x = 2 / (r - l), y = 2 / (t - b), z = -2 / (end - near);
      return new Float32Array([R[0] * x, U[0] * y, D[0] * z, 0, R[1] * x, U[1] * y, D[1] * z, 0, R[2] * x, U[2] * y, D[2] * z, 0, -(r + l) / (r - l), -(t + b) / (t - b), -far * z - (end + near) / (end - near), 1]);
    }
    // which way the map lies in a view of this size; told before building, the map is built once and not twice
    function face(w, h) { const want = w / h < 1.15 ? Math.PI / 2 : 0, turned = want !== yaw; yaw = want; return turned; }
    // inset is the pixels at each side that other things cover
    function fit(w, h, inset) {
      const turned = face(w - inset.l - inset.r, h - inset.t - inset.b);
      const ratio = Math.min(window.devicePixelRatio || 1, w * h > 1.6e6 ? 1.5 : 2, SHARP[eco]), Wp = Math.round(w * ratio), Hp = Math.round(h * ratio);
      if (canvas.width !== Wp || canvas.height !== Hp) { canvas.width = Wp; canvas.height = Hp; }
      const el = Math.PI / 3, s = Math.sin(yaw), c = Math.cos(yaw), D = view.dir = [s * Math.cos(el), Math.sin(el), c * Math.cos(el)], R = view.right = [c, 0, -s], U = view.up = [-s * Math.sin(el), Math.cos(el), -c * Math.sin(el)];
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      const add = (x, y, z) => { const a = dot(R, x, y, z), b = dot(U, x, y, z); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
      T.pt.forEach(p => { if (!p.hid) for (const o of [-HW - .5, HW + .5]) add(p.x + p.nx * o, p.y, p.z + p.nz * o); });
      // on small screens the tip of the team, cab or nose may run off the edge; the four slots and the badge never do
      const seen = Math.min(w, h) < 440 ? 5.4 : DEPTH + .4;
      T.sites.forEach(q => { for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) add(q.x + a * (q.hx + .3), 1.2, q.z + b * (q.hz + .3)); });
      T.docks.forEach(d => { const far = d.along === !!yaw ? seen : DEPTH + .4; for (const u of [-1.2, 1.2]) add(d.x + d.nx * (MOUTH + far) + d.tx * u, .8, d.z + d.nz * (MOUTH + far) + d.tz * u); });
      const k = Math.min((w - inset.l - inset.r - 16) / (x1 - x0), (h - inset.t - inset.b - 16) / (y1 - y0)); // px per unit
      const px = inset.l + (w - inset.l - inset.r) / 2, py = inset.t + (h - inset.t - inset.b) / 2;
      view.l = (x0 + x1) / 2 - px / k; view.r = view.l + w / k; view.t = (y0 + y1) / 2 + py / k; view.b = view.t - h / k;
      V = frame(R, U, D, 80, view.l, view.r, view.b, view.t, 1, 200);
      const lx = -16 * c + 14 * s, lz = 16 * s + 14 * c, ll = Math.hypot(lx, 34, lz), L = sunDir = [lx / ll, 34 / ll, lz / ll], rl = Math.hypot(L[2], L[0]), LR = [L[2] / rl, 0, -L[0] / rl], LU = [L[1] * LR[2], L[2] * LR[0] - L[0] * LR[2], -L[1] * LR[0]];
      sunV = frame(LR, LU, L, ll, -26, 26, -26, 26, 1, 120);
      return turned;
    }

    // ---------- effects ----------
    const FX = 160, bits = [], sparks = new Float32Array(FX * 15), chip = geo('chip', () => [P(rock(.16), '#ffffff')]);
    for (let i = 0; i < FX; i++) bits.push({ l: 0, c: [1, 1, 1] });
    let bi = 0;
    function puff(x, y, z, color, n, sp = 2, up = 2, size = 1) { for (let i = 0; i < n; i++) { const b = bits[bi], a = Math.random() * 6.28, r = Math.random() * sp; Object.assign(b, { x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: Math.random() * up + .4, l: 1, d: .9 + Math.random() * .9, s: (.6 + Math.random()) * size, c: G.rgb(Array.isArray(color) ? color[i % color.length] : color) }); bi = (bi + 1) % FX; } }

    // ---------- draw the run ----------
    // Small objects are drawn as one crowd per colour, so hundreds stay cheap.
    const MAX = 700;
    function put1(k, x, y, z, a, roll, sym) {
      const m = crowd[k] || (crowd[k] = { mesh: geo(theme + k, () => { small = true; const p = ITEM[theme](k); small = false; return p; }), many: new Float32Array(MAX * 12), n: 0 });
      if (m.n >= MAX) return; const o = m.n++ * 12, f = m.many, c = Math.cos(a) * .45, s = Math.sin(a) * .45, C = Math.cos(roll), S = Math.sin(roll);
      f[o] = c * C; f[o + 1] = -c * S; f[o + 2] = s; f[o + 3] = x; f[o + 4] = .45 * S; f[o + 5] = .45 * C; f[o + 6] = 0; f[o + 7] = y; f[o + 8] = -s * C; f[o + 9] = s * S; f[o + 10] = c; f[o + 11] = z;
      if (sym) { const t = tags[k] || (tags[k] = { picture: badge(k), many: new Float32Array(MAX * 4), n: 0 }), q = t.n++ * 4; t.many[q] = x; t.many[q + 1] = y + .8; t.many[q + 2] = z; t.many[q + 3] = .46; }
    }
    const poseOf = (id, a) => { let p = pose.get(id); if (!p) pose.set(id, p = { a, r: Math.random() * 6 }); p.seen = true; return p; };
    const turn = (a, b, f) => { let d = (b - a) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; return a + d * f; };
    // opt: hover, tip (a container to point at), badges (a sign on every object), calm (reduced motion)
    // a neighbour that is parked, or about to be, leaves no room for wings; one that is leaving does
    const inWay = (S, w) => w.by.some(j => { const e = S.docks[j]; return !!e && (e.st === 'dock' || (e.st === 'in' && e.t > .7)); });
    function draw(S, dt, opt) {
      if (!V || !ground) return;
      const t = performance.now() / 1000, lerp = (a, b, f) => a + (b - a) * f, deep = THEMES[theme].bare ? 4.3 : DEPTH, solids = [{ mesh: ground, at: G.place([0, 0, 0], [0, 0, 0], [1, 1, 1]) }], rings = [], signs = [], hop = opt.calm ? 0 : 1;
      const stick = (pic, x, y, z, s) => signs.push({ picture: pic, many: new Float32Array([x, y, z, s]), n: 1 });
      live.forEach(o => { o.seen = false; }); pose.forEach(p => { p.seen = false; }); crowd.concat(tags).forEach(m => { m.n = 0; });
      for (const o of S.objs) {
        if (T.pt[o.i].hid && !T.pt[o.i].dip) continue;
        const want = Math.atan2(o.dx, o.dz), u = poseOf(o.id, want), step = t * (6 + Math.min(o.s, 10) * .8) + u.r; u.a = turn(u.a, want, Math.min(1, dt * 12));
        put1(o.k, o.x, .05 + T.pt[o.i].y + Math.abs(Math.sin(step)) * .13 * hop, o.z, u.a, Math.sin(step) * .1 * hop, opt.badges);
      }
      S.docks.forEach((c, di) => {
        const d = T.docks[di], ry = Math.atan2(d.nx, d.nz), due = c ? c.off != null ? c.off : c.bored : null, late = due != null && due < Sim.WARN, hot = opt.hover === di && c && c.st === 'dock' && c.slots.length && !c.act && !c.dump && !c.done;
        glow[di] = lerp(glow[di] || 0, hot ? .55 : c && c.st === 'dock' && late ? .45 + .3 * hop * Math.sin(t * 9) : opt.tip === di ? .35 + .25 * hop * Math.sin(t * 5) : 0, .25);
        if (glow[di] > .01) rings.push({ mesh: geo('ring' + deep, () => [P(quadUp(1.15, deep / 2 + .15), '#ffffff')]), at: G.place([d.x + d.nx * (MOUTH + deep / 2), .07, d.z + d.nz * (MOUTH + deep / 2)], [0, ry, 0], [1, 1, 1]), paint: late && !hot ? [1, .23, .15, glow[di]] : [1, 1, 1, glow[di]] });
        if (!c) return;
        let v = 0;
        if (c.st === 'in') { if (c.t < 0) return; v = 30 * Math.pow(1 - c.t, 2.4); }
        if (c.st === 'out') { const f = Math.max(0, c.t); v = 34 * f * f * (3 - 2 * f) * .95; }
        let u = live.get(c.id); if (!u) live.set(c.id, u = { shake: 0, drop: -1 }); u.seen = true;
        const left = c.st === 'dock' && late ? Math.max(1, Math.ceil(due)) : 0, roll = v > .05 ? Math.sin(t * 22) * .02 * hop : 0; let sh = 0;
        if (c.st === 'dock' && due != null && due < 3) sh = Math.sin(t * 38) * .05 * hop; if (u.shake > 0) { u.shake -= dt; sh = Math.sin(t * 60) * .1 * hop; }
        const X = d.x + d.nx * (MOUTH + v) + d.tx * sh, Z = d.z + d.nz * (MOUTH + v) + d.tz * sh, on = (pic, y, z, s) => stick(pic, X + d.nx * z, y, Z + d.nz * z, s);
        solids.push({ mesh: geo('box' + theme + c.sp + !!c.dump, () => BOXES[theme](c.sp, c.dump)), at: G.place([X, Math.abs(roll), Z], [0, ry, roll], [1, 1, 1]) });
        if (wings) {   // out while it flies in or away, whatever it brushes past; folded once parked where there is no room for them
          const w = wings[di], want = c.st === 'out' || v > .5 || (!w.tight && !inWay(S, w)) ? 1 : 0; u.span = lerp(u.span === undefined ? want : u.span, want, Math.min(1, (dt || 1) * 7));
          if (u.span > .08) solids.push({ mesh: geo('wings' + theme + c.sp, () => WINGS[theme](c.sp)), at: G.place([X, Math.abs(roll), Z], [0, ry, roll], [.4 + .6 * u.span, 1, 1]) });
        }
        if (opt.badges && c.sp != null) on(badge(c.sp), 2, 4.4, 1.35); if (opt.badges && c.dump) on(dumpBadge(), 2, 4.5, 1.35); if (opt.badges && left) on(clock(left), 2.2, 2.3, 1.7 + (left <= 3 ? .2 * hop * Math.abs(Math.sin(t * 6)) : 0));
        if (v > .3 && Math.random() < .5) puff(X + d.nx * 1, .2, Z + d.nz * 1, THEMES[theme].lane, 1, .8, 1, 1.2);
        if (c.done) {   // the cover drops on, and from then on nobody inside needs drawing
          if (u.drop < 0) u.drop = opt.calm ? 1 : 0; const f = u.drop = Math.min(1, u.drop + dt / .55), k = c.slots[0].k;
          solids.push({ mesh: geo('lid' + theme + k, () => LID[theme](k)), at: G.place([X, 5 * (1 - f) * (1 - f) + (f > .8 ? Math.sin((f - .8) * 15.7) * .1 : 0), Z], [0, ry, roll], [1, 1, 1]) });
          if (f === 1) { on(tick(), 2.1, 2.1, 1.3); return; }
        }
        if (opt.badges) c.slots.forEach((l, i) => on(badge(l.k), 1.9, .55 + Sim.CAP - 1 - i, .92));   // one clear sign for each group
        c.slots.forEach((l, i) => l.m.forEach((it, m) => {
          const top = i === c.slots.length - 1, [pu, pv] = Sim.place(i, m), to = Sim.spot(d, pv + v, pu + sh); const H = .6 + (DECK[theme] ? DECK[theme](m) : 0); let { x, z } = to, y = H, face = ry + Math.PI;
          if (it.p < 1) { const f = it.p; x = lerp(it.x, x, f); z = lerp(it.z, z, f); y = lerp(.05, H, f) + Math.sin(f * Math.PI) * .6; face = ry; }
          if (top && hot) y += .1 + Math.abs(Math.sin(t * 7 + m)) * .12 * hop;
          if (top && c.act && m === l.m.length - 1) { const f = Math.max(0, Math.min(1, c.act.p)), o = Sim.spot(d, HW - Sim.R, Sim.gate(l.m.length)); x = lerp(x, o.x, f); z = lerp(z, o.z, f); y = lerp(H, .05, f) + Math.sin(f * Math.PI) * .6; }
          const q = poseOf(it.id, face); q.a = turn(q.a, face, Math.min(1, dt * 10)); put1(l.k, x, y, z, q.a, 0, opt.badges && it.p < 1);
        }));
      });
      pose.forEach((p, id) => { if (!p.seen) pose.delete(id); }); live.forEach((o, id) => { if (!o.seen) live.delete(id); });
      let n = 0;
      bits.forEach(b => {
        if (b.l <= 0) return; b.l -= dt * b.d; b.vy -= 6 * dt; b.x += b.vx * dt; b.y = Math.max(.08, b.y + b.vy * dt); b.z += b.vz * dt;
        const s = Math.max(0, b.s * Math.min(1, b.l * 2)); sparks.set([s, 0, 0, b.x, 0, s, 0, b.y, 0, 0, s, b.z, b.c[0], b.c[1], b.c[2]], n++ * 15);
      });
      crowd.forEach((m, k) => { if (m.n) { m.cast = eco ? geo(theme + k + 'lump', () => lump(m.mesh)) : m.mesh; solids.push(m); } }); solids.push({ mesh: chip, many: sparks, n, tint: true });
      rd.render({ view: V, sunView: sunV, right: view.right, up: view.up, sunDir, sky, ground: G.rgb('#b9a48c').map(q => q * .58), sun, back, shadows: eco < 3, solids, rings, badges: tags.filter(Boolean).concat(signs) });
    }
    // which container is under a point on the canvas; a finger may miss by a little
    function dockAt(px, py, w, h, touch) {
      const a = view.l + px / w * (view.r - view.l), b = view.t - py / h * (view.t - view.b), R = view.right, U = view.up, D = view.dir;
      for (let y = 1.9; y > 0; y -= .3) {
        const s = (y - U[1] * b) / D[1], x = R[0] * a + U[0] * b + D[0] * s, z = R[2] * a + U[2] * b + D[2] * s;
        const i = T.docks.findIndex(d => { const u = (x - d.x) * d.tx + (z - d.z) * d.tz, v = (x - d.x) * d.nx + (z - d.z) * d.nz; return Math.abs(u) < 1.15 && v > MOUTH - .4 && v < MOUTH + DEPTH + .4; }); if (i >= 0) return i;
      }
      if (!touch) return -1; let best = -1, bd = 34; T.docks.forEach((d, i) => { const q = screen(i, w, h), l = Math.hypot(q.x - px, q.y - py); if (l < bd) { bd = l; best = i; } }); return best;
    }
    const screen = (di, w, h, v = MOUTH + 2) => { const d = T.docks[di], x = d.x + d.nx * v, z = d.z + d.nz * v; return { x: (dot(view.right, x, 1.2, z) - view.l) / (view.r - view.l) * w, y: (view.t - dot(view.up, x, 1.2, z)) / (view.t - view.b) * h }; };
    const shake = id => { const g = live.get(id); if (g) g.shake = .45; };
    return { easier, face, build, fit, draw, dockAt, screen, shake, puff };
  }
  // k: which colour. The page draws the same signs on its buttons and on the shared picture.
  window.YardArt = { KINDS, THEMES, Stage };
})();
