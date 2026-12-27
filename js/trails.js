// The marks the board leaves. A 1024 px height map scrolls with the rider (wrapped, so nothing is ever copied) and the
// snow shader turns it into trenches: red is how deep the snow is cut, green how high it is piled up beside the cut.
//
// The track is drawn as a ribbon of cross-sections, not as stamps of a board: whatever the footprint sweeps between two
// frames becomes one quad, so it is the same at 30 and at 144 fps. Craters and body marks are single splats.
import { gl, Program, Target, DynBuffer, Mesh, fmtLDR } from './gl.js';
import { sat, lerp, smooth } from './math.js';
import { REST } from './rest.js';

const N = 1024;
const BASE = 0.27, CONTACT = 1.12;             // board width and running length, metres
const SKI = 0.13, APART = [0.125, 0.165], LONG = 1.25; // the same of a ski, and how far each runs from the middle: straight on, in a carve
const MARGIN = 1.25;                           // how far crumbs are thrown beyond the edge of the cut
const MAX = 96, STRIDE = 26;
const QUEUE = 160;                             // cross-sections remembered of somebody else's track, half a metre apart

const NOISE = `
uniform sampler2D uNoiseTex;
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
// Loose lumps, one per cell at most. p is the chance of finding one.
float crumbs(vec2 w,float cell,float p){
  vec2 q=w/cell,i=floor(q),f=fract(q); vec3 h=h3(mod(i,4096.0)),k=h3(mod(i,4096.0)+71.0); vec2 c=0.3+0.4*h.xy; float r=mix(0.16,0.42,h.z*h.z);
  return step(k.x,p)*(1.0-smoothstep(r*0.35,r,length((f-c)*vec2(1.0,0.75+0.5*k.y))))*r*cell; }
`;

const RIBBON_VS = `
layout(location=0) in vec4 aEnds;   // world xz of both ends
layout(location=1) in vec4 aRight;  // unit vector to the right of travel at both ends
layout(location=2) in vec4 aP0;     // half width, depth, tilt (+ deeper on the right), mess
layout(location=3) in vec4 aP1;
layout(location=4) in vec4 aQ0;     // rim left, rim right, debris, distance travelled
layout(location=5) in vec4 aQ1;
layout(location=6) in vec2 aTile;   // which repeat of the texture this copy is drawn into
uniform float uInv;
out vec2 vW,vB; out vec4 vP,vQ;
void main(){
  float t=float(gl_VertexID&1), s=float(gl_VertexID>>1)*2.0-1.0; vP=mix(aP0,aP1,t); vQ=mix(aQ0,aQ1,t);
  float b=s*(vP.x+${MARGIN}); vW=mix(aEnds.xy,aEnds.zw,t)+mix(aRight.xy,aRight.zw,t)*b; vB=vec2(b,vQ.w);
  gl_Position=vec4((vW*uInv-aTile)*2.0-1.0,0.0,1.0);
}`;
const RIBBON_FS = NOISE + `
in vec2 vW,vB; in vec4 vP,vQ; out vec4 o;
void main(){
  float b=vB.x,s=vB.y,hw=vP.x,mess=vP.w;
  vec4 na=textureLod(uNoiseTex,vW/6.1,0.0), nb=textureLod(uNoiseTex,vW/1.9+0.37,1.0);
  float e=abs(b)-hw+(na.r-0.5)*0.16*(0.2+mess)+(nb.g-0.5)*0.17*(0.18+mess);       // metres outside the cut, with a torn edge
  float wall=1.0-smoothstep(-0.055,0.03,e), t=clamp(b/max(hw,0.04),-1.0,1.0);
  // Grit under the base leaves scratches along the way it went; a chattering edge leaves ribs across it.
  float scr=textureLod(uNoiseTex,vec2(b*0.85+0.13,s*0.021),0.0).g-0.5, rib=sin(s*37.0+scr*9.0+na.g*14.0+nb.r*8.0)*smoothstep(0.3,1.0,mess)*smoothstep(0.44,0.68,nb.g); // here and there: all the way down it is a ladder
  float d=vP.y*clamp(0.82+0.42*vP.z*t+scr*1.5*(0.25+mess)+(nb.r-0.5)*1.0*mess+rib*0.10,0.1,1.35);
  float side=b>0.0?vQ.y:vQ.x, lump=0.30+1.25*smoothstep(0.34,0.72,nb.r*0.6+na.g*0.4);
  float k=(e-0.07)/(0.055+0.06*side), ridge=exp(-k*k)*smoothstep(-0.06,0.015,e); // k is negative on the inside, where pow() may give anything
  float fall=exp(-max(e,0.0)/(0.10+0.50*vQ.z*side))*step(-0.02,e), near=(1.0-smoothstep(${(MARGIN * 0.6).toFixed(2)},${(MARGIN - 0.05).toFixed(2)},abs(b)-hw));
  float c=(crumbs(vW,0.19,fall*0.85*side)*1.0+crumbs(vW+3.3,0.115,fall*1.1*side)*1.1)*near;
  o=vec4(wall*d,clamp(side*ridge*lump+c*(5.0+6.0*side),0.0,1.0),0.0,1.0);
}`;

const SPLAT_VS = `
layout(location=0) in vec4 aPos;    // centre xz, radii
layout(location=1) in vec4 aRot;    // cos, sin of the long axis, depth, rim
layout(location=2) in vec4 aLook;   // tile xz, seed, rays
uniform float uInv;
out vec2 vW,vL; flat out vec4 vD; flat out float vR;
void main(){
  vec2 q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0)*2.1; vL=q; vec2 m=q*aPos.zw;
  vW=aPos.xy+vec2(aRot.x*m.x-aRot.y*m.y,aRot.y*m.x+aRot.x*m.y); vD=vec4(aRot.zw,aLook.zw); vR=min(aPos.z,aPos.w);
  gl_Position=vec4((vW*uInv-aLook.xy)*2.0-1.0,0.0,1.0);
}`;
const SPLAT_FS = NOISE + `
in vec2 vW,vL; flat in vec4 vD; flat in float vR; out vec4 o;
void main(){
  vec4 na=textureLod(uNoiseTex,vW/4.3+vD.z,0.0), nb=textureLod(uNoiseTex,vW/1.5+vD.z*3.0,1.0);
  float ang=atan(vL.y,vL.x)/6.2831853, r=length(vL)+(na.r-0.5)*0.55+(nb.g-0.5)*0.38;
  float ray=textureLod(uNoiseTex,vec2(ang*2.0+vD.z,length(vL)*0.05+vD.z),0.0).r; ray=smoothstep(0.40,0.72,ray);
  float k=(r-1.10)/0.16, bowl=1.0-smoothstep(0.55,1.02,r), out1=exp(-k*k)*smoothstep(0.90,1.02,r);
  float fall=exp(-max(r-1.05,0.0)*(3.4-1.8*ray*vD.w))*step(1.0,r)*(1.0-smoothstep(1.6,2.05,length(vL)));
  float g=vD.y*(out1*(0.45+0.9*nb.r)+fall*ray*0.5*vD.w)+(crumbs(vW,0.21,fall*vD.y)+crumbs(vW+1.7,0.12,fall*vD.y*1.2))*8.0*vD.y;
  o=vec4(vD.x*bowl*clamp(0.65+0.8*(nb.r-0.35)+0.35*(1.0-r),0.1,1.3),clamp(g,0.0,1.0),0.0,1.0);
}`;

export class Trails {
  constructor({ quality = 'high' } = {}) {
    this.quality = quality;
    // The window sits mostly behind the rider, where the track is, so it can be smaller and sharper than one centred on him.
    this.size = 48; this.texel = this.size / N; this.lead = 0.29 * this.size;
    this.ribbonP = new Program('trail-ribbon', RIBBON_VS, RIBBON_FS); this.splatP = new Program('trail-splat', SPLAT_VS, SPLAT_FS);
    this.rt = new Target(N, N, { color: [{ ...fmtLDR(), wrap: gl.REPEAT }] });
    this.rib = new Float32Array(MAX * STRIDE); this.ribs = 0; this.spl = new Float32Array(MAX * 12); this.spls = 0;
    this.rBuf = new DynBuffer(this.rib.byteLength); this.sBuf = new DynBuffer(this.spl.byteLength);
    const a = (buffer, loc, size, stride, offset) => ({ buffer, loc, size, stride: stride * 4, offset: offset * 4, div: 1 }), strip = { count: 4, mode: gl.TRIANGLE_STRIP };
    this.rMesh = new Mesh({ attrs: [0, 1, 2, 3, 4, 5].map((i) => a(this.rBuf.b, i, 4, STRIDE, i * 4)).concat(a(this.rBuf.b, 6, 2, STRIDE, 24)), ...strip });
    this.sMesh = new Mesh({ attrs: [0, 1, 2].map((i) => a(this.sBuf.b, i, 4, 12, i * 4)), ...strip });
    this.win = [0, 0, this.size, 1 / this.size]; this.out = { tex: this.rt.tex, win: this.win };
    this.a = new Float64Array(13); this.b = new Float64Array(13); // cross-sections: x, z, right xz, half width, depth, tilt, mess, rims, debris, distance, and on skis how far each track is from the middle
    this.a2 = new Float64Array(13); this.b2 = new Float64Array(13); // the same for somebody else's track
    this.dir = [0, -1]; this.lo = [0, 0]; this.v = [0, 0, 0]; this.reset();
  }
  bake(tex) { this.noise = tex.noise; this.U = { uNoiseTex: tex.noise, uInv: 1 / this.size }; this.wipe(); }
  reset() { this.sat = null; this.down = false; this.open = false; this.fresh = true; this.s = 0; this.since = 0; this.air = 0; this.mode = ''; }
  get trail() { return this.out; }

  wipe() {
    this.rt.bind(); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  update(R, dt, world) {
    if (!(dt > 0) || !this.noise) return;
    const P = R.pos, v = R.vel, sp = Math.hypot(v[0], v[2]);
    this.rt.bind();
    this.scroll(P, v, sp, Math.min(dt, 0.1));
    const onSnow = R.mode === 'ground' || R.mode === 'finish' || R.mode === 'crash';
    if (onSnow) {
      if (!this.down && this.air > 0.12 && !this.fresh) this.landed(R);
      this.section(R, sp, this.b);
      const jump = Math.hypot(this.b[0] - this.a[0], this.b[1] - this.a[1]);
      if (this.down && jump < 3 + sp * dt * 3) { if (jump > 0.02) { this.sweep(jump, sp, dt); this.swap(); } } else this.swap();
      if (R.mode === 'crash') this.bodyMarks(R, sp, dt);
      this.seat(R);
      this.air = 0;
    } else { if (R.mode === 'air') this.air += dt; this.v[0] = v[0]; this.v[1] = v[1]; this.v[2] = v[2]; }
    this.down = onSnow; this.fresh = false; this.mode = R.mode;
    this.flush();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // Rider and snow are x, y, z metres from where they were, see chain.js, and the tracks come along. In whole texels: nobody sees the rest.
  shift({ x, z }) {
    const { lo, texel, rt } = this, mx = Math.round(x / texel), mz = Math.round(z / texel), wrap = (m) => ((m % N) + N) % N, i = wrap(mx), k = wrap(mz);
    for (const s of [this.a, this.b]) { s[0] += x; s[1] += z; }
    lo[0] += mx; lo[1] += mz; if (!i && !k) return; // the picture repeats, so this is where it was
    const to = this.spare ||= new Target(N, N, { color: [{ ...fmtLDR(), wrap: gl.REPEAT }] });
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb);
    for (const [a0, a1, a] of [[0, N - i, i], [N - i, N, i - N]]) for (const [b0, b1, b] of [[0, N - k, k], [N - k, N, k - N]]) if (a1 > a0 && b1 > b0) gl.blitFramebuffer(a0, b0, a1, b1, a0 + a, b0 + b, a1 + a, b1 + b, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    this.rt = to; this.spare = rt; this.out.tex = to.tex;
  }
  // Somebody else's track, who: what is remembered of it (see `path`). Snow is only kept for the window round the player, so what they cut
  // further down the hill waits in a queue until the window comes to it.
  path() { return { q: new Float32Array(QUEUE * 16), at: 0, n: 0, x: 1e9, z: 0, s: 0, air: 0, v: [0, 0, 0], last: new Float64Array(13), open: false }; }
  forget(who) { who.n = 0; who.at = 0; who.x = 1e9; who.open = false; who.air = 0; }
  // Remember where they have been. Cheap, and needs no drawing: call it for everybody every frame.
  note(who, R, dt) {
    const v = R.vel, sp = Math.hypot(v[0], v[2]), on = R.mode === 'ground' || R.mode === 'finish' || R.mode === 'crash';
    if (!on) { if (R.mode === 'air') who.air += dt; who.v[0] = v[0]; who.v[1] = v[1]; who.v[2] = v[2]; who.x = 1e9; return; }
    const far = Math.hypot(R.pos[0] - who.x, R.pos[2] - who.z); if (far < 0.45) return;
    const keep = this.s, b = this.b; this.s = who.s; this.section(R, sp, b); this.s = keep;
    if (who.n >= QUEUE) { who.at = (who.at + 1) % QUEUE; who.n--; }
    const o = ((who.at + who.n++) % QUEUE) * 16, q = who.q; for (let i = 0; i < 12; i++) q[o + i] = b[i]; q[o + 15] = b[12];
    q[o + 12] = far > 4 ? 1 : 0; q[o + 13] = 0;
    if (far > 4 && who.air > 0.12) { const n = R.n, w = who.v; q[o + 13] = 0.2 + sat((-(w[0] * n[0] + w[1] * n[1] + w[2] * n[2]) - 1) / 9); q[o + 14] = R.surface === 'powder' ? 0.5 + 0.5 * R.powder : R.surface === 'ice' ? 0.12 : 0.42; }
    who.air = 0; who.x = R.pos[0]; who.z = R.pos[2]; if (far < 4) who.s += far;
  }
  // Cut whatever of these people's tracks lies inside the window by now. Call after update().
  others(paths) {
    if (!this.noise || this.fresh || !paths.length) return;
    const { a, b, s } = this; this.a = this.a2; this.b = this.b2; let bound = false;
    for (const who of paths) if (who.n && this.ripe(who)) { if (!bound) { this.rt.bind(); bound = true; } this.lay(who); }
    this.a = a; this.b = b; this.s = s; if (bound) { this.flush(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  }
  ripe(who) { return who.q[who.at * 16 + 1] - this.win[1] > 2.6 - this.size / 2; } // their oldest mark is not further down than the window
  lay(who) {
    const { win, size, a, b } = this, half = size / 2 - 2.6, q = who.q, l = who.last; let n = 0;
    while (who.n && n < 40) {
      const o = who.at * 16, dx = q[o] - win[0], dz = q[o + 1] - win[1];
      if (dz > half) { who.at = (who.at + 1) % QUEUE; who.n--; who.open = false; continue; } // left behind
      if (dz < -half || Math.abs(dx) > half) return;                                         // still to come
      if (q[o + 13] > 0) this.crater(q, o);
      if (who.open && !q[o + 12]) { const d = Math.hypot(q[o] - l[0], q[o + 1] - l[1]); for (let i = 0; i < 12; i++) { a[i] = l[i]; b[i] = q[o + i]; } a[12] = l[12]; b[12] = q[o + 15]; this.s = who.along || 0; this.sweep(d); who.along = this.s; }
      for (let i = 0; i < 12; i++) l[i] = q[o + i]; l[12] = q[o + 15]; who.open = true; who.at = (who.at + 1) % QUEUE; who.n--; n++;
    }
  }
  crater(q, o) { const h = q[o + 13] - 0.2, k = q[o + 14]; this.splat(q[o], q[o + 1], 0.80 + 0.28 * h, 0.26 + 0.34 * h, q[o + 3], -q[o + 2], (0.45 + 0.6 * h) * k, (0.35 + 0.65 * h) * k, h); }
  swap() { const t = this.a; this.a = this.b; this.b = t; }

  // Move the window and clear the rows and columns that scroll in. Work in whole texels of an endless plane.
  scroll(P, v, sp, dt) {
    const d = this.dir, w = this.win, lo = this.lo;
    if (sp > 1) { const k = 1 - Math.exp(-(this.fresh ? 1e3 : 1.6) * dt); d[0] += (v[0] / sp - d[0]) * k; d[1] += (v[2] / sp - d[1]) * k; }
    w[0] = P[0] - d[0] * this.lead; w[1] = P[2] - d[1] * this.lead;
    const nx = Math.floor((w[0] - this.size / 2) / this.texel), nz = Math.floor((w[1] - this.size / 2) / this.texel), mx = nx - lo[0], mz = nz - lo[1];
    lo[0] = nx; lo[1] = nz; if (!mx && !mz) return;
    gl.clearColor(0, 0, 0, 0); gl.enable(gl.SCISSOR_TEST);
    if (this.fresh || Math.abs(mx) >= N || Math.abs(mz) >= N) { gl.scissor(0, 0, N, N); gl.clear(gl.COLOR_BUFFER_BIT); this.fresh = true; }
    else for (let ax = 0; ax < 2; ax++) {
      const m = ax ? mz : mx; if (!m) continue;
      let i = (((m > 0 ? lo[ax] + N - m : lo[ax]) % N) + N) % N, n = Math.abs(m);
      while (n > 0) { const c = Math.min(n, N - i); if (ax) gl.scissor(0, i, N, c); else gl.scissor(i, 0, c, N); gl.clear(gl.COLOR_BUFFER_BIT); n -= c; i = 0; }
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  // What the board cuts at this instant, looking along the direction of travel.
  section(R, sp, o) {
    const P = R.pos, v = R.vel, q = R.q, crash = R.mode === 'crash';
    let nx = 1 - 2 * (q[1] * q[1] + q[2] * q[2]), nz = 2 * (q[0] * q[2] - q[1] * q[3]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; // nose on the ground
    let tx = nx, tz = nz; if (sp > 0.8) { tx = v[0] / sp; tz = v[2] / sp; }
    const rx = -tz, rz = tx, cross = Math.abs(nx * rx + nz * rz), along = Math.sqrt(Math.max(0, 1 - cross * cross)); // how sideways the board is
    const lean = Math.min(1, Math.abs(R.edge)), carve = sat(R.carve), slip = Math.max(sat(R.slip), smooth(0.12, 0.8, cross)), pw = R.surface === 'powder' ? R.powder : 0, ice = R.surface === 'ice' ? 1 : 0;
    // Hard snow only feels the edge, so a carve is a pencil line. In powder the whole base sinks in.
    const line = lerp(0.24, 0.075, smooth(0.12, 0.6, lean)), hardW = CONTACT * cross + line * along, softW = CONTACT * cross + (BASE + 0.10) * along;
    const hardD = lerp(0.035, 0.13 + 0.20 * carve, smooth(0.1, 0.5, lean)) + 0.10 * slip * sat(sp / 8), softD = 0.40 + 0.30 * carve + 0.18 * slip + 0.12 * sat(1 - sp / 9);
    // The toe edge (+z) is on the right when the nose leads; the deep side of the cut is the working edge.
    const lead = nx * tx + nz * tz < 0 ? -1 : 1, turn = (R.edge >= 0 ? 1 : -1) * lead, work = Math.max(carve, slip) * sat(sp / 7);
    o[0] = P[0] + tx * 0.22 * along; o[1] = P[2] + tz * 0.22 * along; o[2] = rx; o[3] = rz;
    o[4] = 0.5 * lerp(hardW, softW, pw); o[5] = lerp(hardD, softD, pw) * (1 - 0.88 * ice); o[6] = turn * lean * lerp(1, 0.75, slip); o[7] = sat(0.10 + 0.75 * slip + 0.15 * pw);
    const outR = 0.10 + 0.85 * work * (0.45 + 0.55 * pw), inR = 0.08 + 0.22 * pw + 0.10 * work, k = (0.55 + 0.45 * pw) * (1 - 0.9 * ice), base = pw * 0.22;
    o[8] = (turn > 0 ? outR : inR) * k + base; o[9] = (turn > 0 ? inR : outR) * k + base; o[10] = sat(work * 1.1) * (1 - ice);
    if (crash) { o[4] = 0.30 + 0.12 * Math.sin(this.s * 2.3); o[5] = 0.30 + 0.35 * Math.max(pw, 0.3) * sat(sp / 6); o[6] = 0.4 * Math.sin(this.s * 1.7); o[7] = 1; o[8] = 0.45; o[9] = 0.45; o[10] = 0.8; }
    o[12] = 0;
    if (R.gear === 'ski' && !crash) { // each ski draws a line of its own. The further across they stand, the closer the two run, until they brush out one wide band
      const w = lerp(line * 0.62, SKI + 0.05, pw); o[12] = lerp(...APART, smooth(0.1, 0.6, lean)) * along; o[4] = 0.5 * (LONG * cross + w * along); o[0] = P[0]; o[1] = P[2];
    }
    if (R.world && ice) o[5] *= 0.8;
  }

  // One quad per third of a metre, bent along the path between the two sections.
  sweep(dist, sp, dt) {
    const a = this.a, b = this.b, n = Math.min(24, Math.max(1, Math.ceil(dist / 0.34))), s0 = this.s; this.s = s0 + dist; a[11] = s0; b[11] = this.s;
    let px = a[0], pz = a[1], prx = a[2], prz = a[3], pt = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n, h1 = t * t * t - 2 * t * t + t, h2 = t * t * t - t * t, m = t * t * (3 - 2 * t);
      // Hermite: tangents are the travel directions, which are the right vectors turned a quarter back
      const x = a[0] + (b[0] - a[0]) * m + (a[3] * h1 + b[3] * h2) * dist, z = a[1] + (b[1] - a[1]) * m - (a[2] * h1 + b[2] * h2) * dist;
      let rx = a[2] + (b[2] - a[2]) * t, rz = a[3] + (b[3] - a[3]) * t; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l;
      this.quad(px, pz, prx, prz, pt, x, z, rx, rz, t);
      px = x; pz = z; prx = rx; prz = rz; pt = t;
    }
  }
  quad(x0, z0, rx0, rz0, t0, x1, z1, rx1, rz1, t1) {
    const { a, b } = this, g0 = lerp(a[12], b[12], t0), g1 = lerp(a[12], b[12], t1);
    if (g0 + g1 < 0.02) this.band(x0, z0, rx0, rz0, t0, x1, z1, rx1, rz1, t1, 1, 1);
    else for (let s = -1; s < 2; s += 2) this.band(x0 + rx0 * g0 * s, z0 + rz0 * g0 * s, rx0, rz0, t0, x1 + rx1 * g1 * s, z1 + rz1 * g1 * s, rx1, rz1, t1, s < 0 ? 1 : 0.4, s < 0 ? 0.4 : 1); // little is piled up between the skis
  }
  band(x0, z0, rx0, rz0, t0, x1, z1, rx1, rz1, t1, left, right) {
    const { a, b, size, rib } = this, reach = (Math.max(a[4], b[4]) + MARGIN + 0.4) / size, u = (x0 + x1) / 2 / size, w = (z0 + z1) / 2 / size, fu = Math.floor(u), fw = Math.floor(w);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cu = u - fu - i, cw = w - fw - j; if (cu < -reach || cu > 1 + reach || cw < -reach || cw > 1 + reach) continue;
      if (this.ribs >= MAX) this.flush();
      const o = this.ribs++ * STRIDE;
      rib[o] = x0; rib[o + 1] = z0; rib[o + 2] = x1; rib[o + 3] = z1; rib[o + 4] = rx0; rib[o + 5] = rz0; rib[o + 6] = rx1; rib[o + 7] = rz1;
      for (let k = 0; k < 8; k++) { const p = a[4 + k], d = b[4 + k] - p; rib[o + 8 + (k & 3) + (k >> 2) * 8] = p + d * t0; rib[o + 12 + (k & 3) + (k >> 2) * 8] = p + d * t1; }
      rib[o + 16] *= left; rib[o + 20] *= left; rib[o + 17] *= right; rib[o + 21] *= right;
      rib[o + 24] = fu + i; rib[o + 25] = fw + j;
    }
  }
  splat(x, z, ra, rb, c, s, depth, rim, rays) {
    const { size, spl } = this, reach = (Math.max(ra, rb) * 2.1) / size, u = x / size, w = z / size, fu = Math.floor(u), fw = Math.floor(w), id = (this.s * 7.31 + x * 3.7 + z * 1.9) % 1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cu = u - fu - i, cw = w - fw - j; if (cu < -reach || cu > 1 + reach || cw < -reach || cw > 1 + reach) continue;
      if (this.spls >= MAX) this.flush();
      const o = this.spls++ * 12;
      spl[o] = x; spl[o + 1] = z; spl[o + 2] = ra; spl[o + 3] = rb; spl[o + 4] = c; spl[o + 5] = s; spl[o + 6] = depth; spl[o + 7] = rim; spl[o + 8] = fu + i; spl[o + 9] = fw + j; spl[o + 10] = id; spl[o + 11] = rays;
    }
  }
  // Back on the snow: a crater under the board, longer along it, deeper the harder it came down.
  landed(R) {
    const q = R.q, n = R.n, v = this.v, hit = sat((-(v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) - 1) / 9), soft = R.surface === 'powder' ? 0.5 + 0.5 * R.powder : R.surface === 'ice' ? 0.12 : R.surface === 'groomed' ? 0.42 : 0; if (hit * soft < 0.03) return;
    let x = 1 - 2 * (q[1] * q[1] + q[2] * q[2]), z = 2 * (q[0] * q[2] - q[1] * q[3]); const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (R.gear === 'ski') { for (let s = -1; s < 2; s += 2) this.splat(R.pos[0] - z * 0.14 * s, R.pos[2] + x * 0.14 * s, 0.84 + 0.28 * hit, 0.14 + 0.26 * hit, x, z, (0.45 + 0.6 * hit) * soft, (0.30 + 0.6 * hit) * soft, hit); return; }
    this.splat(R.pos[0], R.pos[2], 0.80 + 0.28 * hit, 0.26 + 0.34 * hit, x, z, (0.45 + 0.6 * hit) * soft, (0.35 + 0.65 * hit) * soft, hit);
  }
  // Hips, shoulders and board go in one after the other.
  bodyMarks(R, sp, dt) {
    this.since += sp * dt; if (this.since < 0.42 || sp < 0.6) return; this.since = 0;
    const r = (k) => { const x = Math.sin(this.s * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, soft = R.surface === 'powder' ? 0.55 + 0.45 * R.powder : 0.4, a = r(1) * 6.283, k = sat(sp / 10);
    this.splat(R.pos[0] + (r(2) - 0.5) * 0.7, R.pos[2] + (r(3) - 0.5) * 0.7, 0.24 + 0.36 * r(4), 0.16 + 0.16 * r(5), Math.cos(a), Math.sin(a), soft * (0.45 + 0.55 * r(6)), soft * (0.5 + 0.5 * k), 0.4 * k);
  }

  // Where somebody sat or knelt, for the next one to see. Pressed in once, as they come down on it.
  seat(R) {
    const { rest } = R, lying = rest === 'sit' || rest === 'kneel'; if (!lying) { this.sat = null; return; }
    if (this.sat === rest || R.restT < (R.restWas === 'stand' ? REST.drop : 0.8 * REST.roll)) return; this.sat = rest;
    const { n, pos: [x, , z] } = R, l = Math.hypot(n[0], n[2]) || 1, ux = -n[0] / l, uz = -n[2] / l, soft = R.surface === 'powder' ? 0.55 + 0.45 * R.powder : R.surface === 'ice' ? 0.1 : 0.34;
    const ski = R.gear === 'ski';
    if (rest === 'sit') { const f = (ski ? 0.52 : 0.64) * n[1]; this.splat(x + ux * f, z + uz * f, 0.27, 0.22, uz, -ux, 0.85 * soft, 0.55 * soft, 0.15); }
    else if (ski) this.splat(x + ux * 0.20, z + uz * 0.20, 0.22, 0.12, ux, uz, 0.75 * soft, 0.4 * soft, 0.1);
    else for (let s = -1; s < 2; s += 2) this.splat(x + ux * 0.32 + uz * 0.2 * s, z + uz * 0.32 - ux * 0.2 * s, 0.24, 0.11, ux, uz, 0.75 * soft, 0.4 * soft, 0.1);
  }

  // Overlaps keep the deeper cut and the higher rim instead of adding up. Runs between frames, where depth test and culling are off,
  // and leaves them off: asking the driver for the old state would stall some browsers.
  flush() {
    if (!this.ribs && !this.spls) return;
    gl.viewport(0, 0, N, N); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.blendEquation(gl.MAX);
    if (this.ribs) { this.rBuf.upload(this.rib, this.ribs * STRIDE); this.ribbonP.use().set(this.U); this.rMesh.draw(this.ribs); }
    if (this.spls) { this.sBuf.upload(this.spl, this.spls * 12); this.splatP.use().set(this.U); this.sMesh.draw(this.spls); }
    this.ribs = this.spls = 0; gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  }
}
