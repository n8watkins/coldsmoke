// The mountain. A quadtree of small grids morphs from half-metre snow at the board to 128 m
// cells at the far ranges, all displaced from two height textures: the 1 m run and the 16 km region.
import { gl, caps, Program, Tex, Mesh, DynBuffer, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, shared } from './shading.js';
import { MAP_W, MAP_H, X0, D0 } from './course.js';
import { REG_SPAN, REG_X0, REG_Z0 } from './region.js';
import { smooth, sat, clamp, lerp } from './math.js';
import { atOnce, twin, take } from './slices.js';

const N = 16, LEVELS = 9;

const HEIGHT_GLSL = `
uniform sampler2D uCourseH, uRegionH;
const vec2 CMAP = vec2(${MAP_W}.0, ${MAP_H}.0);
vec4 crw(float t){ float t2=t*t,t3=t2*t; return 0.5*vec4(-t+2.0*t2-t3, 2.0-5.0*t2+3.0*t3, t+4.0*t2-3.0*t3, -t2+t3); }
float cubic(sampler2D s, vec2 p, ivec2 lim){
  p = clamp(p, vec2(1.0), vec2(lim)-3.0); ivec2 i = ivec2(floor(p)); vec2 f = p-vec2(i); vec4 wx = crw(f.x), wy = crw(f.y);
  float r = 0.0;
  for (int j=0;j<4;j++){ ivec2 q = i+ivec2(-1,j-1);
    r += wy[j]*dot(wx, vec4(texelFetch(s,q,0).r, texelFetch(s,q+ivec2(1,0),0).r, texelFetch(s,q+ivec2(2,0),0).r, texelFetch(s,q+ivec2(3,0),0).r)); }
  return r;
}
float terrainY(vec2 xz){
  vec2 c = vec2(xz.x-(${X0}.0), -xz.y-(${D0}.0));
  if (c.x > 2.0 && c.x < CMAP.x-3.0 && c.y > 2.0 && c.y < CMAP.y-3.0) return cubic(uCourseH, c, ivec2(CMAP));
  ivec2 rs = textureSize(uRegionH,0);
  return cubic(uRegionH, vec2(xz.x-(${REG_X0}.0), ${REG_Z0}.0-xz.y)*float(rs.x)/${REG_SPAN}.0, rs);
}`;

const VS = FRAME_GLSL + HEIGHT_GLSL + `
layout(location=0) in vec2 aGrid;
layout(location=1) in vec4 aNode;   // x, z, spacing, range
out vec3 vWP;
void main(){
  vec2 xz = aNode.xy + aGrid*aNode.z;
  float k = clamp((distance(xz,uCam.xz)/aNode.w-0.76)/0.22, 0.0, 1.0);
  xz -= fract(aGrid*0.5)*2.0*aNode.z*k;
  vWP = vec3(xz.x, terrainY(xz), xz.y);
  gl_Position = uViewProj*vec4(vWP,1.0);
}`;

const FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vWP; out vec4 oC;
uniform sampler2D uCourseN, uCourseM, uRegionM, uRockTex, uTrailTex, uLineTex;
vec3 unpackN(vec2 e){ return vec3(e, sqrt(max(1.0-dot(e,e),0.0))); }
vec3 tilt(vec3 n, vec2 d){ return normalize(vec3(n.x+d.x, n.y, n.z+d.y)); }
float trailH(vec2 xz){ vec4 t = textureLod(uTrailTex, xz*uTrailWin.w, 0.0); return t.g*0.085-t.r*0.17; }

void main(){
  vec3 toCam = uCam.xyz-vWP; float dist = length(toCam); vec3 V = toCam/dist, L = uSunDir.xyz;
  // Ground drowned under an unbroken cloud sea will be painted over. Leave cloud colour, so ridge lines in front of it stay clean.
  if (uDeck.z > 0.9 && uCam.y > uDeck.x+190.0 && vWP.y < uDeck.x-90.0 && dist > 700.0) { oC = finish(uSH[0].rgb*0.7+uSunCol.rgb*0.12, 1.0); return; }
  float D = -vWP.z;
  vec2 cuv = vec2(vWP.x-(${X0}.0)+0.5, D-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0);
  vec2 ruv = vec2(vWP.x-(${REG_X0}.0), ${REG_Z0}.0-vWP.z)/${REG_SPAN}.0 + 0.5/vec2(textureSize(uRegionM,0));
  float w = (1.0-smoothstep(236.0,252.0,abs(vWP.x)))*smoothstep(${D0 + 2}.0,${D0 + 18}.0,D)*(1.0-smoothstep(${D0 + MAP_H - 24}.0,${D0 + MAP_H - 6}.0,D));
  vec4 rm = texture(uRegionM, ruv);
  vec2 cn = texture(uCourseN, cuv).xy; vec4 cm = texture(uCourseM, cuv);
  vec2 nxz = mix(rm.xy*2.0-1.0, cn, w);
  float vis = mix(rm.z, cm.x, w), ao = mix(rm.w, cm.y, w), mat = cm.z*w, treeSh = mix(1.0, cm.w, w);
  vec3 Nm = normalize(vec3(nxz.x, sqrt(max(1.0-dot(nxz,nxz),0.02)), nxz.y)), Nn = Nm;
  float groom = smoothstep(0.10,0.42,mat)*(1.0-smoothstep(0.55,0.8,mat)), ice = smoothstep(0.66,0.95,mat);

  vec4 huge = texture(uNoiseTex, vWP.xz/2300.0+0.17), big = texture(uNoiseTex, vWP.xz/211.0), mid = texture(uNoiseTex, vWP.zx/37.0+0.3);
  float powder = (1.0-groom)*(1.0-ice); vec2 fw = fwidth(vWP.xz);

  // --- snow relief, coarse to fine, all shaped by one wind ---
  const vec2 WD = vec2(0.857,0.515); vec2 wq = vec2(dot(vWP.xz,WD), dot(vWP.xz,vec2(-WD.y,WD.x)));
  // The broad swells are drawn out along the wind. Round ones lie on a slope like stains.
  vec2 s1 = (texture(uSnowTex, wq/vec2(96.0,34.0)).xy*2.0-1.0)*vec2(0.55,1.56), s2 = texture(uSnowTex, wq/11.3+0.4).xy*2.0-1.0, s3 = texture(uSnowTex, wq/2.3+0.7).xy*2.0-1.0;
  float f1 = exp(-dist/900.0), f2 = exp(-dist/190.0), f3 = exp(-dist/30.0);
  float worked = smoothstep(0.36,0.62,big.r);   // wind-worked here, untouched powder there
  vec2 det = s1*0.30*f1*(0.35+0.65*powder) + s2*0.27*f2*(0.12+0.88*powder)*(0.40+0.60*worked) + s3*0.13*f3*(0.5+0.5*worked);
  // Sastrugi: ridges the wind cuts across open alpine snow.
  float windy = smoothstep(980.0,1180.0,vWP.y)*smoothstep(0.42,0.66,big.r)*powder;
  if (windy > 0.01) det.x += (textureLod(uSnowTex, wq/vec2(4.3,15.0), max(log2(dist*0.05),0.0)).x*2.0-1.0)*0.55*windy*exp(-dist/150.0);
  det = det.x*WD+det.y*vec2(-WD.y,WD.x);

  // --- the run: groomer corduroy and other riders' old lines ---
  float lineAO = 1.0, passTone = 1.0;
  if (w > 0.5) {
    float li = clamp(D-(${D0}.0),0.0,${MAP_H - 2}.0); int i0 = int(li);
    vec4 ln = mix(texelFetch(uLineTex,ivec2(i0,0),0), texelFetch(uLineTex,ivec2(i0+1,0),0), li-float(i0)); // cx, three tracks
    float u = vWP.x-ln.x, px = fw.x+fw.y*abs(texelFetch(uLineTex,ivec2(i0+1,0),0).x-texelFetch(uLineTex,ivec2(i0,0),0).x);
    if (groom > 0.01) {
      // Corduroy, faded out before its ridges get near the size of a pixel and start to beat against the grid.
      float per = 0.13, fade = 1.0-smoothstep(0.16,0.42,px/per);
      det.x += cos(u*6.2831853/per)*0.42*groom*fade;
      // Neighbouring passes went up and down the hill, so they catch the light differently.
      float pass = sin(u/5.4*3.14159265)>0.0?1.0:-1.0, pw = smoothstep(0.0,0.05+px/5.4*2.0,abs(sin(u/5.4*3.14159265))); passTone = 1.0+0.035*pass*pw*groom;
      float seam = abs(fract(u/5.4)-0.5)*5.4; float sh = exp(-pow((2.7-seam)/0.16,2.0)); det.x += (fract(u/5.4)>0.5?-1.0:1.0)*sh*0.35*groom*exp(-dist/90.0);
      lineAO *= 1.0-0.10*sh*groom*exp(-dist/140.0);
    }
    vec3 dx = vWP.xxx-ln.yzw; vec3 a = abs(dx); vec3 near = exp(-a*a/0.020), rim = exp(-(a-0.25)*(a-0.25)/0.006);
    float keep = (1.0-0.8*groom)*exp(-dist/75.0)*smoothstep(0.32,0.5,mid.g)*smoothstep(12.0,60.0,D);
    vec3 g = near*dx*7.0 - rim*sign(dx)*(a-0.25)*9.0; det.x += dot(g,vec3(1.0))*keep;
    lineAO *= 1.0-0.28*dot(near,vec3(1.0))*keep;
  }

  // --- the rider's own trench ---
  float trailSh = 1.0, trailAO = 1.0;
  vec2 tw = abs(vWP.xz-uTrailWin.xy)/uTrailWin.z;
  float tin = 1.0-smoothstep(0.40,0.47,max(tw.x,tw.y));
  if (tin > 0.0) {
    float e = uTrailWin.z/1024.0;
    vec4 t0 = textureLod(uTrailTex, vWP.xz*uTrailWin.w, 0.0);
    if (t0.r+t0.g > 0.002) {
      float h0 = t0.g*0.085-t0.r*0.17;
      vec2 g = vec2(trailH(vWP.xz+vec2(e,0.0))-trailH(vWP.xz-vec2(e,0.0)), trailH(vWP.xz+vec2(0.0,e))-trailH(vWP.xz-vec2(0.0,e)))/(2.0*e);
      det -= g*0.95*tin; det += s3*0.35*t0.r*tin;
      trailAO = 1.0-0.42*smoothstep(0.0,0.9,t0.r)*tin;
      vec2 l2 = normalize(L.xz); float tanE = L.y/max(length(L.xz),0.05), occ = 0.0;
      for (int i=1;i<=5;i++){ float s = float(i)*0.085; occ = max(occ, trailH(vWP.xz+l2*s)-h0-s*tanE); }
      trailSh = 1.0-smoothstep(0.0,0.035,occ)*tin;
    }
  }

  // --- rock where it is too steep to hold snow ---
  float far = smoothstep(240.0,1500.0,dist)*(1.0-w*0.6);
  float edge = mix(0.60,0.735,far)+(big.b-0.5)*mix(0.16,0.09,far)+(mid.r-0.5)*mix(0.20,0.07,far)+(s2.x+s2.y)*0.05-(1.0-ao)*0.62*far;
  float rock = (1.0-smoothstep(edge-0.07,edge+0.035,Nm.y))*(1.0-ice);
  vec3 N = tilt(Nn, det*mix(1.0,0.5,far));
  // Fine erosion streaks on distant faces, below the resolution of the region map.
  if (far > 0.0) { vec2 q = vWP.xz/390.0; vec2 n1 = texture(uRockTex,q).xy*2.0-1.0, n2 = texture(uRockTex,q*3.7+0.3).xy*2.0-1.0; N = tilt(N,(n1*0.55+n2*0.40)*far*(0.25+0.75*smoothstep(0.92,0.70,Nm.y))); }

  float sh = vis*trailSh; float csm = sunShadow(vWP, Nn); float beyond = shadowFade(vWP);
  sh *= min(csm, mix(1.0,treeSh,beyond)); 
  float occl = ao*trailAO*lineAO*mix(1.0,0.72+0.28*treeSh,0.8);
  vec3 col = snowShade(vWP, N, V, sh, occl)*passTone;
  // Where the sun stands square on the snow, leaning a little this way or that hardly changes how much of it a drift gets, and a whole
  // wall of them would be a blank sheet. Real drifts are steeper than these and shade each other: so let them show by which way they
  // lean. What shade there is on snow in the sun is lit by the sky, so it takes away more red than blue.
  float lean = dot(det,normalize(L.xz))*2.4*smoothstep(0.25,0.85,dot(Nn,L))*sh*(1.0-far);
  col *= 1.0+lean/(1.0+2.5*abs(lean))*vec3(1.25,1.0,0.72);

  if (ice > 0.0) {
    vec3 ni = tilt(Nm, (texture(uRockTex, vec2(vWP.x*0.7+vWP.z*0.4, vWP.y)/5.0).xy*2.0-1.0)*0.55);
    float th = 0.55+0.45*texture(uNoiseTex, vec2(vWP.x+vWP.z,vWP.y*2.3)/19.0).b;
    vec3 c = vec3(0.16,0.46,0.66)*th*(ambient(ni)*1.15*ao+uSunCol.rgb*(0.10+0.55*max(dot(ni,L),0.0)*sh));
    vec3 r = reflect(-V,ni); c += skyReflect(r)*(0.04+0.7*pow(1.0-max(dot(ni,V),0.0),5.0))+vec3(0.1,0.3,0.4)*lampLight(vWP,ni);
    col = mix(col,c,ice);
  }
  if (rock > 0.001) {
    float lod0 = log2(max(dist*0.0011*float(textureSize(uRockTex,0).x)/9.0,1.0)), lod1 = max(lod0-3.6,0.0), fine = 1.0-smoothstep(90.0,420.0,dist);
    vec3 bw = pow(abs(Nm),vec3(4.0)); bw /= bw.x+bw.y+bw.z; vec2 bs = bw.xz/max(bw.x+bw.z,1e-3);
    // Whole faces first, then the cracks you see from the board. Far walls wear a much larger tile, or it shows as weave.
    float wide = smoothstep(420.0,1300.0,dist); vec4 r = vec4(0.0); vec3 rt = vec3(0.0);
    for (int i=0;i<2;i++) {
      float k = i==0 ? 1.0-wide : wide, tile = i==0 ? 110.0 : 790.0, lod = i==0 ? lod1 : max(lod1-2.8,0.0); if (k < 0.004) continue;
      vec4 fx = textureLod(uRockTex, vWP.zy/tile, lod), fz = textureLod(uRockTex, vWP.xy/tile+0.37, lod);
      r += (fx*bs.x+fz*bs.y)*k; rt += (vec3(0.0,fx.y*2.0-1.0,fx.x*2.0-1.0)*bs.x+vec3(fz.x*2.0-1.0,fz.y*2.0-1.0,0.0)*bs.y)*k*(i==0?0.75:1.0);
    }
    vec3 rn = Nm+rt;
    float crack = 1.0;
    if (fine > 0.0) {
      vec4 rx = textureLod(uRockTex, vWP.zy/9.0, lod0), ry = textureLod(uRockTex, vWP.xz/9.0, lod0), rz = textureLod(uRockTex, vWP.xy/9.0+0.21, lod0), q = rx*bw.x+ry*bw.y+rz*bw.z;
      rn += (vec3(0.0,rx.y*2.0-1.0,rx.x*2.0-1.0)*bw.x+vec3(ry.x*2.0-1.0,0.0,ry.y*2.0-1.0)*bw.y+vec3(rz.x*2.0-1.0,rz.y*2.0-1.0,0.0)*bw.z)*fine;
      r = mix(r, vec4(q.xy, q.z*0.75+r.z*0.25, q.a*0.55+r.a*0.45), fine); crack = mix(1.0, smoothstep(0.02,0.45,q.z), fine*0.75);
    }
    rn = normalize(rn);
    float bed = vWP.y+vWP.x*0.22+vWP.z*0.10, strata = mix(0.5+0.5*sin((bed+big.r*18.0)*0.55+mid.g*3.0), 0.5+0.5*sin((bed+huge.g*260.0)*0.043), smoothstep(160.0,700.0,dist));
    vec3 alb = mix(vec3(0.050,0.054,0.064),vec3(0.225,0.222,0.222),clamp(r.a*0.80+strata*0.22-0.02,0.0,1.0));
    alb = mix(alb, alb*vec3(1.22,0.98,0.76), smoothstep(0.50,0.72,big.g)*0.7);   // iron stain
    alb *= (0.45+0.75*r.b)*crack;
    // Snow caught on ledges and in cracks keeps the rock from reading as a flat decal.
    float ledge = smoothstep(0.46,0.66,rn.y+(r.b-0.5)*0.25+(0.8-ao)*0.35);
    float ndl = max(dot(rn,L),0.0);
    vec3 c = alb*(uSunCol.rgb*ndl*sh+ambient(rn)*occl*crack)+alb*lampLight(vWP,rn);
    c += uSunCol.rgb*sh*pow(max(dot(rn,normalize(L+V)),0.0),20.0)*0.06*ndl*r.b;
    col = mix(col, mix(c,col,ledge), rock);
  }
  // --- forest on slopes too far away for real trees: dark, broken by clearings and avalanche paths ---
  float line = 1.0-smoothstep(860.0,1010.0,vWP.y+(big.r-0.5)*240.0+(mid.b-0.5)*60.0);
  float open = max(smoothstep(0.54,0.63,huge.r+(big.g-0.5)*0.30), 1.0-smoothstep(94.0,150.0,vWP.y+(big.g-0.5)*70.0));
  float cover = line*(1.0-open)*smoothstep(0.55,0.70,Nm.y)*smoothstep(0.20,0.42,mid.g+(ao-0.75)*0.5)*mix(smoothstep(900.0,1500.0,dist),smoothstep(1500.0,2200.0,dist),w);
  if (cover > 0.01) {
    float t = texture(uSnowTex, vWP.xz/71.0).z, t2 = texture(uNoiseTex, vWP.zx/97.0).b;
    vec3 tn = normalize(Nm+vec3(s1.x,0.0,s1.y)*0.9+vec3(L.x,0.0,L.z)*0.25);
    vec3 alb = mix(vec3(0.016,0.027,0.026),vec3(0.115,0.140,0.155),smoothstep(0.50,0.80,t*0.6+t2*0.4));
    vec3 c = alb*(uSunCol.rgb*max(dot(tn,L)*0.7+0.08,0.0)*vis+ambient(tn)*0.70);
    col = mix(col,c,cover*0.92);
  }
  oC = finish(col, 1.0);
}`;

export class Terrain {
  constructor({ quality }) {
    this.q = quality;
    this.base = quality === 'low' ? 1 : 0.5;
    this.r0 = quality === 'low' ? 78 : 80;
    this.prog = new Program('terrain', VS, FS, { SHADOW_FAST: quality === 'low' });
    const g = [], idx = [];
    for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) g.push(x, z);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const a = z * (N + 1) + x, b = a + 1, c = a + N + 1, d = c + 1;
      if ((x + z) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    this.max = 2200;
    this.nodes = new Float32Array(this.max * 4);
    this.buf = new DynBuffer(this.nodes.byteLength);
    this.mesh = new Mesh({
      attrs: [
        { loc: 0, size: 2, data: new Float32Array(g) },
        { loc: 1, size: 4, buffer: this.buf.b, div: 1 },
      ],
      index: new Uint16Array(idx),
    });
  }

  setWorld(plan, field, region) { atOnce(this.raising(plan, field, region)); }
  *raising(plan, field, region) { // in slices: see slices.js
    this.plan = plan; this.field = field; this.region = region;
    const near = { filter: gl.NEAREST };
    this.free();
    this.courseH = yield* Tex.slowly({ w: MAP_W, h: MAP_H, ifmt: gl.R32F, fmt: gl.RED, type: gl.FLOAT, data: field.H, ...near });
    this.regionH = yield* Tex.slowly({ w: region.w, h: region.h, ifmt: gl.R32F, fmt: gl.RED, type: gl.FLOAT, data: region.H, ...near });
    // Smaller copies of it can only be made where the graphics can draw into numbers like these. Elsewhere it is read as it is.
    this.courseN = yield* Tex.slowly({ w: MAP_W, h: MAP_H, ifmt: gl.RG16F, fmt: gl.RG, type: gl.FLOAT, data: yield* courseNormals(field), mips: caps.hdr, aniso: caps.hdr });
    // cx plus three tracks left by earlier riders, as x positions per metre of descent
    const ln = new Float32Array(MAP_H * 4), s = plan.seed * 1.7;
    for (let i = 0; i < MAP_H; i++) {
      const d = i + D0, c = plan.cx[i], f = plan.flow[i], open = smooth(20, 160, d), wd = plan.W[i];
      ln[i * 4] = c;
      ln[i * 4 + 1] = c + f + open * (Math.sin(d / 17 + s) * Math.min(6, wd * 0.11) + 1.5);
      ln[i * 4 + 2] = c + f * 0.9 + open * (Math.sin(d / 17 + s + 2.9) * Math.min(6, wd * 0.11) + 2.5);
      ln[i * 4 + 3] = c + f + open * (Math.sin(d / 31 + s * 2.1) * wd * 0.24 - wd * 0.12);
    }
    this.line = new Tex({ w: MAP_H, h: 1, ifmt: gl.RGBA32F, fmt: gl.RGBA, type: gl.FLOAT, data: ln, ...near });
    yield* this.bounds();
  }

  // Sun-dependent maps: terrain shadow by a single sweep toward the light, and ambient occlusion.
  setSun(sun, trees = null) { atOnce(this.lighting(sun, trees)); }
  *lighting(sun, trees = null) {
    const { field, region, plan } = this;
    const rv = yield* sweep(region.H, region.w, region.h, region.cell, sun, 9);
    const rao = yield* occlusion(region.H, region.w, region.h, 4, 0.010);
    const n = region.w * region.h, px = new Uint8Array(n * 4), H = region.H, W = region.w, c2 = 2 * region.cell;
    const far = (j) => { for (let i = 0; i < W; i++) {
      const o = j * W + i;
      const gx = (H[j * W + Math.min(W - 1, i + 1)] - H[j * W + Math.max(0, i - 1)]) / c2;
      const gz = (H[Math.max(0, j - 1) * W + i] - H[Math.min(region.h - 1, j + 1) * W + i]) / c2; // rows run toward -z
      const l = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      px[o * 4] = (-gx * l * 0.5 + 0.5) * 255 + 0.5; px[o * 4 + 1] = (-gz * l * 0.5 + 0.5) * 255 + 0.5;
      px[o * 4 + 2] = rv[o] * 255; px[o * 4 + 3] = rao[o] * 255;
    } };
    for (let j = 0; j < region.h; j++) { far(j); if ((j & 31) === 31) yield; }
    if (this.regionM) this.regionM.free();
    this.regionM = null; this.regionM = yield* Tex.slowly({ w: W, h: region.h, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: px, mips: true, aniso: true });

    const cv = yield* sweep(field.H, MAP_W, MAP_H, 1, sun, 0.8);
    const cao = yield* occlusion(field.H, MAP_W, MAP_H, 5, 0.10);
    const cp = new Uint8Array(MAP_W * MAP_H * 4);
    const shade = trees ? yield* treeShade(trees, field, sun) : null;
    const gap = plan.gap, near = (j) => {
      const d = j + D0, g = plan.groom[j], hw = plan.W[j], cx = plan.cx[j];
      const rj = clamp((REG_Z0 + d) / region.cell, 0, region.h - 2), rj0 = rj | 0, fj = rj - rj0;
      for (let i = 0; i < MAP_W; i++) {
        const o = j * MAP_W + i, x = i + X0;
        const ri = (x - REG_X0) / region.cell, ri0 = ri | 0, fi = ri - ri0, q = rj0 * W + ri0;
        const big = lerp(lerp(rv[q], rv[q + 1], fi), lerp(rv[q + W], rv[q + W + 1], fi), fj);
        const u = x - cx;
        let m = g * 0.5 * (1 - smooth(hw - 5, hw + 1, Math.abs(u)));
        if (gap && d > gap.d0 - 6 && d < gap.d1 + 6 && Math.abs(u) < gap.u1 + 8) {
          const drop = plan.P[j] - field.H[o]; m = Math.max(m * (1 - smooth(0.3, 1.5, drop)), smooth(1.2, 4.5, drop));
        }
        cp[o * 4] = Math.min(cv[o], big + 0.0) * 255; cp[o * 4 + 1] = cao[o] * 255; cp[o * 4 + 2] = m * 255; cp[o * 4 + 3] = shade ? shade[o] : 255;
      }
    };
    for (let j = 0; j < MAP_H; j++) { near(j); if ((j & 15) === 15) yield; }
    this.lit = cp;
    if (this.courseM) this.courseM.free();
    this.courseM = null; this.courseM = yield* Tex.slowly({ w: MAP_W, h: MAP_H, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: cp, mips: true, aniso: true });
  }

  // How much of the sun reaches the snow here, 0..1.
  sunAt(x, z) {
    const i = clamp(Math.round(x - X0), 0, MAP_W - 1), j = clamp(Math.round(-z - D0), 0, MAP_H - 1), o = (j * MAP_W + i) * 4;
    return (this.lit[o] * this.lit[o + 3]) / 65025;
  }

  // The same for the mountain alone, without the trees, and without a step from one metre to the next: for those who move about on it.
  hillAt(x, z) {
    const { lit } = this; if (!lit) return 1;
    const u = clamp(x - X0, 0, MAP_W - 1.001), v = clamp(-z - D0, 0, MAP_H - 1.001), i = u | 0, j = v | 0, o = (j * MAP_W + i) * 4, a = u - i, w = MAP_W * 4;
    return lerp(lerp(lit[o], lit[o + 4], a), lerp(lit[o + w], lit[o + w + 4], a), v - j) / 255;
  }

  *bounds() {
    // Min/max height per 64 m cell, then a pyramid for culling larger nodes.
    const r = this.region, cells = REG_SPAN / 64, k = 64 / r.cell;
    let lo = new Float32Array(cells * cells).fill(1e9), hi = new Float32Array(cells * cells).fill(-1e9);
    const coarse = (j) => { for (let i = 0; i < r.w; i++) {
      const o = Math.min(cells - 1, (j / k) | 0) * cells + Math.min(cells - 1, (i / k) | 0), h = r.H[j * r.w + i];
      if (h < lo[o]) lo[o] = h; if (h > hi[o]) hi[o] = h;
    } };
    for (let j = 0; j < r.h; j++) { coarse(j); if ((j & 63) === 63) yield; }
    // The course is finer than the region. Where it is steep, a cell reaches well past the few heights the coarse map has of it.
    const { H } = this.field, fine = (j) => {
      const row = Math.floor((REG_Z0 + D0 + j) / 64) * cells;
      for (let i = 0; i < MAP_W; i++) {
        const o = row + Math.floor((X0 + i - REG_X0) / 64), h = H[j * MAP_W + i];
        if (h < lo[o]) lo[o] = h; if (h > hi[o]) hi[o] = h;
      }
    };
    for (let j = 0; j < MAP_H; j++) { fine(j); if ((j & 63) === 63) yield; }
    const mm = [{ n: cells, lo, hi }];
    while (mm[mm.length - 1].n > 8) {
      const p = mm[mm.length - 1], m = p.n / 2;
      lo = new Float32Array(m * m).fill(1e9); hi = new Float32Array(m * m).fill(-1e9);
      for (let j = 0; j < p.n; j++) for (let i = 0; i < p.n; i++) { const a = (j >> 1) * m + (i >> 1), b = j * p.n + i; lo[a] = Math.min(lo[a], p.lo[b]); hi[a] = Math.max(hi[a], p.hi[b]); }
      mm.push({ n: m, lo, hi });
    }
    this.mm = mm;
  }

  // Pick nodes: split while closer than the next finer level's range, drop what the camera cannot see.
  select(cam, planes) {
    let n = 0;
    const out = this.nodes, s0 = this.base, r0 = this.r0 * (this.base === 1 ? 1.15 : 1);
    const zMin = REG_Z0 - REG_SPAN;
    const top = LEVELS - 1 - (this.base === 1 ? 1 : 0);
    const visit = (lv, x, z) => {
      const size = N * s0 * (1 << lv);
      const dx = Math.max(x - cam[0], 0, cam[0] - x - size), dz = Math.max(z - cam[2], 0, cam[2] - z - size);
      const dist = Math.hypot(dx, dz);
      const li = Math.max(0, Math.round(Math.log2(size / 64))), m = this.mm[Math.min(li, this.mm.length - 1)], cell = REG_SPAN / m.n;
      const ci = clamp(((x - REG_X0) / cell) | 0, 0, m.n - 1), cj = clamp(((REG_Z0 - z - size * 0.5) / cell) | 0, 0, m.n - 1);
      const o = cj * m.n + ci, pad = size < 65 ? 34 : 30, y0 = m.lo[o] - pad, y1 = m.hi[o] + pad;
      for (let i = 0; i < 6; i++) {
        const p = planes[i];
        if (p[0] * (p[0] > 0 ? x + size : x) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z + size : z) + p[3] < 0) return;
      }
      if (lv > 0 && dist < r0 * (1 << (lv - 1))) {
        // Nearest quarter first: what it hides then costs next to nothing.
        const h = size / 2, nx = cam[0] > x + h ? h : 0, nz = cam[2] > z + h ? h : 0;
        visit(lv - 1, x + nx, z + nz); visit(lv - 1, x + h - nx, z + nz); visit(lv - 1, x + nx, z + h - nz); visit(lv - 1, x + h - nx, z + h - nz);
        return;
      }
      if (n >= this.max) return;
      out[n * 4] = x; out[n * 4 + 1] = z; out[n * 4 + 2] = s0 * (1 << lv); out[n * 4 + 3] = r0 * (1 << lv); n++;
    };
    const root = N * s0 * (1 << top);
    // From the camera outwards, first one way and then the other.
    const R = REG_SPAN / root, ci = clamp(Math.floor((cam[0] - REG_X0) / root), 0, R - 1), cj = clamp(Math.floor((cam[2] - zMin) / root), 0, R - 1);
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) visit(top, REG_X0 + (i > ci ? i : ci - i) * root, zMin + (j > cj ? j : cj - j) * root);
    this.count = n;
    this.buf.upload(out, n * 4);
    return n;
  }

  draw(tex) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this.prog.use().set(shared()).set({
      uCourseH: this.courseH, uRegionH: this.regionH, uCourseN: this.courseN, uCourseM: this.courseM, uRegionM: this.regionM,
      uRockTex: tex.rock, uTrailTex: tex.trail, uLineTex: this.line,
    });
    this.mesh.draw(this.count);
  }
  free() { for (const k of ['courseH', 'regionH', 'courseN', 'courseM', 'regionM', 'line']) if (this[k]) { this[k].free(); this[k] = null; } }
  twin() { return twin(this, { courseH: null, regionH: null, courseN: null, courseM: null, regionM: null, line: null }); }
  take(second) { take(this, second); }
}

function* courseNormals(f) {
  const { H, w, h } = f, o = new Float32Array(w * h * 2), row = (j) => {
    const a = Math.max(0, j - 1) * w, b = Math.min(h - 1, j + 1) * w, r = j * w;
    for (let i = 0; i < w; i++) {
      const gx = (H[r + Math.min(w - 1, i + 1)] - H[r + Math.max(0, i - 1)]) * 0.5, gz = (H[a + i] - H[b + i]) * 0.5;
      const l = 1 / Math.sqrt(1 + gx * gx + gz * gz), k = (r + i) * 2;
      o[k] = -gx * l; o[k + 1] = -gz * l;
    }
  };
  for (let j = 0; j < h; j++) { row(j); if ((j & 31) === 31) yield; }
  return o;
}

// One pass from the sun side: carry the height of the shadow edge across the map, row by row.
function* sweep(H, w, h, cell, sun, soft) {
  const vis = new Float32Array(w * h), hz = Math.max(-sun[2], 0.05), dx = sun[0] / hz;
  const rise = (sun[1] / hz) * cell; // height gained per row toward the sun
  let prev = new Float32Array(w).fill(-1e9), cur = new Float32Array(w);
  vis.fill(1);
  const row = (j) => {
    const r = j * w, q = (j + 1) * w;
    for (let i = 0; i < w; i++) {
      const x = clamp(i + dx, 0, w - 1.001), a = x | 0, f = x - a;
      const hh = H[q + a] + (H[q + a + 1] - H[q + a]) * f, ss = prev[a] + (prev[a + 1] - prev[a]) * f;
      const s = (hh > ss ? hh : ss) - rise; cur[i] = s;
      vis[r + i] = sat((H[r + i] - s) / soft + 0.5);
    }
    const t = prev; prev = cur; cur = t;
  };
  for (let j = h - 2; j >= 0; j--) { row(j); if (!(j & 31)) yield; }
  return vis;
}

function* blur(src, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), k = 1 / (2 * r + 1);
  const across = (j) => {
    let s = 0; const q = j * w;
    for (let i = -r; i <= r; i++) s += src[q + clamp(i, 0, w - 1)];
    for (let i = 0; i < w; i++) { t[q + i] = s * k; s += src[q + Math.min(w - 1, i + r + 1)] - src[q + Math.max(0, i - r)]; }
  };
  for (let j = 0; j < h; j++) { across(j); if ((j & 31) === 31) yield; }
  const s = new Float32Array(w);
  for (let i = 0; i < w; i++) { let a = 0; for (let j = -r; j <= r; j++) a += t[clamp(j, 0, h - 1) * w + i]; s[i] = a; }
  const down = (j) => {
    const q = j * w, a = Math.min(h - 1, j + r + 1) * w, b = Math.max(0, j - r) * w;
    for (let i = 0; i < w; i++) { o[q + i] = s[i] * k; s[i] += t[a + i] - t[b + i]; }
  };
  for (let j = 0; j < h; j++) { down(j); if ((j & 31) === 31) yield; }
  return o;
}
function* occlusion(H, w, h, r, k) {
  const a = yield* blur(H, w, h, r), b = yield* blur(H, w, h, r * 4), o = new Float32Array(w * h);
  const row = (j) => { for (let i = j * w; i < (j + 1) * w; i++) o[i] = clamp(1 - Math.max(0, a[i] - H[i]) * k * 1.6 - Math.max(0, b[i] - H[i]) * k * 0.55, 0.22, 1); };
  for (let j = 0; j < h; j++) { row(j); if ((j & 31) === 31) yield; }
  return o;
}

// Shadows of trees painted into the 1 m map, for snow beyond the last cascade.
function* treeShade(trees, f, sun) {
  const o = new Uint8Array(MAP_W * MAP_H).fill(255), h = Math.hypot(sun[0], sun[2]), tanE = sun[1] / h, sx = sun[0] / h, sz = sun[2] / h;
  const { n, data } = trees, paint = (t) => {
    const x = data[t * 8], z = data[t * 8 + 2], y = data[t * 8 + 1], th = data[t * 8 + 3], v = data[t * 8 + 5];
    const col = x - X0, row = -z - D0;
    if (col < 4 || col > MAP_W - 5 || row < 4 || row > MAP_H - 5) return;
    const spread = (v === 4 ? 0.04 : v === 3 ? 0.24 : 0.17) * th;
    for (let s = 0; s < 90; s += 0.8) {
      const px = col - sx * s, pr = row + sz * s; // away from the sun; rows grow toward -z
      if (px < 2 || px > MAP_W - 3 || pr < 2 || pr > MAP_H - 3) break;
      const hit = f.H[(pr | 0) * MAP_W + (px | 0)] + s * tanE - y; // height on the tree that shades this spot
      if (hit > th) break;
      if (hit < 0) continue;
      const rad = spread * (1 - hit / th) + 0.25, soft = 0.5 + s * 0.012;
      for (let q = -Math.ceil(rad + soft); q <= Math.ceil(rad + soft); q++) {
        // step across the shadow direction
        const a = Math.round(px - sz * q), b = Math.round(pr - sx * q);
        if (a < 0 || a >= MAP_W || b < 0 || b >= MAP_H) continue;
        const k = 1 - smooth(rad - soft, rad + soft, Math.abs(q)), i = b * MAP_W + a, val = 255 * (1 - 0.88 * k);
        if (val < o[i]) o[i] = val;
      }
    }
  };
  for (let t = 0; t < n; t++) { paint(t); if ((t & 63) === 63) yield; }
  return o;
}
