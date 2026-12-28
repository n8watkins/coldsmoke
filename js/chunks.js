// Snow that holds together: plates of wind slab that crack off and slide, lumps that roll down the hill, splinters of ice that skitter ahead. Solid things, drawn with the
// others and lit like the slope they came from. They only look at the ground: nobody can hit one.
import { gl, Program, Mesh, DynBuffer, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import { X0, D0, MAP_W, MAP_H } from './course.js';
import { smooth, TAU, rng } from './math.js';

const MOST = { high: 200, medium: 120, low: 56 }; // the oldest goes when there is no more room
const PLATE = 0, LUMP = 1, SHARD = 2, IN = 12;    // three shapes; numbers sent for each piece

// Snow with a colour in it, see `tint`: only what the player throws up. In w the strength, below zero for a rainbow laid along the hill.
export const TINT_GLSL = `uniform vec4 uTint;
vec3 tinted(vec3 p){ return uTint.w<0.0?0.42+0.98*pow(0.5+0.5*cos(6.2832*(p.z*0.055+p.x*0.02+vec3(0.0,0.33,0.67))),vec3(1.4)):mix(vec3(1.0),uTint.rgb,uTint.w); }
`;
const VS = FRAME_GLSL + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec4 iP; layout(location=3) in vec4 iQ; layout(location=4) in vec4 iS; // place, seed (in the air 1 more, a lump 2); turn; half sizes, wet (2: ice)
uniform mat4 uVP; uniform sampler2D uCourseM; out vec3 vP,vN,vO,vR; flat out vec3 vK; flat out float vHill, vDye; // vO: where on the piece; vR: the normal if it had no edges; vK: wet, seed, in the air
vec3 turn(vec4 q,vec3 v){ vec3 t=2.0*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
void main(){
  // No two alike: every corner is pushed in or out a little, by its own amount for each piece.
  float seed=fract(iP.w), h=fract(sin(dot(floor(aP*37.0+0.5),vec3(12.9,78.2,37.7))+seed*91.7)*43758.5); vec3 p=aP*(0.80+0.42*h)*iS.xyz;
  vP=iP.xyz+turn(iQ,p); vN=turn(iQ,normalize(aN/max(iS.xyz,vec3(1e-3)))); vDye=step(3.5,iS.w); vO=aP; vR=turn(iQ,normalize(aP)); vK=vec3(iS.w-4.0*vDye,seed,floor(iP.w));
#ifdef SHADOW
  gl_Position=uVP*vec4(vP,1.0);
#else
  gl_Position=uViewProj*vec4(vP,1.0); vHill=textureLod(uCourseM,vec2(iP.x-(${X0}.0)+0.5,-iP.z-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0),0.0).r; // the shadow of the mountain itself is baked, and not in the cascades
#endif
}`;
export const FS = FRAME_GLSL + SHADE_GLSL + TINT_GLSL + `
in vec3 vP,vN,vO,vR; flat in vec3 vK; flat in float vHill, vDye; out vec4 o;
void main(){
  vec3 n=normalize(vN), v=normalize(uCam.xyz-vP); vec2 at=vO.xz*0.2+vO.y*0.16+vK.y; float lies=1.0-min(vK.z,1.0), round=vK.x>1.5?0.0:1.0;
  // In the air it is seen against the sky, and there a lump must not have the outline of a nut, nor a plate that of a tile: they crumble from the rim.
  vec4 crumb=texture(uNoiseTex,at*1.7); if(vK.z>0.5&&round>0.5&&(vK.z>1.5?dot(n,v)<crumb.a:length(vO.xz)>0.42+0.55*crumb.r+0.45*crumb.a)) discard;
  n=normalize(mix(n,normalize(vR),0.6*round)); float face=dot(n,v); if(face<0.0) n=normalize(n-v*face*1.02); // broken snow has no sharp edges
  vec3 g=textureLod(uNoiseTex,at,1.0).rga-0.5; n=normalize(n+g*vec3(0.95,0.6,0.95)); // crumbly, not cut from soap
  float s=sunShadow(vP,n)*vHill;
  if(vK.x>1.5){ // ice: you look into it, and now and then a face is a mirror
    vec3 r=reflect(-v,n), sun=uSunCol.rgb*s; float f=0.04+0.96*pow(1.0-max(dot(n,v),0.0),5.0), thru=pow(max(dot(-v,uSunDir.xyz)*0.5+0.5,0.0),3.0);
    vec3 c=(ambient(n)*0.75+sun*(0.10+0.55*thru)+lampLight(vP,n)*0.5)*mix(vec3(0.34,0.62,0.76),vec3(0.70,0.90,0.96),smoothstep(-0.8,0.9,vO.y)*0.6+0.4*f);
    c=c*(0.72+0.56*texture(uNoiseTex,at*3.0).r)+(uSunCol.rgb*vHill*0.30+ambient(vec3(0.0,1.0,0.0))*0.35)*vec3(0.74,0.95,1.0)*(1.0-lies); // cracked inside, and in the air the bright snow behind shines through: without that it is a strip of plastic
    c+=ambient(r)*f*1.4+(sun*9.0+lampLight(vP,r)*2.0)*pow(max(dot(r,uSunDir.xyz),0.0),60.0); if(vDye>0.5) c*=tinted(vP); o=finish(c,0.0); return; }
  float side=1.0-smoothstep(0.3,0.8,abs(n.y)), ao=mix(0.72,1.0,smoothstep(-0.9,0.5,vO.y));
  vec3 c=snowShade(vP,n,v,s,ao);
  c*=1.0-side*0.16*smoothstep(0.42,0.60,textureLod(uNoiseTex,vec2(vK.y,vP.y*0.9),2.0).r);           // a broken edge shows the storms it was laid down in
  float thru=sunShadow(vP+uSunDir.xyz*0.5,uSunDir.xyz)*vHill; c+=uSunCol.rgb*vec3(0.95,0.98,1.0)*(0.20+0.12*pow(1.0-clamp(abs(face),0.0,1.0),1.5)+0.08*vK.x)*(1.0-s*max(dot(n,uSunDir.xyz),0.0))*thru; // small enough for the light to come through, a little more along the rim: without it they look like stones, with too much of it like bubbles
  c+=(ambient(vec3(0.0,1.0,0.0))*mix(1.1,0.35,lies)+uSunCol.rgb*vec3(0.94,1.0,1.1)*vHill*mix(0.5,0.1,lies))*mix(0.5-0.5*n.y,max(-n.y,0.0),lies); // the slope below throws light back up at it, and from all sides at what flies
  c*=mix(vec3(1.0),vec3(0.90,0.97,1.03),vK.x);                                                          // wet snow is grey glass, not chalk
  float up=max(dot(reflect(-v,n),uSunDir.xyz),0.0); c+=uSunCol.rgb*s*vK.x*pow(up,40.0)*0.35;
  if(vDye>0.5) c*=tinted(vP);
  o=finish(c,mix(0.45,1.0,lies)); // below a half: the shadow of the cloud lies on the ground, and put on a piece that flies in front of it, it makes a stone of it. It is still blurred by the speed, or it would hang there razor-sharp
}`;

// Corners of a plate: an uneven outline, a top that is smaller than the bottom. Of a lump: a ball with a few facets.
export function plate() {
  const n = 11, P = [], N = [], r = rng(5), ring = Array.from({ length: n }, (_, i) => { const a = ((i + 0.55 * (r() - 0.5)) / n) * TAU, k = 0.82 + 0.3 * r(); return [Math.cos(a) * k, Math.sin(a) * k]; });
  const tri = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x) || 1; for (const p of [a, b, c]) { P.push(...p); N.push(x[0] / l, x[1] / l, x[2] / l); } };
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], at = (p, y, k) => [p[0] * k, y, p[1] * k]; tri([0, 1.05, 0], at(b, 1, 0.9), at(a, 1, 0.9)); tri(at(a, 1, 0.9), at(b, 1, 0.9), at(b, -1, 1)); tri(at(a, 1, 0.9), at(b, -1, 1), at(a, -1, 1)); tri([0, -1, 0], at(a, -1, 1), at(b, -1, 1)); }
  return [P, N];
}
export function lump() {
  const P = [], N = [], v = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], mid = (a, b) => { const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]], l = Math.hypot(...m); return m.map((x) => x / l); };
  for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]].map((t) => t.map((i) => v[i]))) { const d = mid(a, b), e = mid(b, c), f = mid(c, a); for (const t of [[a, d, f], [d, b, e], [f, e, c], [d, e, f]]) for (const p of t) { P.push(...p); N.push(...p); } }
  return [P, N];
}

function shard() { // a crystal: a crooked prism, pointed at one end
  const P = [], N = [], a = [[-0.7, -0.35, -1], [0.75, -0.3, -0.85], [0.35, 0.8, -0.7], [-0.5, 0.55, -0.9]], b = [[-0.35, -0.2, 0.7], [0.4, -0.35, 1], [0.2, 0.45, 0.55], [-0.2, 0.3, 0.8]];
  for (const [p, q, r] of [[a[0], a[2], a[1]], [a[0], a[3], a[2]], [b[0], b[1], b[2]], [b[0], b[2], b[3]], ...[0, 1, 2, 3].flatMap((i) => { const j = (i + 1) % 4; return [[a[i], a[j], b[j]], [a[i], b[j], b[i]]]; })]) {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x); for (const c of [p, q, r]) { P.push(...c); N.push(x[0] / l, x[1] / l, x[2] / l); }
  }
  return [P, N];
}

export class Chunks {
  constructor(quality) {
    const n = (this.cap = MOST[quality] || MOST.high); this.low = quality === 'low'; this.big = this.low ? 1.45 : quality === 'medium' ? 1.15 : 1; this.n = 0; // fewer, and larger for it
    this.kind = new Uint8Array(n); for (const k of 'x y z vx vy vz nx ny nz w h l yaw spin tip roll age life wait seed wet dye up lies'.split(' ')) this[k] = new Float32Array(n);
    this.all = Object.values(this).filter((a) => ArrayBuffer.isView(a)); this.r = rng(3); this.nn = [0, 1, 0]; this.stats = { calls: 0, tris: 0 };
    this.mine = false; // what is added now takes the colour of the player's trail, see dye() in particles.js
    this.data = [0, 1, 2].map(() => new Float32Array(n * IN)); this.count = [0, 0, 0];
    this.p = { main: new Program('chunk', VS, FS), shadow: new Program('chunk-sh', VS, SHADOW_FS, { SHADOW: true }) }; this.u = { uVP: null }; this.hill = { uCourseM: null, uTint: [1, 1, 1, 0] };
    this.buf = [0, 1, 2].map(() => new DynBuffer(n * IN * 4));
    this.mesh = [plate(), lump(), shard()].map(([P, N], i) => new Mesh({ attrs: [{ loc: 0, size: 3, data: new Float32Array(P) }, { loc: 1, size: 3, data: new Float32Array(N) }, ...[2, 3, 4].map((loc, k) => ({ loc, size: 4, buffer: this.buf[i].b, stride: IN * 4, offset: k * 16, div: 1 }))], count: P.length / 3 }));
  }
  reset() { this.n = 0; }
  shift({ x, y, z }) { for (let i = 0; i < this.n; i++) { this.x[i] += x; this.y[i] += y; this.z[i] += z; } }
  kill(i) { const j = --this.n; if (i !== j) for (let k = 0; k < this.all.length; k++) this.all[k][i] = this.all[k][j]; }
  add(kind, x, y, z, vx, vy, vz, w, h, l, life, wait = 0, wet = 0) {
    let i = this.n; if (i < this.cap) this.n++; else { i = 0; for (let k = 1; k < this.cap; k++) if (this.age[k] / this.life[k] > this.age[i] / this.life[i]) i = k; }
    const { r } = this; this.kind[i] = kind; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.w[i] = w; this.h[i] = h; this.l[i] = l; this.nx[i] = 0; this.ny[i] = 1; this.nz[i] = 0;
    this.yaw[i] = r() * TAU; this.spin[i] = (r() - 0.5) * 3; this.tip[i] = 0; this.roll[i] = r() * TAU; this.age[i] = 0; this.life[i] = life; this.wait[i] = wait; this.seed[i] = r(); this.wet[i] = wet; this.dye[i] = this.mine ? 4 : 0; this.up[i] = 0; this.lies[i] = 0; return i;
  }
  // A plate as wide as w lifts at the edge and slides off; a lump of radius w bounces away.
  plate(x, y, z, vx, vy, vz, w, wait = 0) { const { r } = this, i = this.add(PLATE, x, y, z, vx, vy, vz, w * (0.7 + 0.5 * r()), 0.028 + 0.05 * w * (0.6 + 0.8 * r()), w * (0.55 + 0.45 * r()), 2.6 + 2.2 * r(), wait); this.tip[i] = 0.25 + 0.6 * r(); return i; }
  lump(x, y, z, vx, vy, vz, w, wet = 0) { const { r } = this; return this.add(LUMP, x, y, z, vx, vy, vz, w * (0.85 + 0.4 * r()), w * (0.7 + 0.3 * r()), w * (0.8 + 0.4 * r()), 2 + 2.2 * r(), 0, wet); }

  shard(x, y, z, vx, vy, vz, w) { const { r } = this, i = this.add(SHARD, x, y, z, vx, vy, vz, w * (0.5 + 0.4 * r()), w * (0.3 + 0.35 * r()), w * (0.9 + 0.6 * r()), 1.8 + 1.6 * r(), 0, 2); this.spin[i] = (r() - 0.5) * 26; return i; }

  // This one lies there, and stays: what has come to rest long ago. It has no age, so it neither fades in nor sinks away, until reset() or until there is no more room.
  lie(i, world, turn = 0) { const { nn } = this; world.normalAt(this.x[i], this.z[i], nn); this.nx[i] = nn[0]; this.ny[i] = nn[1]; this.nz[i] = nn[2]; this.lies[i] = 1; this.life[i] = 1; this.age[i] = 0.3; this.roll[i] = turn * TAU; this.tip[i] = (turn - 0.5) * 0.9; this.vx[i] = Math.cos(turn * 31); this.vz[i] = Math.sin(turn * 31); }

  // Slide, roll, slow down and settle. What has come to rest sinks in and is gone.
  step(dt, world) {
    const { x, y, z, vx, vy, vz, nx, ny, nz, w, h, l, yaw, spin, tip, roll, age, life, wait, kind, wet, up, nn, lies } = this;
    for (let i = 0; i < this.n; i++) {
      if (lies[i]) continue; if (wait[i] > 0) { wait[i] -= dt; continue; }
      if ((age[i] += dt) > life[i]) { this.kill(i--); continue; }
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; yaw[i] += spin[i] * dt;
      const gy = world.heightAt(x[i], z[i]), ball = kind[i] === LUMP, ice = kind[i] === SHARD, sit = ball ? h[i] * 0.55 : h[i] * 0.4; let on = y[i] <= gy + sit + 0.03, fall = 0;
      // How fast it would be going down if it kept to the slope: it bounces off that, not off the level, and what is thrown up faster is off the ground.
      if (on) { world.normalAt(x[i], z[i], nn); fall = -(vx[i] * nn[0] + vz[i] * nn[2]) / nn[1]; if (vy[i] > fall + 0.3) { on = false; if (y[i] < gy + sit) y[i] = gy + sit; } }
      if (on) {
        const e = 1 - Math.exp(-14 * dt); nx[i] += (nn[0] - nx[i]) * e; ny[i] += (nn[1] - ny[i]) * e; nz[i] += (nn[2] - nz[i]) * e;
        // Down the fall line, against a friction that grips more the longer it has been going.
        const sp = Math.sqrt(vx[i] * vx[i] + vz[i] * vz[i]), mu = (ice ? 0.06 : ball ? 0.16 + 0.5 * wet[i] : 0.24) + 0.32 * age[i] / life[i], g = 9.8 * nn[1], ax = g * nn[0], az = g * nn[2], f = Math.min(1, mu * g * dt / Math.max(sp, 1e-3));
        vx[i] += ax * dt - vx[i] * f; vz[i] += az * dt - vz[i] * f;
        const hit = vy[i] - fall; vy[i] = fall;
        if (ball && hit < -1.6) { vy[i] -= hit * 0.30 * (1 - 0.8 * wet[i]); vx[i] *= 0.86; vz[i] *= 0.86; } else if (ice && (hit < -0.7 || sp > 3 && this.r() < dt * 5)) { vy[i] += Math.max(-hit * 0.5, 0.6 + 2 * this.r()); tip[i] = this.r() * 2 - 1; } else up[i] = 0; // ice never lies quite still. And what only touches down to hop on is still in the air, or it would change its looks with every hop
        y[i] += (gy + sit - y[i]) * Math.min(1, dt * 22); if (y[i] < gy) y[i] = gy;
        tip[i] *= Math.exp(-4.5 * dt); spin[i] *= Math.exp((ice ? -0.5 : -1.6) * dt); roll[i] += sp / Math.max(w[i], 0.03) * dt * 0.8;
      } else { up[i] = ball ? 2 : 1; vy[i] -= 9.8 * dt; roll[i] += 5 * dt; if (kind[i] === PLATE) { const k = 1 - 0.7 * dt; w[i] *= k; l[i] *= k; tip[i] += spin[i] * dt; } } // it turns over as it flies, and goes to pieces
    }
  }
  prepare(view) {
    const { count, data, nx, nz, ny } = this, pl = view.planes, eye = view.cam.pos; count[0] = count[1] = count[2] = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.wait[i] > 0) continue;
      const X = this.x[i], Y = this.y[i], Z = this.z[i], r = this.w[i] * 1.4; let out = false; for (let k = 0; k < 4 && !out; k++) { const q = pl[k]; if (q[0] * X + q[1] * Y + q[2] * Z + q[3] < -r - 4) out = true; } if (out) continue; // 4 m more: its shadow may be in the picture
      const cx = X - eye[0], cy = Y - eye[1], cz = Z - eye[2], by = smooth(1.8, 4.6, Math.sqrt(cx * cx + cy * cy + cz * cz)); if (by <= 0) continue; // not in your face
      const kind = this.kind[i], o = count[kind]++ * IN, D = data[kind], u = this.age[i] / this.life[i], fade = by * smooth(0, 0.04, u) * (1 - 0.75 * smooth(0.72, 1, u)), sink = this.h[i] * 1.6 * smooth(0.72, 1, u);
      D[o] = X; D[o + 1] = Y - sink; D[o + 2] = Z; D[o + 3] = this.seed[i] + this.up[i];
      // Turn: stand up along the slope, face its own way, and then lean (a plate) or roll the way it goes (a lump).
      const nl = 1 / (Math.sqrt(nx[i] * nx[i] + ny[i] * ny[i] + nz[i] * nz[i]) || 1), ax = nz[i] * nl, az = -nx[i] * nl, aw = 1 + ny[i] * nl, al = 1 / Math.sqrt(ax * ax + az * az + aw * aw), a0 = ax * al, a2 = az * al, a3 = aw * al;
      const yw = kind === LUMP ? Math.atan2(this.vx[i], this.vz[i]) : this.yaw[i], ys = Math.sin(yw / 2), yc = Math.cos(yw / 2), t = (kind === LUMP ? this.roll[i] : this.tip[i]) / 2, ts = Math.sin(t), tc = Math.cos(t);
      const b0 = yc * ts, b1 = ys * tc, b2 = -ys * ts, b3 = yc * tc; // yaw, then pitch
      D[o + 4] = a3 * b0 + a0 * b3 - a2 * b1; D[o + 5] = a3 * b1 - a0 * b2 + a2 * b0; D[o + 6] = a3 * b2 + a2 * b3 + a0 * b1; D[o + 7] = a3 * b3 - a0 * b0 - a2 * b2;
      const big = kind === PLATE ? fade : fade * this.big; D[o + 8] = this.w[i] * big; D[o + 9] = this.h[i] * big; D[o + 10] = this.l[i] * big; D[o + 11] = this.wet[i] + this.dye[i];
    }
    for (let k = 0; k < 3; k++) if (count[k]) this.buf[k].upload(data[k], count[k] * IN);
  }
  draw(pass) {
    const main = pass === 'main', { count, mesh, p, u } = this; if (!(count[0] + count[1] + count[2] || this.trying) || (!main && pass.shadow > 0)) return; // too small for the wider cascades
    if (main) p.main.use().set(shared()).set(this.hill); else { u.uVP = pass.viewProj; p.shadow.use().set(u); }
    for (let k = 0; k < 3; k++) if (count[k] || this.trying) mesh[k].draw(count[k] || 1);
  }
}
