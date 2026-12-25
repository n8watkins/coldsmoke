// What the superpipe looks like (its shape: superpipe.js). The snow map has a hole where it stands; this is the exact surface that fills it: deck, lip,
// wall, floor, wall, lip, deck, in one sheet. The deck dives under the snow of the hill a few metres back, so there is no seam to see.
//
// A trench this deep makes its own light. Which of it lies in the sun and how much sky a place sees both follow from the shape, so they are worked
// out instead of looked up: sharp at any distance, which no shadow map is. The maps still bring the shadows of people, lamps and flags.
import { gl, Program, Mesh, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import { RADIUS, WALL, alongWall, wallS, wallArc, freshProbe } from './superpipe.js';
import { lerp, sat, clamp, smooth } from './math.js';

const { min, max, sin, cos, hypot, PI } = Math;
const num = (x) => x.toFixed(4);

const VS = FRAME_GLSL + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aUV;
out vec3 vP, vN; out vec4 vUV; out float vSky;
void main(){ vP=aPos; vN=aNrm.xyz; vSky=aNrm.w; vUV=aUV; gl_Position=uViewProj*vec4(aPos-uCam.xyz,0.0)+uViewProj*vec4(uCam.xyz,1.0); }`; // from the eye, see clip() in props.js

// vUV: metres down the pipe, metres of snow from the edge of the flat, metres of snow to the lip (below zero: on the deck), how steep, 0 to 1
const FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vP, vN; in vec4 vUV; in float vSky; out vec4 oC;
uniform sampler2D uTrailTex;
uniform vec4 uPipe, uEnds, uBowls[2], uLamps[4]; uniform float uFlood; // middle, start of the walls, height of the floor there, its fall; flat, end, sunk, height; from, length, width
float trailH(vec2 xz){ vec4 t=textureLod(uTrailTex,xz*uTrailWin.w,0.0); return t.g*0.085-t.r*0.17; }
float highAt(float d){ return uEnds.w*(1.0-smoothstep(uEnds.y,uEnds.z,d)); }
float lipS(float h){ return h<${num(RADIUS * (1 - cos(WALL.steep)))} ? sqrt(max(0.0,${num(RADIUS * RADIUS)}-(${num(RADIUS)}-h)*(${num(RADIUS)}-h))) : ${num(RADIUS * sin(WALL.steep))}+(h-${num(RADIUS * (1 - cos(WALL.steep)))})*${num(1 / Math.tan(WALL.steep))}; }
float lipU(float d){ float w=uEnds.x; for (int i=0;i<2;i++) { float t=(d-uBowls[i].x)/uBowls[i].y; if (t>0.0&&t<1.0) w+=uBowls[i].z*(0.5-0.5*cos(t*6.2831853)); } return w+lipS(highAt(d)); }
// Does the light clear the lip on its way in? Where the ray crosses the line of the lip, compare heights. 0 to 1, softer the further it has come.
float overLip(vec3 p, vec3 l){
  float k=length(l.xz); if (k<0.02) return 1.0;
  vec2 e=vec2(l.x,-l.z)/k, q=vec2(p.x-uPipe.x,-p.z); float rise=l.y/k, s=e.x<0.0?-1.0:1.0, t=0.0, d=q.y;
  if (abs(e.x)>0.02) for (int i=0;i<4;i++) { t=max(0.0,(s*lipU(d)-q.x)/e.x); d=q.y+e.y*t; if (t>400.0) break; } else t=1e3;
  if (q.y+e.y*t<uPipe.y) { float R=uEnds.x+lipS(uEnds.w); vec2 c=vec2(q.x,q.y-uPipe.y); float b=dot(c,e), h=b*b-dot(c,c)+R*R; if (h>0.0) t=max(0.0,sqrt(h)-b); d=q.y+e.y*t; }
  d=clamp(d,uPipe.y-60.0,uEnds.z); float lip=uPipe.z-(d-uPipe.y)*uPipe.w+highAt(d), over=p.y+rise*t-lip, soft=0.05+t*0.012;
  return t<0.05?1.0:smoothstep(-soft,soft,over);
}
void main(){
  vec3 toCam=uCam.xyz-vP; float dist=length(toCam); vec3 V=toCam/dist, L=uSunDir.xyz, Ng=normalize(vN), N=Ng;
  float lip=vUV.z, steep=vUV.w, a=vUV.y, deck=smoothstep(0.02,-0.02,lip), wall=smoothstep(0.02,0.25,steep)*(1.0-deck);
  vec3 up=normalize(vec3(0.0,1.0,0.0)-Ng*Ng.y+vec3(1e-4,0.0,0.0)), down=normalize(cross(up,Ng)); // in the snow: up the wall, and along the pipe
  vec4 n1=texture(uNoiseTex,vec2(vUV.x,a)/9.0), n2=texture(uNoiseTex,vec2(vUV.x,a)/1.3+0.3), big=texture(uNoiseTex,vec2(vUV.x*0.35,a)/37.0);
  float near=exp(-dist/45.0), mid=exp(-dist/220.0);

  // The floor and the deck are groomed, with the grain running down the hill. The cutter that carved the walls ran the same way: fine teeth, and
  // the seams between the sections of its arm, a hand deep at most.
  float u=vP.x-uPipe.x, g=mix(u,a,wall), px=fwidth(g), cord=1.0-smoothstep(0.16,0.42,px/0.13);
  vec2 s=vec2(cos(g*6.2831853/0.13)*mix(0.40,0.20,wall)*cord,0.0);                  // x across the grain, y along it
  float sec=a/2.35+0.12*sin(vUV.x*0.05), f=fract(sec)-0.5, w1=max(fwidth(sec),0.004), seam=(1.0-smoothstep(0.012,0.022+w1,0.5-abs(f)))*wall*smoothstep(0.9,2.2,lip)*(1.0-smoothstep(0.1,0.5,w1));
  s.x+=f*0.09*wall*mid-sign(f)*seam*0.35;
  // Every few metres it stopped and set off again, which leaves a faint rib from the floor to the lip.
  float rib=vUV.x/4.6+(big.g-0.5)*0.07, rf=fract(rib)-0.5, w2=max(fwidth(rib),0.004), bar=(1.0-smoothstep(0.02,0.035+w2,0.5-abs(rf)))*wall*(1.0-smoothstep(0.15,0.6,w2));
  s.y+=rf*0.05*wall-sign(rf)*bar*0.20;
  s+=(texture(uSnowTex,vec2(vUV.x/3.7,a/1.5)).yx*2.0-1.0)*0.10*near+(n1.rg-0.5)*0.16*mid;
  // Where everybody rides, the snow is scraped to ice: in long arcs up to the lip and down again.
  float arc=texture(uNoiseTex,vec2((vUV.x+a*0.8)/5.1,a/46.0)).r*0.6+texture(uNoiseTex,vec2((vUV.x-a*0.9)/3.3,a/39.0)+0.5).g*0.4;
  float ice=wall*smoothstep(0.18,0.85,steep)*smoothstep(0.40,0.60,arc+0.22*(steep-0.5));

  // The rider's own track. The map of it lies flat on the hill, so it is no good on what is nearly upright.
  float tao=1.0; vec2 tw=abs(vP.xz-uTrailWin.xy)/uTrailWin.z; float tin=(1.0-smoothstep(0.40,0.47,max(tw.x,tw.y)))*smoothstep(0.25,0.55,Ng.y);
  if (tin>0.0) { float e=uTrailWin.z/1024.0; vec2 gr=vec2(trailH(vP.xz+vec2(e,0.0))-trailH(vP.xz-vec2(e,0.0)),trailH(vP.xz+vec2(0.0,e))-trailH(vP.xz-vec2(0.0,e)))/(2.0*e); N=normalize(N-vec3(gr.x,0.0,gr.y)*0.55*tin); tao=1.0-0.25*smoothstep(0.0,0.9,textureLod(uTrailTex,vP.xz*uTrailWin.w,0.0).r)*tin; }
  vec3 across=normalize(mix(vec3(1.0,0.0,0.0)-Ng*Ng.x,up,wall)); N=normalize(N+across*s.x+down*s.y);

  float sky=vSky, sh=overLip(vP+Ng*0.03,L); if (sh>0.002) sh*=mix(sunShadow(vP,Ng),1.0,shadowFade(vP));
  // White walls light each other: what the sky does not reach is filled in from across, bluer than it came.
  float ao=(sky+(1.0-sky)*0.50)*tao*(1.0-0.16*seam)*(1.0-0.10*bar);
  vec3 col=snowShade(vP,N,V,sh,ao)+vec3(0.62,0.78,0.95)*uSunCol.rgb*(1.0-sky)*0.085*(1.0-0.5*sh)*max(L.y,0.15);
  col*=0.96+0.08*n1.b;

  if (ice>0.003) {
    vec3 Ni=normalize(Ng+(N-Ng)*0.35), H=normalize(L+V), R=reflect(-V,Ni); float fr=0.03+0.75*pow(1.0-max(dot(Ni,V),0.0),5.0), rough=0.6+0.8*n2.r;
    vec3 c=col*vec3(0.70,0.90,1.04)+skyReflect(vec3(R.x,abs(R.y),R.z))*fr*(0.35+0.65*sky)+uSunCol.rgb*sh*min(pow(max(dot(Ni,H),0.0),160.0)*2.6*rough,3.0);
    if (uFlood>0.0) for (int i=0;i<4;i++) { vec3 l=uLamps[i].xyz-vP; float d2=dot(l,l); l*=inversesqrt(d2); c+=vec3(0.90,0.96,1.0)*uFlood*uLamps[i].w*pow(max(dot(Ni,normalize(l+V)),0.0),90.0)*rough/(1.0+d2*0.0016); }
    col=mix(col,c,ice*0.85);
  }
  // Blue dye along the edge, so that you can see where the wall ends from the other side of the pipe: a hand on the deck, a foot down the wall.
  float n=(n2.g*0.6+n1.r*0.4-0.5), wide=max(fwidth(lip),0.0)*0.7, dye=smoothstep(-0.30-wide,-0.18,lip+n*0.10)*(1.0-smoothstep(0.24,0.42+wide,lip+n*0.16));
  dye=max(dye,(1.0-smoothstep(0.05,0.10+wide,abs(lip-1.9+n*0.06)))*0.42*step(0.25,abs(fract(vUV.x/3.0)-0.5))*step(6.0,highAt(vUV.x))); // and a dashed one where a good landing begins
  col*=exp(-vec3(3.4,1.15,0.10)*dye*(0.78+0.45*n2.b));
  oC=finish(col,1.0);
}`;

const SHADOW_VS = `layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; uniform mat4 uVP; void main(){ gl_Position=uVP*vec4(aPos-aNrm.xyz*0.12,1.0); }`; // a little behind itself, or it would shade itself in patches

// Share of the sky that a place in the trench sees, by the angles its two lips stand at: all but exact for something this long.
function skyAt(u, h, nu, nh, L, R, hi) {
  if (h >= hi - 1e-3) return 1;
  const to = (x) => { const a = Math.atan2(hi - h, x - u), n = Math.atan2(nh, nu); return a - n; }; // from the way it faces round to the lip
  const l = clamp(to(-L), -PI / 2, PI / 2), r = clamp(to(R), -PI / 2, PI / 2);
  return sat(0.5 * (sin(l) - sin(r)));
}

const DECK_AT = [6.2, 4.9, 3.4, 1.6, 0.5, 0.06];

export class Pipework {
  constructor({ quality = 'high' } = {}) {
    this.low = quality === 'low'; this.mid = quality === 'medium';
    this.p = { snow: new Program('pipework', VS, FS, { SHADOW_FAST: this.low }), shadow: new Program('pipework-shadow', SHADOW_VS, SHADOW_FS) };
    this.stats = { calls: 0, tris: 0 }; this.set = { uTrailTex: null, uFlood: 0, uLamps: new Float32Array(16) }; this.small = { uVP: null };
  }
  setWorld(world) {
    this.free();
    const pipe = this.pipe = world.plan.superpipe; if (!pipe) return;
    const { mesh, ranges } = build(pipe, world, this.low ? { along: 5, wall: 13, turn: 14 } : { along: this.mid ? 3 : 2.5, wall: this.mid ? 20 : 26, turn: 24 });
    this.mesh = mesh; this.list = ranges;
    const B = new Float32Array(8); B.fill(1); B[0] = B[4] = 1e6; pipe.bowls.slice(0, 2).forEach((b, i) => B.set([b.d, b.len, b.w, 0], i * 4));
    this.set.uPipe = [pipe.x0, pipe.d0, pipe.y0, pipe.fall]; this.set.uEnds = [pipe.flat, pipe.end, pipe.d1 + 2, WALL.high]; this.set.uBowls = B;
    this.lamps = (world.plan.lamps || []).map((l) => { const x = world.plan.at(world.plan.cx, l.d) + l.u; return [x, world.terrainAt(x, -l.d) + (l.h || 11), -l.d]; });
  }
  prepare(view) {
    this.view = view; this.stats.calls = this.stats.tris = 0; if (!this.mesh) return;
    const { uLamps: U } = this.set, c = view.cam.pos; this.set.uFlood = view.cond.night > 0.4 && this.lamps.length ? view.cond.night * 1.7 : 0; this.set.uTrailTex = view.tex.trail;
    if (!this.set.uFlood) return;
    // The four lamps nearest to the eye, for their glint on the ice. They fade out before their place is taken.
    const L = this.lamps, D = (l) => hypot(l[0] - c[0], l[2] + 18 - c[2]); L.sort((a, b) => D(a) - D(b)); const far = L[4] ? D(L[4]) : 1e9;
    for (let i = 0; i < 4; i++) { const l = L[i]; if (l) { U[i * 4] = l[0]; U[i * 4 + 1] = l[1]; U[i * 4 + 2] = l[2]; } U[i * 4 + 3] = l ? sat((far - D(l)) / 14) : 0; }
  }
  draw(pass) {
    if (!this.mesh) return;
    const main = pass === 'main', planes = main ? this.view.planes : pass.planes, { p, list, mesh, stats } = this; let ready = false, first = 0, count = 0;
    for (let k = 0; k <= list.length; k++) {
      const r = list[k], on = r && seen(planes, r);
      if (on && count) { count += r.count; continue; }
      if (count) {
        if (!ready) { ready = true; if (main) { gl.disable(gl.CULL_FACE); p.snow.use().set(shared()).set(this.set); } else { this.small.uVP = pass.viewProj; p.shadow.use().set(this.small); } }
        mesh.draw(0, count, first); stats.calls++; stats.tris += count / 3; count = 0;
      }
      if (on) { first = r.first; count = r.count; }
    }
  }
  free() { const m = this.mesh; if (m) { m.buffers.forEach((b) => gl.deleteBuffer(b)); gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); } this.mesh = null; }
}
const seen = (planes, b) => { for (let i = 0; i < 6; i++) { const q = planes[i]; if (q[0] * (q[0] > 0 ? b.hi[0] : b.lo[0]) + q[1] * (q[1] > 0 ? b.hi[1] : b.lo[1]) + q[2] * (q[2] > 0 ? b.hi[2] : b.lo[2]) + q[3] < 0) return false; } return true; };

// The sheet: rows across the pipe, first fanned out round its top end, then one after another down the hill.
function build(pipe, world, { along, wall, turn }) {
  const { d0, x0, d1, end, bowls } = pipe, rows = [];
  for (let i = 0; i < turn; i++) rows.push({ turn: (1 - i / turn) * PI / 2, d: d0 });
  const marks = [d0, ...bowls.flatMap((b) => [b.d, b.d + b.len]), end, d1].sort((a, b) => a - b);
  for (let i = 0; i + 1 < marks.length; i++) { const a = marks[i], b = marks[i + 1], curved = a >= end || bowls.some((q) => a >= q.d && a < q.d + q.len), n = Math.ceil((b - a) / (curved ? along : along * 2)); for (let k = 0; k < n; k++) rows.push({ turn: 0, d: lerp(a, b, k / n) }); }
  rows.push({ turn: 0, d: d1 - 0.01 }, { turn: 0, d: d1 + 1.5, under: 0.25 });
  // One half of a row, from the middle of the floor out to the back of the deck: [kind, how far]
  const half = [['floor', 0.02], ['floor', 0.5], ['wall', 0]]; for (let i = 1; i <= wall; i++) half.push(['wall', i / wall]); half.push(['lip', 0.5]); for (const o of [...DECK_AT].reverse()) half.push(['deck', o]);
  const m = half.length, nu = m * 2, nv = rows.length, F = new Float32Array(nu * nv * 7), S8 = new Int8Array(nu * nv * 4), o3 = [0, 0, 0], q = freshProbe();
  rows.forEach((row, j) => {
    const d = min(row.d, d1 - 0.02), hi = pipe.highAt(d), w = pipe.widthAt(d), wd = pipe.widens(d), lip = wallS(hi), arc = wallArc(hi), low = row.under || 0;
    const cw = 1 / hypot(1, wd);
    for (let i = 0; i < nu; i++) {
      const sg = i < m ? -1 : 1, [kind, t] = half[i < m ? m - 1 - i : i - m];
      // s: metres out from the edge of the flat, square to it; a: metres of snow; h: up.
      let s, a = 0, h = 0, back = 0, ang = 0;
      if (kind === 'floor') { s = -w * (1 - t) ; a = s; } else if (kind === 'wall') { a = arc * t; if (t === 1) a -= 0.03; alongWall(max(a, 0), o3); s = o3[0]; h = o3[1]; ang = o3[2]; }
      else if (kind === 'lip') { s = lip + 0.008; h = hi - 0.008; a = arc; ang = WALL.steep * 0.5; } else { back = t; s = lip + t; h = hi; a = arc + t; }
      // Out from the flat: round its top end, or straight across it, a touch turned where it widens.
      let x, dd, ox, od;
      if (row.turn) { ox = sg * cos(row.turn); od = -sin(row.turn); const r = pipe.flat + s; x = x0 + ox * r; dd = d0 + od * r; }
      else { ox = sg * cw; od = -wd * cw; x = x0 + sg * (w + (kind === 'floor' ? s : s / cw)); dd = row.d; }
      const y0 = pipe.floorAt(dd); let y = kind === 'deck' ? y0 + pipe.highAt(dd) : y0 + h, n = [0, 1, -pipe.fall];
      if (row.turn && kind !== 'deck') y = y0 + h * (kind === 'floor' ? 0 : pipe.highAt(dd) / max(hi, 1));
      y -= low;
      if (back) { const e = 1, s1 = (pipe.lipAt(dd + e) - pipe.lipAt(dd - e)) / (2 * e); n = [0, 1, s1]; y -= 0.28 * smooth(4, 6.2, back); }
      else if (s > 0) { const sn = sin(ang), cs = cos(ang); n = [-sn * ox, cs, sn * od - cs * pipe.fall]; }
      const l = 1 / hypot(...n), k = j * nu + i, f = k * 7;
      const sky = back ? 1 : skyAt(row.turn ? s + pipe.flat : w + s, h, -sin(ang), cos(ang), w + lip, w + lip, hi);
      F[f] = x; F[f + 1] = y; F[f + 2] = -dd; F[f + 3] = row.turn ? d0 - row.turn * (pipe.flat + lip * 0.7) : dd; F[f + 4] = a; F[f + 5] = back ? -back : kind === 'lip' ? 0 : arc - a; F[f + 6] = ang / WALL.steep;
      for (let c = 0; c < 3; c++) S8[k * 4 + c] = Math.round(n[c] * l * 127); S8[k * 4 + 3] = Math.round(sky * 127);
    }
  });
  const idx = [], ranges = [], step = Math.ceil(nv / 14);
  for (let j0 = 0; j0 < nv - 1; j0 += step) {
    const first = idx.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let j = j0; j < min(j0 + step, nv - 1); j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i, b = a + 1, c = a + nu, e = c + 1; if ((i < m) === ((j & 1) === 0)) idx.push(a, b, e, a, e, c); else idx.push(a, b, c, b, e, c); }
    for (let j = j0; j <= min(j0 + step, nv - 1); j++) for (let i = 0; i < nu; i++) for (let c = 0; c < 3; c++) { const v = F[(j * nu + i) * 7 + c]; lo[c] = min(lo[c], v); hi[c] = max(hi[c], v); }
    ranges.push({ first, count: idx.length - first, lo, hi });
  }
  const buffer = gl.createBuffer(), nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, F, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, S8, gl.STATIC_DRAW);
  const mesh = new Mesh({ attrs: [{ loc: 0, size: 3, buffer, stride: 28 }, { loc: 1, size: 4, type: gl.BYTE, norm: true, buffer: nb, stride: 4 }, { loc: 2, size: 4, buffer, stride: 28, offset: 12 }], index: new Uint32Array(idx) }); mesh.buffers.push(buffer, nb);
  return { mesh, ranges };
}
