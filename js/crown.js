// Where the slope gives way: a crack that runs out to both sides faster than one can look, the step it leaves in the snow, and the slab below it going to
// pieces as it slides. One sees that once, from below, over the shoulder. All of it is worked out on the graphics card from the seconds since it broke,
// so it moves on that clock and not on the slowed down one of the ride, and costs nothing to anybody but one draw call while there is something to see.
import { gl, Program, Mesh, DynBuffer, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, shared } from './shading.js';
import { clamp, rng, smooth } from './math.js';

const HALF = 46, RUN = 62, DELAY = 0.30, LASTS = 11;       // metres it runs to each side, metres a second, seconds from the event until it starts, seconds until it is all gone
const DOWN = [0, 5, 12, 22], ROWS = { high: 9, medium: 7, low: 5 }, STEP = { high: 1.5, medium: 1.9, low: 2.6 }; // how far down the slope the snow under a slab is known; rows of slabs, and how wide they are, metres
const VS = FRAME_GLSL + `
layout(location=0) in vec3 aQ; layout(location=1) in vec4 aP; layout(location=2) in vec4 aH; layout(location=3) in vec4 aK;
// One corner aQ of a slab: aP where it lies, metres to the right and down from the middle of the edge, half its size; aH the height of the snow there and further down;
// aK seconds until it lets go, seed, half as thick as it is, 0. Of a piece of the step (aK.w 1): aP its two ends and how far down they are, aH the snow at both and how high it stands, aK.xz when the crack gets there.
uniform vec4 uAt, uHow; out vec3 vP; out vec3 vO; flat out vec3 vK; // uAt: the middle of the edge, seconds. uHow: metres down of the four heights
vec3 turn(vec3 v, float a, float b){ float c=cos(a), s=sin(a); v=vec3(c*v.x+s*v.z,v.y,c*v.z-s*v.x); c=cos(b); s=sin(b); return vec3(v.x,c*v.y-s*v.z,c*v.z+s*v.y); }
float snow(float s){ return s<uHow.y?mix(aH.x,aH.y,s/uHow.y):s<uHow.z?mix(aH.y,aH.z,(s-uHow.y)/(uHow.z-uHow.y)):mix(aH.z,aH.w,(s-uHow.z)/(uHow.w-uHow.z)); }
void main(){
  vO=aQ;
  if(aK.w>0.5){ // it stands up as the crack comes by, and lies down again long after nobody looks
    float t=uAt.w-mix(aK.x,aK.z,aQ.x), up=smoothstep(0.0,0.3,t)*(1.0-smoothstep(${(LASTS - 3).toFixed(1)},${LASTS.toFixed(1)},uAt.w)); vK=vec3(aK.y,1.0,smoothstep(0.0,0.1,t));
    vP=vec3(uAt.x+mix(aP.x,aP.y,aQ.x),mix(aH.x,aH.y,aQ.x)+aQ.y*up*mix(aH.z,aH.w,aQ.x)-0.06,uAt.z-mix(aP.z,aP.w,aQ.x)-aQ.z); }
  else {
    float t=max(uAt.w-aK.x,0.0), a=3.4+2.2*aK.y, s=min(min(0.5*a*t*t,a*1.6*t),uHow.w*1.4), go=smoothstep(0.0,0.5,t), w=1.0-0.45*smoothstep(1.5,5.0,t); vK=vec3(aK.y,0.0,step(0.001,t));
    float y=snow(s), lean=atan((y-snow(s+0.8))/0.8), hop=go*(0.5+0.5*sin(t*(5.0+4.0*aK.y)+aK.y*40.0)); vec2 h=fract(sin(aQ.xz*vec2(12.9,78.2)+aK.y*vec2(91.7,43.3)+aQ.zx*7.1)*43758.5); // no two alike
    vP=vec3(uAt.x+aP.x*(1.0+0.02*s),y+aK.z*mix(-0.9,0.45,go)+0.25*hop-1.4*aK.z*smoothstep(4.0,6.5,t),uAt.z-aP.y-s)+turn(vec3(aQ.x*(0.45+0.75*h.x),aQ.y*(aQ.y>0.0?0.7+0.5*h.y:1.0),aQ.z*(0.45+0.75*h.y))*vec3(aP.z,aK.z,aP.w)*w,(aK.y-0.5)*(1.3+1.6*smoothstep(0.0,2.5,t)),-lean+(aK.y-0.4)*0.45*hop); } // downhill is -z, so with the slope is -lean
  gl_Position=uViewProj*vec4(vP,1.0);
}`;
const FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vP, vO; flat in vec3 vK; out vec4 o;
void main(){
  if(vK.z<=0.01) discard;
  vec3 e1=dFdx(vP), e2=dFdy(vP), n=normalize(cross(e1,e2)+vec3(1e-6)), v=normalize(uCam.xyz-vP); if(dot(n,v)<0.0) n=-n;
  vec3 g=texture(uNoiseTex,vP.xz*0.11+vP.y*0.17+vK.x).rga-0.5; n=normalize(n+g*vec3(0.7,0.35,0.7));
  float side=1.0-smoothstep(0.35,0.85,abs(n.y)), s=sunShadow(vP,n), ao=vK.y>0.5?mix(0.35,0.95,smoothstep(0.0,1.0,vO.y)):mix(0.45,1.0,smoothstep(-0.9,0.7,vO.y));
  vec3 c=snowShade(vP,n,v,s*(vK.y>0.5?0.55:1.0),ao);
  float band=texture(uNoiseTex,vec2(vK.x*0.7+vP.x*0.012,vP.y*0.45)).r; c*=1.0-side*(0.16+0.22*smoothstep(0.38,0.62,band)); // a broken edge is blue, and shows the storms it was laid down in
  c*=mix(vec3(1.0),vK.y>0.5?vec3(0.34,0.44,0.60):vec3(0.86,0.94,1.03),side); // the step is what one is to see from down there, so its face is dark
  o=finish(c,1.0);
}`;
const BOX = [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], FACES = [[0, 3, 2, 1], [0, 1, 5, 4], [0, 4, 7, 3], [1, 2, 6, 5]]; // seen from below, from the front and from the sides: that is all there is
const SLAB = FACES.flatMap((f) => [0, 1, 2, 0, 2, 3].flatMap((c) => BOX[f[c]])), RISE = [[0, 0, 0], [1, 0, 0], [1, 1, -0.15], [0, 0, 0], [1, 1, -0.15], [0, 1, -0.15], [0, 1, -0.15], [1, 1, -0.15], [1, 0, -7], [0, 1, -0.15], [1, 0, -7], [0, 0, -7]].flat(); // of the step: its face, and the snow behind it, which comes back to the slope after seven metres

export class Crown {
  constructor({ quality = 'high' } = {}) {
    this.wide = STEP[quality] || STEP.high; this.rows = ROWS[quality] || ROWS.high; this.p = new Program('crown', VS, FS); this.t = 99; this.edge = null; this.trying = false; this.u = { uAt: new Float32Array(4), uHow: DOWN };
    this.parts = [SLAB, RISE].map((q, i) => { const n = Math.ceil(2 * HALF / this.wide) * (i ? 1 : this.rows), buf = new DynBuffer(n * 48); return { buf, n: 0, mesh: new Mesh({ attrs: [{ loc: 0, size: 3, data: new Float32Array(q) }, ...[1, 2, 3].map((loc, k) => ({ loc, size: 4, buffer: buf.b, stride: 48, offset: k * 16, div: 1 }))], count: q.length / 3 }) }; });
  }
  // The numbers, and nothing of the graphics card: slabs and pieces of the step, twelve for each. world: heightAt and lineX. edge: metres down.
  static lay(world, edge, wide, rows, seed = 1) {
    const r = rng(seed * 7919 + 5), x0 = world.lineX(edge), n = Math.ceil(2 * HALF / wide), slabs = new Float32Array(n * rows * 12), step = new Float32Array(n * 12); let m = 0, w = 0;
    const jag = Array.from({ length: n + 1 }, (_, i) => 7.8 + 1.3 * Math.sin(i * wide * 0.13 + seed) + (r() - 0.5) * 1.7 + 5 * smooth(0.55, 1, Math.abs(2 * i / n - 1))); // far enough down for there to be snow all the way and not the foot of the summit rocks, and it bends down the hill towards its ends
    const at = (u, d) => world.heightAt(x0 + u, -d), when = (u) => DELAY + Math.abs(u) / RUN, end = (i) => Math.max(0.02, 1.55 * Math.min(1, 7 * Math.min(i, n - i) / n) * (0.85 + 0.3 * Math.sin(i * 2.4)));
    const H = jag.map((d, i) => at((i / n * 2 - 1) * HALF, edge + d)), steep = (i) => i < 0 || i >= n ? 0 : Math.abs(H[i + 1] - H[i]) / wide > 0.7 || Math.abs(at((i / n * 2 - 1) * HALF, edge + jag[i] - 2) - H[i]) > 2.4;
    for (let i = 0; i < n; i++) { const a = (i / n * 2 - 1) * HALF, b = ((i + 1) / n * 2 - 1) * HALF; if (steep(i)) continue; /* rock comes through there: it does not crack */ step.set([a, b, jag[i], jag[i + 1], H[i], H[i + 1], steep(i - 1) ? 0.02 : end(i), steep(i + 1) ? 0.02 : end(i + 1), when(a), r(), when(b), 1], (w++) * 12); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const u = ((i + 0.5 + (r() - 0.5) * 0.35 + (j % 2) * 0.5) / n * 2 - 1) * HALF, k = clamp(Math.round((u / HALF + 1) / 2 * n), 0, n), q = r(), size = wide * (q < 0.12 ? 0.85 : 0.38 + 0.36 * q), hw = size * (0.8 + 0.5 * r()), hl = size * (0.6 + 0.5 * r()), s = r(), late = 0.22 * r(), thick = (0.20 + 0.26 * r()) * (1 - 0.55 * smooth(0.7, 1, Math.abs(u) / HALF));
      if (Math.abs(u) > HALF * (1 - 0.03 * j) || r() < 0.06 * j) continue;
      const down = jag[k] + (j + 0.6 + 0.7 * (r() - 0.5)) * wide * 0.96, o = m++ * 12; slabs[o] = u; slabs[o + 1] = down; slabs[o + 2] = hw; slabs[o + 3] = hl; for (let q = 0; q < 4; q++) slabs[o + 4 + q] = at(u, edge + down + DOWN[q]);
      if (Math.abs(slabs[o + 4] - at(u + 1, edge + down)) > 1.4 || Math.abs(slabs[o + 4] - at(u, edge + down + 1)) > 1.6) { m--; continue; } // rock, not snow
      slabs[o + 8] = when(u) + 0.1 + 0.075 * j + late; slabs[o + 9] = s; slabs[o + 10] = thick; // from the crack downwards one after the other
    }
    return { x: x0, slabs, m, step, n: w };
  }
  break(world, edge, seed) {
    const { x, slabs, m, step, n } = Crown.lay(world, edge, this.wide, this.rows, seed), [a, b] = this.parts; this.edge = edge; this.u.uAt[0] = x; this.u.uAt[2] = -edge;
    a.buf.upload(slabs, m * 12); a.n = m; b.buf.upload(step, n * 12); b.n = n;
  }
  reset() { this.edge = null; }
  prepare(view) { if (this.trying) { this.t = 2; return; } const S = view.slide; if (this.edge !== null && S && (!S.on || S.edge !== this.edge)) this.edge = null; this.t = S?.t ?? 99; } // another ride, or already another mountain
  draw(pass) {
    if (pass !== 'main' || this.edge === null || this.t < DELAY || this.t > LASTS) return;
    this.u.uAt[3] = this.t; gl.disable(gl.CULL_FACE); this.p.use().set(shared()).set(this.u); for (const { mesh, n } of this.parts) if (n) mesh.draw(n);
  }
}
