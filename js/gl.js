// Thin WebGL2 layer: context, programs, textures, framebuffers, meshes and a shared per-frame uniform block.

export let gl = null;
export const caps = { hdr: true, aniso: 0, floatLinear: false, timer: null, maxSamples: 4 };

export function initGL(canvas) {
  gl = canvas.getContext('webgl2', {
    alpha: false, depth: false, stencil: false, antialias: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: false,
  });
  if (!gl) return null;
  const f = gl.getExtension('EXT_color_buffer_float');
  const h = gl.getExtension('EXT_color_buffer_half_float');
  caps.hdr = !!(f || h);
  caps.floatRT = !!f;
  caps.floatLinear = !!gl.getExtension('OES_texture_float_linear');
  gl.getExtension('OES_texture_half_float_linear');
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) { caps.anisoExt = an; caps.aniso = Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)); }
  // Direct3D takes `flat` values from a triangle's first corner. Asking for that saves it an extra pass over every mesh that has any.
  gl.getExtension('WEBGL_provoking_vertex')?.provokingVertexWEBGL(0x8E4D);
  caps.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  caps.parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (caps.hdr) {
    try {
      const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
      caps.maxSamples = s && s.length ? s[0] : 0;
    } catch { caps.maxSamples = 0; }
  } else caps.maxSamples = 4;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  caps.renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  // A second context starts clean.
  current = null; emptyVAO = null; pendingPrograms.length = 0;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
  return gl;
}

// ---- programs ---------------------------------------------------------------
const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
precision highp samplerCube;
`;
let current = null;
const pending = [];

function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}
function annotate(src, log) {
  const lines = src.split('\n');
  const out = [];
  for (const m of log.matchAll(/ERROR: \d+:(\d+):[^\n]*/g)) {
    const n = +m[1];
    out.push(m[0]);
    for (let i = Math.max(1, n - 2); i <= Math.min(lines.length, n + 1); i++) out.push(`${i === n ? '>' : ' '} ${i}: ${lines[i - 1]}`);
  }
  return out.join('\n') || log;
}

export class Program {
  constructor(name, vs, fs, defines = {}) {
    this.name = name;
    const d = Object.entries(defines).filter(([, v]) => v !== false && v != null).map(([k, v]) => `#define ${k} ${v === true ? 1 : v}\n`).join('');
    this.vsrc = HEAD + d + vs;
    this.fsrc = HEAD + d + fs;
    this.p = null; this.ready = false;
    pending.push(this);
  }
  // Off to the driver. Not before somebody wants it: a driver that takes one after the other answers no question until it is through with
  // all it has been given, and the loading picture would stand still for as long.
  start() {
    if (this.p) return this;
    this.p = gl.createProgram();
    this.vs = shader(gl.VERTEX_SHADER, this.vsrc);
    this.fs = shader(gl.FRAGMENT_SHADER, this.fsrc);
    gl.attachShader(this.p, this.vs);
    gl.attachShader(this.p, this.fs);
    gl.linkProgram(this.p);
    return this;
  }
  compiled() { this.start(); return !caps.parallel || gl.getProgramParameter(this.p, caps.parallel.COMPLETION_STATUS_KHR); }
  finish() {
    if (this.ready) return this;
    this.start();
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
      const vl = gl.getShaderInfoLog(this.vs) || '', fl = gl.getShaderInfoLog(this.fs) || '';
      throw new Error(`Shader "${this.name}" failed\n${vl ? 'VS ' + annotate(this.vsrc, vl) : ''}\n${fl ? 'FS ' + annotate(this.fsrc, fl) : ''}\n${gl.getProgramInfoLog(this.p) || ''}`);
    }
    this.u = {};
    let unit = 0;
    gl.useProgram(this.p); current = this;
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(this.p, i);
      const name = a.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(this.p, a.name);
      if (!loc) continue; // lives in a uniform block
      const e = { loc, type: a.type, size: a.size, unit: -1 };
      switch (a.type) {
        case gl.SAMPLER_2D: case gl.SAMPLER_2D_SHADOW: e.target = gl.TEXTURE_2D; break;
        case gl.SAMPLER_2D_ARRAY: case gl.SAMPLER_2D_ARRAY_SHADOW: e.target = gl.TEXTURE_2D_ARRAY; break;
        case gl.SAMPLER_CUBE: e.target = gl.TEXTURE_CUBE_MAP; break;
      }
      if (e.target) { e.unit = unit++; gl.uniform1i(loc, e.unit); }
      this.u[name] = e;
    }
    const bi = gl.getUniformBlockIndex(this.p, 'Frame');
    if (bi !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.p, bi, 0);
    gl.deleteShader(this.vs); gl.deleteShader(this.fs);
    this.vsrc = this.fsrc = null;
    this.ready = true;
    return this;
  }
  use() { if (!this.ready) this.finish(); if (current !== this) { gl.useProgram(this.p); current = this; } return this; }
  set(vals) {
    for (const k in vals) {
      const e = this.u[k], v = vals[k];
      if (!e) continue;
      if (e.target) {
        gl.activeTexture(gl.TEXTURE0 + e.unit);
        gl.bindTexture(e.target, v && v.t ? v.t : v);
        continue;
      }
      switch (e.type) {
        case gl.FLOAT: e.size > 1 ? gl.uniform1fv(e.loc, v) : gl.uniform1f(e.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(e.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.loc, false, v); break;
        default: throw new Error(`Unhandled uniform ${k} in ${this.name}`);
      }
    }
    return this;
  }
}
export const pendingPrograms = pending;
export const resetProgram = () => { current = null; };

// ---- textures ----------------------------------------------------------------
export class Tex {
  constructor(o) {
    this.t = gl.createTexture();
    this.target = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    this.o = { filter: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE, mips: false, aniso: false, ...o };
    this.w = o.w; this.h = o.h;
    this.alloc(o.data || null);
  }
  alloc(data) {
    const { ifmt, fmt, type, filter, wrap, mips, aniso, layers, levels } = this.o;
    const T = this.target;
    gl.bindTexture(T, this.t);
    if (layers) gl.texStorage3D(T, levels || 1, ifmt, this.w, this.h, layers);
    else if (data instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && data instanceof ImageBitmap)) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(T, 0, ifmt, fmt, type, data);
      this.w = data.width; this.h = data.height;
    } else gl.texImage2D(T, 0, ifmt, this.w, this.h, 0, fmt, type, data);
    let min = filter;
    if (mips) { gl.generateMipmap(T); min = filter === gl.LINEAR ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST; }
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, wrap);
    if (aniso && caps.aniso > 1) gl.texParameterf(T, caps.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, caps.aniso);
    if (this.o.compare) {
      gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    }
    gl.bindTexture(T, null);
  }
  mipmap() { gl.bindTexture(this.target, this.t); gl.generateMipmap(this.target); gl.bindTexture(this.target, null); }
  // The small copies for looking at it from afar, of a picture that has come together bit by bit.
  shrink() {
    const T = this.target; this.mipmap(); this.o.mips = true;
    gl.bindTexture(T, this.t); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, this.o.filter === gl.LINEAR ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST); gl.bindTexture(T, null);
  }
  // Something painted, at x and y.
  put(x, y, canvas) {
    const T = this.target; gl.bindTexture(T, this.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(T, 0, x, y, this.o.fmt, this.o.type, canvas); gl.bindTexture(T, null);
  }
  // The first so many rows of another one as wide as this, and black below them. The graphics card does it by itself.
  copy(from, rows) {
    const T = gl.TEXTURE_2D, F = gl.FRAMEBUFFER, fb = gl.createFramebuffer(), on = (t) => gl.framebufferTexture2D(F, gl.COLOR_ATTACHMENT0, T, t, 0);
    gl.bindFramebuffer(F, fb); on(this.t); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    on(from.t); gl.bindTexture(T, this.t); gl.copyTexSubImage2D(T, 0, 0, 0, 0, 0, this.w, rows); gl.bindTexture(T, null);
    gl.bindFramebuffer(F, null); gl.deleteFramebuffer(fb);
  }
  // The same picture, handed over a few rows at a time, for work in slices (slices.js).
  static *slowly({ data, mips, ...o }, rows = 128) {
    const tex = new Tex(o), T = tex.target, n = data.length / (o.w * o.h); let whole = false;
    try {
      for (let y = 0; y < o.h; y += rows) {
        gl.bindTexture(T, tex.t); gl.texSubImage2D(T, 0, 0, y, o.w, Math.min(rows, o.h - y), o.fmt, o.type, data, y * o.w * n); gl.bindTexture(T, null);
        yield;
      }
      if (mips) { tex.shrink(); yield; }
      whole = true; return tex;
    } finally { if (!whole) tex.free(); }
  }
  free() { if (this.t) gl.deleteTexture(this.t); this.t = null; }
}
export const fmtHDR = () => (caps.hdr ? { ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT } : { ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE });
export const fmtLDR = () => ({ ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE });
export const fmtDepth = () => ({ ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST });

// Render target made of one or more colour textures plus an optional depth texture.
export class Target {
  constructor(w, h, { color = [fmtLDR()], depth = null } = {}) {
    this.w = Math.max(1, w | 0); this.h = Math.max(1, h | 0);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    this.color = color.map((c, i) => {
      const t = new Tex({ w: this.w, h: this.h, ...c });
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.t, 0);
      return t;
    });
    gl.drawBuffers(color.length ? color.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    if (depth) {
      this.depth = new Tex({ w: this.w, h: this.h, ...depth });
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth.t, 0);
    }
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE) console.warn('Framebuffer incomplete', s.toString(16), w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  get tex() { return this.color[0]; }
  bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.w, this.h); return this; }
  free() { this.color.forEach((t) => t.free()); if (this.depth) this.depth.free(); gl.deleteFramebuffer(this.fb); }
}

// Multisampled target; resolve() copies colour and depth into a Target.
export class MSTarget {
  constructor(w, h, samples) {
    this.w = w; this.h = h; this.samples = samples;
    this.fb = gl.createFramebuffer();
    this.rc = gl.createRenderbuffer(); this.rd = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rc);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, caps.hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rd);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rc);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rd);
    this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.w, this.h); return this; }
  resolve(target) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  free() { gl.deleteRenderbuffer(this.rc); gl.deleteRenderbuffer(this.rd); gl.deleteFramebuffer(this.fb); }
}

// ---- geometry -----------------------------------------------------------------
// attrs: [{ loc, size, type?, norm?, int?, stride?, offset?, div?, data | buffer }]
// A buffer filled a megabyte at a time, for work in slices (slices.js).
export function* bufferSlowly(target, data) {
  const b = gl.createBuffer(), one = data.BYTES_PER_ELEMENT, step = (1 << 20) / one; let whole = false;
  try {
    for (let i = 0; i === 0 || i < data.length; i += step) {
      gl.bindVertexArray(null); gl.bindBuffer(target, b); if (!i) gl.bufferData(target, data.byteLength, gl.STATIC_DRAW); // an index buffer belongs to whichever array object is bound
      gl.bufferSubData(target, i * one, data, i, Math.min(step, data.length - i));
      yield;
    }
    whole = true; return b;
  } finally { if (!whole) gl.deleteBuffer(b); }
}
export class Mesh {
  constructor({ attrs, index = null, count = 0, mode = null, ib = null }) { // ib: the index, if a buffer has it already
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffers = [];
    for (const a of attrs) {
      let buf = a.buffer;
      if (!buf) {
        buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
        this.buffers.push(buf);
      } else gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(a.loc);
      if (a.int) gl.vertexAttribIPointer(a.loc, a.size, a.type || gl.UNSIGNED_BYTE, a.stride || 0, a.offset || 0);
      else gl.vertexAttribPointer(a.loc, a.size, a.type || gl.FLOAT, !!a.norm, a.stride || 0, a.offset || 0);
      if (a.div) gl.vertexAttribDivisor(a.loc, a.div);
    }
    this.mode = mode ?? gl.TRIANGLES;
    this.count = count;
    if (index) {
      this.ib = ib || gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
      if (!ib) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      this.count = index.length;
      this.itype = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    }
    gl.bindVertexArray(null);
  }
  draw(inst = 0, count = this.count, first = 0) {
    gl.bindVertexArray(this.vao);
    if (this.itype) {
      const off = first * (this.itype === gl.UNSIGNED_INT ? 4 : 2);
      if (inst) gl.drawElementsInstanced(this.mode, count, this.itype, off, inst);
      else gl.drawElements(this.mode, count, this.itype, off);
    } else if (inst) gl.drawArraysInstanced(this.mode, first, count, inst);
    else gl.drawArrays(this.mode, first, count);
  }
}
// Growable per-frame instance buffer.
export class DynBuffer {
  constructor(bytes) { this.b = gl.createBuffer(); this.size = bytes; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW); }
  upload(arr, n) {
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b);
    gl.bufferData(gl.ARRAY_BUFFER, this.size, gl.DYNAMIC_DRAW); // orphan
    if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, n);
  }
}

let emptyVAO = null;
export const FS_VS = `
out vec2 vUV;
void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); vUV = p; gl_Position = vec4(p*2.0-1.0, 1.0, 1.0); }`;
export function fullscreen() {
  if (!emptyVAO) emptyVAO = gl.createVertexArray();
  gl.bindVertexArray(emptyVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
// The same in eight strips, so that a slow GPU never works on one draw for long enough to trip its watchdog.
export function inStrips(rt) { for (let i = 0; i < 8; i++) { strip(rt, i, 8); gl.flush(); } }
// One of them, of n.
export function strip(rt, i, n) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, (rt.h / n) * i, rt.w, rt.h / n); fullscreen(); gl.disable(gl.SCISSOR_TEST); }

// ---- per-frame uniform block ------------------------------------------------------
export const FRAME_GLSL = `
layout(std140) uniform Frame {
  mat4 uViewProj;      // 0
  mat4 uView;          // 16
  mat4 uInvViewProj;   // 32
  mat4 uPrevViewProj;  // 48
  mat4 uShadowMat[3];  // 64
  vec4 uCam;           // 112 xyz, time
  vec4 uSunDir;        // 116 xyz, w: sun disc visibility
  vec4 uSunCol;        // 120 rgb, w: exposure
  vec4 uSH[9];         // 124 ambient irradiance
  vec4 uRes;           // 160 w,h,1/w,1/h
  vec4 uCascade;       // 164 far distances, w: shadow texel
  vec4 uFog;           // 168 density; metres of clear air round the lens, how much hangs in every metre beyond them (snow falling, a cloud), and how much of that is cloud
  vec4 uDeck;          // 172 cloud-deck base, thickness, opacity, local fog
  vec4 uTrailWin;      // 176 center xz, size, 1/size
  vec4 uRider;         // 180 xyz, speed
  vec4 uLamp;          // 184 xyz, intensity
  vec4 uLampDir;       // 188 xyz, cos cone
  vec4 uMood;          // 192 night, dusk, how deep in a cloud, snowfall
};`;
export class FrameUBO {
  constructor() {
    this.f = new Float32Array(196);
    this.b = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.b);
    gl.bufferData(gl.UNIFORM_BUFFER, this.f.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.b);
  }
  put(off, arr) { this.f.set(arr, off); return this; }
  upload() {
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.b);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.f);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.b);
  }
}
