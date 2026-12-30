// A small WebGL 1 renderer for Sorting Yard, so the game needs no 3D library: painted low-poly shapes, one sun with
// a shadow map, instanced crowds and round badges, seen by a fixed camera without perspective.
// No syntax newer than Chrome 79, the oldest web view the app supports.
(function () {
  'use strict';
  const PI2 = Math.PI * 2;

  /* ---------------------------------------------------------- colours */

  function rgb(hex) {
    const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex, n = parseInt(h.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  // f below zero darkens, above zero mixes in white
  function shade(hex, f) {
    return '#' + rgb(hex).map((v) => Math.round(Math.max(0, Math.min(1, f < 0 ? v * (1 + f) : v + (1 - v) * f)) * 255).toString(16).padStart(2, '0')).join('');
  }

  /* ---------------------------------------------------------- shapes: { p: positions, n: normals }, three points to a face */

  function grid(rows, faces) {
    const p = [], n = [];
    faces.forEach((f) => f.forEach((q) => { const v = rows[q[0]][q[1]]; p.push(v[0], v[1], v[2]); n.push(v[3], v[4], v[5]); }));
    return { p, n };
  }
  function box(w, h, d) {
    const p = [], n = [], x = w / 2, y = h / 2, z = d / 2;
    [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]].forEach((f) => {
      const N = f[0], U = f[1], V = f[2];
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach((c) => {
        p.push((N[0] + U[0] * c[0] + V[0] * c[1]) * x, (N[1] + U[1] * c[0] + V[1] * c[1]) * y, (N[2] + U[2] * c[0] + V[2] * c[1]) * z);
        n.push(N[0], N[1], N[2]);
      });
    });
    return { p, n };
  }
  // a cylinder or cone; open leaves the ends off, from and arc cut a slice of the side
  function tube(top, bottom, h, seg, open, from = 0, arc = PI2) {
    const rows = [[], []], faces = [], sl = (bottom - top) / h, k = 1 / Math.hypot(1, sl);
    for (let i = 0; i <= seg; i++) {
      const a = from + i / seg * arc, s = Math.sin(a), c = Math.cos(a);
      rows[0].push([top * s, h / 2, top * c, s * k, sl * k, c * k]); rows[1].push([bottom * s, -h / 2, bottom * c, s * k, sl * k, c * k]);
      if (i < seg) { if (top > 0) faces.push([[0, i], [1, i], [0, i + 1]]); if (bottom > 0) faces.push([[1, i], [1, i + 1], [0, i + 1]]); }
    }
    const g = grid(rows, faces);
    if (!open) [[top, 1], [bottom, -1]].forEach((e) => {
      if (!e[0]) return;
      for (let i = 0; i < seg; i++) {
        const a = from + i / seg * arc, b = from + (i + 1) / seg * arc, y = e[1] * h / 2, one = [e[0] * Math.sin(a), y, e[0] * Math.cos(a)], two = [e[0] * Math.sin(b), y, e[0] * Math.cos(b)];
        g.p.push(0, y, 0); g.p.push(...(e[1] > 0 ? one : two)); g.p.push(...(e[1] > 0 ? two : one));
        for (let j = 0; j < 3; j++) g.n.push(0, e[1], 0);
      }
    });
    return g;
  }
  // a sphere; arc stops it short of the south pole, for domes
  function orb(r, w, h, arc = Math.PI) {
    const rows = [], faces = [];
    for (let j = 0; j <= h; j++) {
      const row = [], b = j / h * arc, sb = Math.sin(b), cb = Math.cos(b);
      for (let i = 0; i <= w; i++) { const a = i / w * PI2, x = -Math.cos(a) * sb, z = Math.sin(a) * sb; row.push([x * r, cb * r, z * r, x, cb, z]); }
      rows.push(row);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (j) faces.push([[j, i + 1], [j, i], [j + 1, i + 1]]);
      if (j < h - 1 || arc < Math.PI) faces.push([[j, i], [j + 1, i], [j + 1, i + 1]]);
    }
    return grid(rows, faces);
  }
  function hoop(r, t, arc = PI2) {
    const rows = [], faces = [], R = 6, S = r > 1 ? 30 : 14;
    for (let j = 0; j <= R; j++) {
      const row = [], v = j / R * PI2;
      for (let i = 0; i <= S; i++) { const u = i / S * arc, k = r + t * Math.cos(v); row.push([k * Math.cos(u), k * Math.sin(u), t * Math.sin(v), Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)]); }
      rows.push(row);
      if (j) for (let i = 1; i <= S; i++) { faces.push([[j, i - 1], [j - 1, i - 1], [j, i]]); faces.push([[j - 1, i - 1], [j - 1, i], [j, i]]); }
    }
    return grid(rows, faces);
  }
  function rock(r) {
    const t = (1 + Math.sqrt(5)) / 2, k = r / Math.hypot(1, t), p = [], n = [];
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((q) => q.map((x) => x * k));
    [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1].forEach((i, at, all) => {
      if (at % 3) return;
      const a = v[i], b = v[all[at + 1]], c = v[all[at + 2]], m = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]], l = Math.hypot(m[0], m[1], m[2]);
      p.push(...a, ...b, ...c); for (let j = 0; j < 3; j++) n.push(m[0] / l, m[1] / l, m[2] / l);
    });
    return { p, n };
  }

  /* ---------------------------------------------------------- placing: twelve numbers, three rows of a 3x4 matrix */

  function place(pos, rot, scl) {
    const a = Math.cos(rot[0]), b = Math.sin(rot[0]), c = Math.cos(rot[1]), d = Math.sin(rot[1]), e = Math.cos(rot[2]), f = Math.sin(rot[2]), x = scl[0], y = scl[1], z = scl[2];
    return [c * e * x, -c * f * y, d * z, pos[0], (a * f + b * e * d) * x, (a * e - b * f * d) * y, -b * c * z, pos[1], (b * f - a * e * d) * x, (b * e + a * f * d) * y, a * c * z, pos[2]];
  }
  function mul(m, k) {
    const o = [];
    for (let r = 0; r < 12; r += 4) for (let c = 0; c < 4; c++) o.push(m[r] * k[c] + m[r + 1] * k[c + 4] + m[r + 2] * k[c + 8] + (c === 3 ? m[r + 3] : 0));
    return o;
  }
  // Many painted parts become one mesh: 12 bytes of position, 4 of normal, 4 of colour for each point.
  function fuse(parts) {
    let n = 0, o = 0; parts.forEach((q) => { n += q.geo.p.length / 3; });
    const buf = new ArrayBuffer(n * 20), F = new Float32Array(buf), I = new Int8Array(buf), U = new Uint8Array(buf);
    parts.forEach((q) => {
      let m = place(q.pos, q.rot, q.scl); if (q.m) m = mul(q.m, m);
      const c = rgb(q.color).map((v) => Math.round(v * 255)), P = q.geo.p, N = q.geo.n;
      // normals go through the cofactors, which keeps them square to a stretched surface
      const k = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[2] * m[9] - m[1] * m[10], m[0] * m[10] - m[2] * m[8], m[1] * m[8] - m[0] * m[9], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]];
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2], u = N[i], v = N[i + 1], w = N[i + 2];
        F[o * 5] = m[0] * x + m[1] * y + m[2] * z + m[3]; F[o * 5 + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; F[o * 5 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
        const a = k[0] * u + k[1] * v + k[2] * w, b = k[3] * u + k[4] * v + k[5] * w, d = k[6] * u + k[7] * v + k[8] * w, l = 127 / (Math.hypot(a, b, d) || 1), at = o * 20;
        I[at + 12] = a * l; I[at + 13] = b * l; I[at + 14] = d * l; U[at + 16] = c[0]; U[at + 17] = c[1]; U[at + 18] = c[2]; U[at + 19] = 255; o++;
      }
    });
    return share(buf, n);
  }
  // Points that several faces have in common are kept once, with a list of which point comes when. The graphics card
  // then works out each point one time instead of up to six, which is most of the work on a cheap phone.
  function share(buf, n) {
    let size = 16; while (size < n * 2) size *= 2;
    const W = new Uint32Array(buf), slot = new Int32Array(size), index = new Uint32Array(n), out = new Uint32Array(n * 5); let m = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 5; let h = 0; for (let j = 0; j < 5; j++) { h = Math.imul(h ^ W[a + j], 0x9E3779B1); h ^= h >>> 15; } h &= size - 1;
      for (;; h = h + 1 & size - 1) {
        const at = slot[h] - 1, b = at * 5;
        if (at < 0) { slot[h] = m + 1; for (let j = 0; j < 5; j++) out[m * 5 + j] = W[a + j]; index[i] = m++; break; }
        if (out[b] === W[a] && out[b + 1] === W[a + 1] && out[b + 2] === W[a + 2] && out[b + 3] === W[a + 3] && out[b + 4] === W[a + 4]) { index[i] = at; break; }
      }
    }
    return { data: out.slice(0, m * 5).buffer, points: m, index: m > 65536 ? index : new Uint16Array(index), count: n };
  }

  /* ---------------------------------------------------------- the renderer */

  const HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  const WORLD = 'attribute vec3 p;attribute vec4 r0,r1,r2;vec3 world(){vec4 q=vec4(p,1.);return vec3(dot(r0,q),dot(r1,q),dot(r2,q));}\n';
  const SRC = {
    // what stands still casts its shadow once, into a picture of its own; copy starts every frame's shadows with it
    copy: ['attribute vec2 p;varying vec2 uv;void main(){uv=p+.5;gl_Position=vec4(p*2.,0.,1.);}', HEAD + 'uniform sampler2D map;varying vec2 uv;void main(){gl_FragColor=texture2D(map,uv);}'],
    depth: [WORLD + 'uniform mat4 sunV;varying float z;void main(){gl_Position=sunV*vec4(world(),1.);z=gl_Position.z*.5+.5;}',
      HEAD + 'varying float z;void main(){vec4 e=fract(z*vec4(1.,255.,65025.,16581375.));gl_FragColor=e-e.yzww*vec4(1./255.,1./255.,1./255.,0.);}'],
    over: [WORLD + 'uniform mat4 sunV;varying vec3 z;void main(){gl_Position=sunV*vec4(world(),1.);z=gl_Position.xyz*.5+.5;}',
      HEAD + 'uniform sampler2D map;varying vec3 z;void main(){if(dot(texture2D(map,z.xy),vec4(1.,1./255.,1./65025.,1./16581375.))<z.z)discard;vec4 e=fract(z.z*vec4(1.,255.,65025.,16581375.));gl_FragColor=e-e.yzww*vec4(1./255.,1./255.,1./255.,0.);}'],
    lit: [WORLD + 'attribute vec3 n,c,tint;uniform mat4 V,sunV;uniform vec3 sky,ground,sun,sunDir;varying vec3 base,ray;varying vec3 sh;\n' +
      'void main(){vec3 w=world();vec3 N=normalize(vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n)));vec3 k=c*tint;base=k*mix(ground,sky,N.y*.5+.5);ray=k*sun*max(dot(N,sunDir),0.);sh=(sunV*vec4(w+N*.04,1.)).xyz*.5+.5;gl_Position=V*vec4(w,1.);}',
      HEAD + 'uniform sampler2D map;uniform float size;varying vec3 base,ray;varying vec3 sh;\n' +
      'float at(vec2 q){return step(sh.z-.0007,dot(texture2D(map,q),vec4(1.,1./255.,1./65025.,1./16581375.)));}\n' +
      'void main(){float l=1.;if(size>0.&&sh.x>0.&&sh.x<1.&&sh.y>0.&&sh.y<1.){vec2 t=sh.xy*size-.5,f=fract(t),b=(floor(t)+.5)/size;float s=1./size;\n' +
      'l=mix(mix(at(b),at(b+vec2(s,0.)),f.x),mix(at(b+vec2(0.,s)),at(b+vec2(s,s)),f.x),f.y);}gl_FragColor=vec4(base+ray*l,1.);}'],
    flat: [WORLD + 'uniform mat4 V;void main(){gl_Position=V*vec4(world(),1.);}', HEAD + 'uniform vec4 paint;void main(){gl_FragColor=vec4(paint.rgb*paint.a,paint.a);}'],
    badge: ['attribute vec2 p;attribute vec4 r0;uniform mat4 V;uniform vec3 right,up;varying vec2 uv;void main(){uv=p+.5;gl_Position=V*vec4(r0.xyz+(right*p.x+up*p.y)*r0.w,1.);}',
      HEAD + 'uniform sampler2D map;varying vec2 uv;void main(){gl_FragColor=texture2D(map,uv);}']
  };
  const SLOT = { p: 0, n: 1, c: 2, r0: 3, r1: 4, r2: 5, tint: 6 };

  // canvas: where to draw. Returns null when the browser has no WebGL.
  function create(canvas) {
    const opts = { antialias: true, alpha: false, powerPreference: 'high-performance' };
    const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return null;
    let inst, wide, prog, shadow, still, shadowSize, stillMesh, stillSun, fine, corner, stream, age = 0, room = 0, lost = false;
    function setup() {
      age++; room = 0; prog = {}; inst = gl.getExtension('ANGLE_instanced_arrays'); wide = gl.getExtension('OES_element_index_uint'); stillMesh = null;
      const sharp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); fine = !!sharp && sharp.precision > 0;   // coarse numbers cannot hold a shadow
      Object.keys(SRC).forEach((name) => {
        const q = gl.createProgram();
        SRC[name].forEach((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(q, s); });
        Object.keys(SLOT).forEach((a) => gl.bindAttribLocation(q, SLOT[a], a));
        gl.linkProgram(q);
        if (!gl.getProgramParameter(q, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('shader ' + name + ': ' + gl.getProgramInfoLog(q));
        const u = {}, n = gl.getProgramParameter(q, gl.ACTIVE_UNIFORMS) || 0;
        for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(q, i).name; u[a] = gl.getUniformLocation(q, a); }
        prog[name] = { q, u };
      });
      shadowSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), Math.min(window.innerWidth, window.innerHeight) < 600 ? 1024 : 2048);
      const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, shadowSize, shadowSize);
      const sheet = () => {
        const tex = gl.createTexture(), buf = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); clampTo(gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, shadowSize, shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, buf);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return { tex, buf };
      };
      shadow = sheet(); still = sheet();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      corner = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, .5, .5, -.5, -.5, .5, .5, -.5, .5]), gl.STATIC_DRAW);
      stream = gl.createBuffer();
      gl.enableVertexAttribArray(0); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    function clampTo(filter) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    }
    // a phone may take the drawing context away while the app is in the background; everything is uploaded again after
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; setup(); });
    setup();

    // meshes and pictures go to the graphics card when first drawn
    function bind(m) {
      if (m.age === age) { gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); if (m.ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); return; }
      m.age = age; m.buf = gl.createBuffer(); m.ib = null; gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
      if (m.points > 65536 && !wide) {   // too many points for this graphics card's lists: write them all out again
        const from = new Uint32Array(m.data), all = new Uint32Array(m.count * 5); m.index.forEach((p, i) => { for (let j = 0; j < 5; j++) all[i * 5 + j] = from[p * 5 + j]; });
        gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW); return;
      }
      gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW); m.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    }
    function pictureOf(c) {
      if (c.age !== age) { c.age = age; c.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, c.tex); clampTo(gl.LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); }
      return c.tex;
    }
    function free(m) { if (m && m.age === age) { gl.deleteBuffer(m.buf); if (m.ib) gl.deleteBuffer(m.ib); m.age = 0; } }

    function send(data, floats) {
      gl.bindBuffer(gl.ARRAY_BUFFER, stream); if (floats > room) { room = Math.max(floats, 4096); gl.bufferData(gl.ARRAY_BUFFER, room * 4, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, floats));
    }
    // One item of the frame: { mesh, at: 12 numbers } or { mesh, many: Float32Array, n, tint: Float32Array }. cast: a simpler
    // mesh for its shadow
    function solid(d, lit, m = d.mesh) {
      const kind = m.index.BYTES_PER_ELEMENT > 2 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; bind(m); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
      if (lit) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, true, 20, 16); gl.vertexAttrib3f(6, 1, 1, 1); }
      if (!d.many) { for (let i = 0; i < 3; i++) gl.vertexAttrib4f(3 + i, d.at[i * 4], d.at[i * 4 + 1], d.at[i * 4 + 2], d.at[i * 4 + 3]); if (m.ib) gl.drawElements(gl.TRIANGLES, m.count, kind, 0); else gl.drawArrays(gl.TRIANGLES, 0, m.count); }
      else if (d.n) {
        const wide = d.tint ? 15 : 12; send(d.many, d.n * wide);
        for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, wide * 4, i * 16); inst.vertexAttribDivisorANGLE(3 + i, 1); }
        if (d.tint && lit) { gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 60, 48); inst.vertexAttribDivisorANGLE(6, 1); }
        if (m.ib) inst.drawElementsInstancedANGLE(gl.TRIANGLES, m.count, kind, 0, d.n); else inst.drawArraysInstancedANGLE(gl.TRIANGLES, 0, m.count, d.n);
        for (let i = 3; i < 7; i++) { inst.vertexAttribDivisorANGLE(i, 0); gl.disableVertexAttribArray(i); }
      }
      if (lit) { gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); }
    }
    // The first of the solids is the ground with everything that stands still.
    // f: { view, sunView, right, up, sunDir, sky, ground, sun, back, shadows, solids, rings, badges }
    function render(f) {
      if (lost || gl.isContextLost()) return;
      const shadows = f.shadows && fine;
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      if (shadows) {
        const fixed = f.solids[0]; gl.viewport(0, 0, shadowSize, shadowSize); gl.clearColor(1, 1, 1, 1); gl.activeTexture(gl.TEXTURE0);
        if (stillMesh !== fixed.mesh || stillSun !== f.sunView) {
          stillMesh = fixed.mesh; stillSun = f.sunView; gl.bindFramebuffer(gl.FRAMEBUFFER, still.buf); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.useProgram(prog.depth.q); gl.uniformMatrix4fv(prog.depth.u.sunV, false, f.sunView); gl.cullFace(gl.FRONT); solid(fixed, false); gl.cullFace(gl.BACK);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.buf); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, still.tex);
        gl.useProgram(prog.copy.q); gl.uniform1i(prog.copy.u.map, 0); gl.disable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.enable(gl.DEPTH_TEST);
        gl.useProgram(prog.over.q); gl.uniformMatrix4fv(prog.over.u.sunV, false, f.sunView); gl.uniform1i(prog.over.u.map, 0); gl.cullFace(gl.FRONT);
        f.solids.forEach((d, i) => { if (i && !d.tint) solid(d, false, d.cast); }); gl.cullFace(gl.BACK);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(f.back[0], f.back[1], f.back[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let u = prog.lit.u; gl.useProgram(prog.lit.q); gl.uniformMatrix4fv(u.V, false, f.view); gl.uniformMatrix4fv(u.sunV, false, f.sunView);
      gl.uniform3fv(u.sky, f.sky); gl.uniform3fv(u.ground, f.ground); gl.uniform3fv(u.sun, f.sun); gl.uniform3fv(u.sunDir, f.sunDir); gl.uniform1f(u.size, shadows ? shadowSize : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.uniform1i(u.map, 0); f.solids.forEach((d) => solid(d, true));
      gl.enable(gl.BLEND); gl.depthMask(false);
      u = prog.flat.u; gl.useProgram(prog.flat.q); gl.uniformMatrix4fv(u.V, false, f.view); f.rings.forEach((d) => { gl.uniform4fv(u.paint, d.paint); solid(d, false); });
      gl.disable(gl.DEPTH_TEST); u = prog.badge.u; gl.useProgram(prog.badge.q); gl.uniformMatrix4fv(u.V, false, f.view); gl.uniform3fv(u.right, f.right); gl.uniform3fv(u.up, f.up); gl.uniform1i(u.map, 0);
      f.badges.forEach((b) => {
        if (!b.n) return; gl.bindTexture(gl.TEXTURE_2D, pictureOf(b.picture)); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        send(b.many, b.n * 4); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); inst.vertexAttribDivisorANGLE(3, 1);
        inst.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, b.n); inst.vertexAttribDivisorANGLE(3, 0); gl.disableVertexAttribArray(3);
      });
    }
    if (!inst) return null;   // without instancing hundreds of small objects would crawl
    return { render, free };
  }

  window.YardGL = { rgb, shade, box, tube, orb, hoop, rock, place, mul, fuse, create };
})();
