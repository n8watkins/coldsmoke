// Lighting shared by every opaque surface. Include FRAME_GLSL + SHADE_GLSL in the fragment shader
// and bind the samplers with prog.set(shared()).
import { SKY_MAP_GLSL } from './atmosphere.js';

export const SHADE_GLSL = SKY_MAP_GLSL + `
uniform sampler2DArrayShadow uShadowTex;
uniform sampler2D uSkyTex, uSnowTex, uNoiseTex;

// 5x5 tent filter in nine bilinear taps (after Castano).
float pcf(vec3 p, float layer){
  float size = 1.0/uCascade.w; vec2 uv = p.xy*size, base = floor(uv+0.5); vec2 st = uv+0.5-base; base = (base-0.5)*uCascade.w;
#ifdef SHADOW_FAST
  vec2 o = vec2(uCascade.w*0.75);
  return 0.25*(texture(uShadowTex,vec4(p.xy+vec2(-o.x,-o.y),layer,p.z))+texture(uShadowTex,vec4(p.xy+vec2(o.x,-o.y),layer,p.z))
             +texture(uShadowTex,vec4(p.xy+vec2(-o.x,o.y),layer,p.z))+texture(uShadowTex,vec4(p.xy+o,layer,p.z)));
#else
  vec3 uw = vec3(4.0-3.0*st.x, 7.0, 1.0+3.0*st.x), vw = vec3(4.0-3.0*st.y, 7.0, 1.0+3.0*st.y);
  vec3 u = vec3((3.0-2.0*st.x)/uw.x-2.0, (3.0+st.x)/uw.y, st.x/uw.z+2.0)*uCascade.w;
  vec3 v = vec3((3.0-2.0*st.y)/vw.x-2.0, (3.0+st.y)/vw.y, st.y/vw.z+2.0)*uCascade.w;
  float s = 0.0;
  s += uw.x*vw.x*texture(uShadowTex,vec4(base+vec2(u.x,v.x),layer,p.z)); s += uw.y*vw.x*texture(uShadowTex,vec4(base+vec2(u.y,v.x),layer,p.z)); s += uw.z*vw.x*texture(uShadowTex,vec4(base+vec2(u.z,v.x),layer,p.z));
  s += uw.x*vw.y*texture(uShadowTex,vec4(base+vec2(u.x,v.y),layer,p.z)); s += uw.y*vw.y*texture(uShadowTex,vec4(base+vec2(u.y,v.y),layer,p.z)); s += uw.z*vw.y*texture(uShadowTex,vec4(base+vec2(u.z,v.y),layer,p.z));
  s += uw.x*vw.z*texture(uShadowTex,vec4(base+vec2(u.x,v.z),layer,p.z)); s += uw.y*vw.z*texture(uShadowTex,vec4(base+vec2(u.y,v.z),layer,p.z)); s += uw.z*vw.z*texture(uShadowTex,vec4(base+vec2(u.z,v.z),layer,p.z));
  return s/144.0;
#endif
}
bool inside(vec3 p){ vec3 a = abs(p-0.5); return max(a.x,max(a.y,a.z)) < 0.485; }
// Distance (0..1) past which the cascades end and callers should fall back to baked shadow.
float shadowFade(vec3 wp){ return smoothstep(0.82, 1.0, distance(wp, uCam.xyz)/uCascade.z); }
float sunShadow(vec3 wp, vec3 n){
  float ndl = clamp(dot(n,uSunDir.xyz),0.0,1.0); float k = 1.6-ndl;
  vec3 p = (uShadowMat[0]*vec4(wp+n*0.020*k,1.0)).xyz; float s;
  if (inside(p)) return pcf(p,0.0);
  p = (uShadowMat[1]*vec4(wp+n*0.055*k,1.0)).xyz;
  if (inside(p)) return pcf(p,1.0);
  p = (uShadowMat[2]*vec4(wp+n*0.22*k,1.0)).xyz;
  if (inside(p)) return mix(pcf(p,2.0),1.0,shadowFade(wp));
  return 1.0;
}
vec3 ambient(vec3 n){
  return max(vec3(0.0), uSH[0].rgb + uSH[1].rgb*n.y + uSH[2].rgb*n.z + uSH[3].rgb*n.x + uSH[4].rgb*n.x*n.y + uSH[5].rgb*n.y*n.z
    + uSH[6].rgb*(3.0*n.z*n.z-1.0) + uSH[7].rgb*n.x*n.z + uSH[8].rgb*(n.x*n.x-n.y*n.y));
}
vec3 skyReflect(vec3 r){
  vec3 up = textureLod(uSkyTex, skyUV(normalize(vec3(r.x, max(r.y,0.004), r.z))), 0.0).rgb;
  return mix(ambient(vec3(0.0,-1.0,0.0)), up, smoothstep(-0.12, 0.05, r.y));
}
vec3 lampLight(vec3 wp, vec3 n){
  if (uLamp.w <= 0.0) return vec3(0.0);
  vec3 l = uLamp.xyz-wp; float d2 = dot(l,l); l *= inversesqrt(d2);
  float c = dot(-l,uLampDir.xyz);
  float spot = smoothstep(uLampDir.w,1.0,c); spot = spot*spot*0.8+0.2*smoothstep(uLampDir.w-0.12,uLampDir.w+0.1,c);
  return vec3(1.0,0.93,0.80)*uLamp.w*spot*max(dot(n,l)*0.75+0.25,0.0)/(1.0+d2*0.011);
}
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }

// Individual crystals catching the light: one random facet per cell, cells kept near pixel size.
float glints(vec3 wp, vec3 n, vec3 v, vec3 l, float dist){
  float px = dist*0.0016; float lod = log2(max(px/0.006,1.0)), fl = floor(lod);
  float s = 0.0;
  for (int i=0;i<2;i++){
    float cell = 0.006*exp2(fl+float(i));
    vec2 q = mod(wp.xz,64.0)/cell, id = floor(q), f = fract(q)-0.5;
    float r1 = hash21(id+fl*7.0+float(i)*31.0), r2 = hash21(id.yx+19.7), r3 = hash21(id+61.3);
    vec3 m = normalize(n+(vec3(r1,r2,r3)-0.5)*1.25);
    float a = max(dot(m,normalize(l+v)),0.0);
    float w = i==0 ? 1.0-fract(lod) : fract(lod);
    s += w*smoothstep(0.9965,0.9998,a)*smoothstep(0.5,0.15,length(f-(vec2(r2,r3)-0.5)*0.5));
  }
  return s*exp(-dist*0.020);
}
// Snow: bright, slightly blue in its depths, forward-scattering against the light.
vec3 snowBase(vec3 n, vec3 v, float shadow, float ao, vec3 alb){
  vec3 l = uSunDir.xyz; float ndl = dot(n,l);
  float diff = clamp(ndl*0.88+0.12,0.0,1.0); diff *= diff*0.25+0.75;
  vec3 sun = uSunCol.rgb;
  // Light bleeding around the terminator picks up ice blue.
  float bleed = smoothstep(-0.28,0.12,ndl)*(1.0-smoothstep(0.10,0.45,ndl));
  vec3 c = alb*sun*(diff*shadow + bleed*vec3(0.020,0.034,0.052)*(0.35+0.65*shadow));
  c += alb*ambient(n)*mix(vec3(0.50,0.60,0.74),vec3(1.0),ao)*ao;
  // Broad forward lobe: snow glows when you look toward a low sun.
  vec3 h = normalize(l+v); float nh = max(dot(n,h),0.0), nv = max(dot(n,v),0.03);
  float fr = 0.04+0.96*pow(1.0-max(dot(h,v),0.0),5.0);
  float a2 = 0.13; float dn = nh*nh*(a2-1.0)+1.0; float D = a2/(3.14159*dn*dn);
  float vis = 0.25/max(mix(nv*max(ndl,0.0),1.0,0.22),0.05);
  c += sun*shadow*smoothstep(-0.05,0.15,ndl)*min(D*fr*vis,1.1)*0.85;
  return c;
}
vec3 snowShade(vec3 wp, vec3 n, vec3 v, float shadow, float ao){
  vec3 c = snowBase(n,v,shadow,ao,vec3(0.885,0.915,0.955));
  float far = distance(wp,uCam.xyz);
  if (shadow > 0.004 && far < 350.0) c += uSunCol.rgb*shadow*glints(wp,n,v,uSunDir.xyz,far)*3.2;
  c += vec3(0.90,0.94,0.97)*lampLight(wp,n);
  return c;
}
// Tone-weighted encoding so 4x MSAA resolves bright snow against dark trees without shimmer.
vec4 finish(vec3 c, float mask){ c = max(c,vec3(0.0))*uSunCol.w; return vec4(c/(1.0+max(c.r,max(c.g,c.b))), mask); }
`;

const S = {};
export const setShared = (o) => Object.assign(S, o);
export const shared = () => S; // { uShadowTex, uSkyTex, uSnowTex, uNoiseTex }

// Depth-only fragment stage for opaque casters.
export const SHADOW_FS = `void main(){}`;
