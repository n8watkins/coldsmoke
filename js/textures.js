// Tileable detail textures, painted once on the GPU at load.
import { gl, Program, Target, FS_VS, fullscreen, fmtLDR } from './gl.js';

const NOISE = `
uint hsh(ivec2 p, int per, int seed){ p = ivec2((p.x%per+per)%per,(p.y%per+per)%per); uint n = uint(p.x)*1597334677u ^ uint(p.y)*3812015801u ^ uint(seed)*2654435761u; n = (n^(n>>16u))*2246822519u; n ^= n>>13u; n *= 3266489917u; return n^(n>>16u); }
float r1(ivec2 p,int per,int s){ return float(hsh(p,per,s)>>8u)/16777215.0; }
vec2 g2(ivec2 p,int per,int s){ float a = r1(p,per,s)*6.2831853; return vec2(cos(a),sin(a)); }
float pn(vec2 x,int per,int s){ ivec2 i=ivec2(floor(x)); vec2 f=fract(x), u=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(dot(g2(i,per,s),f),dot(g2(i+ivec2(1,0),per,s),f-vec2(1,0)),u.x),mix(dot(g2(i+ivec2(0,1),per,s),f-vec2(0,1)),dot(g2(i+ivec2(1,1),per,s),f-vec2(1,1)),u.x),u.y)*1.42; }
float fbm(vec2 uv,int per,int oct,int s){ float a=0.5,t=0.0,w=0.0; for(int i=0;i<oct;i++){ t+=a*pn(uv*float(per),per,s+i); w+=a; a*=0.5; per*=2; } return t/w; }
float ridge(vec2 uv,int per,int oct,int s){ float a=0.5,t=0.0,w=0.0,k=1.0; for(int i=0;i<oct;i++){ float n=1.0-abs(pn(uv*float(per),per,s+i)); n*=n; t+=a*n*k; k=n; w+=a; a*=0.5; per*=2; } return t/w; }
vec3 worley(vec2 uv,int per,int s){ vec2 x=uv*float(per); ivec2 i=ivec2(floor(x)); vec2 f=fract(x); float d1=9.0,d2=9.0,id=0.0;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){ ivec2 c=ivec2(a,b); vec2 o=vec2(r1(i+c,per,s),r1(i+c,per,s+1)); vec2 d=vec2(c)+o-f; float q=dot(d,d); if(q<d1){d2=d1;d1=q;id=r1(i+c,per,s+2);}else if(q<d2)d2=q; }
  return vec3(sqrt(d1),sqrt(d2),id); }
`;

// r, g: two soft fbms; b: ridged; a: fine grain
const NOISE_FS = NOISE + `in vec2 vUV; out vec4 o; void main(){
  o = vec4(clamp(fbm(vUV,6,6,3)*0.62+0.5,0.0,1.0), clamp(fbm(vUV,5,6,40)*0.62+0.5,0.0,1.0), ridge(vUV,7,5,80), r1(ivec2(gl_FragCoord.xy),4096,9)); }`;

// Wind-worked snow: soft dunes, ripples with a long windward side and a short lee, a little grain.
// The wind blows along +x of the tile. rg normal, b height, a second grain.
const SNOW_FS = NOISE + `in vec2 vUV; out vec4 o;
float H(vec2 p){
  vec2 w = vec2(fbm(p,4,3,11), fbm(p,4,3,19));
  float h = fbm(p+w*0.06,4,3,31)*0.50;
  float ph = p.x*19.0 + w.x*4.2 + pn(p*vec2(5.0,5.0),5,41)*1.5 + pn(p*13.0,13,43)*0.45, f = fract(ph);
  float rip = f < 0.70 ? f/0.70 : (1.0-f)/0.30; rip = rip*rip*(3.0-2.0*rip);
  float mask = smoothstep(-0.55,0.35,fbm(p,6,3,53));
  h += rip*0.050*mask*(0.75+0.7*pn(p*8.0,8,47));
  h += fbm(p,70,3,61)*0.022;
  return h; }
void main(){ float e=1.0/float(textureSize(uDummy,0).x); vec2 p=vUV; float h=H(p); vec2 g=vec2(H(p+vec2(e,0))-H(p-vec2(e,0)),H(p+vec2(0,e))-H(p-vec2(0,e)))/(2.0*e);
  vec3 n=normalize(vec3(-g*0.060,1.0)); o=vec4(n.xy*0.5+0.5, clamp(h*0.7+0.5,0.0,1.0), r1(ivec2(gl_FragCoord.xy),4096,77)); }`;

// Fractured alpine granite: every cell is a tilted facet, split by cracks, repeated at three sizes.
// rg normal, b height, a tone.
const ROCK_FS = NOISE + `in vec2 vUV; out vec4 o;
vec3 facet(vec2 uv, ivec2 per, int s){ // height within the facet, distance to its edge, id
  vec2 x = uv*vec2(per); ivec2 i = ivec2(floor(x)); vec2 f = fract(x), bd = vec2(0.0); float d1=9.0,d2=9.0,id=0.0; ivec2 bc=ivec2(0);
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){ ivec2 c=ivec2(a,b), q=i+c; q=ivec2((q.x%per.x+per.x)%per.x,(q.y%per.y+per.y)%per.y);
    vec2 k=vec2(r1(q,4096,s),r1(q,4096,s+1)); vec2 d=vec2(c)+k*0.86-f; float m=max(abs(d.x)*1.15+abs(d.y)*0.35,abs(d.y)*0.95+abs(d.x)*0.45); if(m<d1){d2=d1;d1=m;bd=d;bc=q;}else if(m<d2)d2=m; }
  id=r1(bc,4096,s+2); vec2 tilt=vec2(r1(bc,4096,s+3),r1(bc,4096,s+4))-0.5;
  return vec3(id*0.62-dot(bd,tilt)*1.15, d2-d1, id); }
// Two overlapping sets of slabs: keeping the higher one breaks up the cell pattern.
vec3 slabs(vec2 q, ivec2 n, int s){ vec3 a=facet(q,n,s), b=facet(q+0.371,n+ivec2(2,1),s+7); return a.x>b.x?vec3(a.x,min(a.y,(a.x-b.x)*2.0),a.z):vec3(b.x,min(b.y,(b.x-a.x)*2.0),b.z); }
float H(vec2 p){
  vec2 q=p+vec2(fbm(p,5,4,5),fbm(p,5,4,9))*0.030;
  float br=fbm(p,3,3,77);
  vec3 a=slabs(q,ivec2(5,3),21), b=slabs(q+0.13,ivec2(13,9),33), c=facet(q+0.37,ivec2(37,29),45);
  float h=a.x*0.70+b.x*(0.26+0.16*br)+c.x*0.055*(0.6+br);
  h-=(1.0-smoothstep(0.0,0.05,a.y))*0.10*smoothstep(-0.2,0.3,fbm(p,9,2,13));
  h-=pow(1.0-abs(pn(q*vec2(23.0,4.0),4096,57)),14.0)*0.05;
  return h+fbm(q,24,5,91)*0.10+fbm(p,4,3,51)*0.30; }
void main(){ float e=1.0/float(textureSize(uDummy,0).x); vec2 p=vUV; float h=H(p); vec2 g=vec2(H(p+vec2(e,0))-H(p-vec2(e,0)),H(p+vec2(0,e))-H(p-vec2(0,e)))/(2.0*e);
  vec3 n=normalize(vec3(-g*0.070,1.0)); float tone=0.5+0.50*fbm(p,6,5,140)+0.22*(slabs(p+vec2(fbm(p,5,4,5),fbm(p,5,4,9))*0.030,ivec2(5,3),21).z-0.5);
  o=vec4(n.xy*0.5+0.5, clamp(h*0.9+0.12,0.0,1.0), clamp(tone,0.0,1.0)); }`;

export class Textures {
  constructor(high) {
    const N = 512, D = high ? 1024 : 512;
    const mk = (n) => new Target(n, n, { color: [{ ...fmtLDR(), wrap: gl.REPEAT }] });
    this.jobs = [
      ['noise', new Program('noisetex', FS_VS, NOISE_FS), mk(N)],
      ['snow', new Program('snowtex', FS_VS, 'uniform sampler2D uDummy;\n' + SNOW_FS), mk(D)],
      ['rock', new Program('rocktex', FS_VS, 'uniform sampler2D uDummy;\n' + ROCK_FS), mk(D)],
    ];
  }
  bake() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    let prev = null;
    for (const [name, p, rt] of this.jobs) {
      rt.bind();
      p.use();
      if (p.u.uDummy) { // only its size is read; any texture as large as the target will do
        gl.activeTexture(gl.TEXTURE0 + p.u.uDummy.unit);
        const t = this.sizer(rt.w); gl.bindTexture(gl.TEXTURE_2D, t);
      }
      fullscreen();
      const t = rt.tex; t.mipmap();
      gl.bindTexture(gl.TEXTURE_2D, t.t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      this[name] = t; prev = t;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.jobs = null;
    return prev;
  }
  sizer(n) {
    this.sz ||= {};
    if (!this.sz[n]) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, n, n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); this.sz[n] = t; }
    return this.sz[n];
  }
}
