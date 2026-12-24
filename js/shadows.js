// Three sun-shadow cascades: a tight one on the rider, one around the camera, one down the hill.
import { gl, Tex } from './gl.js';
import { lookAt, ortho, mat4Mul, xform, mad, frustumPlanes } from './math.js';

const BIAS = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);

export class Shadows {
  constructor(size) {
    this.size = size;
    this.tex = new Tex({ w: size, h: size, layers: 3, ifmt: gl.DEPTH_COMPONENT16, filter: gl.LINEAR, compare: true });
    this.fbs = [0, 1, 2].map((i) => {
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.tex.t, 0, i);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      return fb;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.vp = [0, 1, 2].map(() => new Float32Array(16));
    this.uv = [0, 1, 2].map(() => new Float32Array(16));
    this.radius = [6.5, 34, 150];
    this.far = 262;
    this.age = 0;
  }
  // Fit each cascade to a sphere and snap it to whole texels so edges do not crawl.
  update(sun, cam, fwd, rider) {
    const flat = Math.hypot(fwd[0], fwd[2]) || 1, f = [fwd[0] / flat, 0, fwd[2] / flat];
    const centers = [rider, mad(cam, f, 24), mad(cam, f, 112)];
    centers[1][1] -= 6; centers[2][1] -= 34;
    for (let i = 0; i < 3; i++) {
      const r = this.radius[i], view = lookAt([sun[0], sun[1], sun[2]], [0, 0, 0], [0, 1, 0]);
      const c = xform(view, centers[i]), texel = (2 * r) / this.size;
      const x = Math.round(c[0] / texel) * texel, y = Math.round(c[1] / texel) * texel;
      const zq = Math.round(c[2] / 4) * 4;
      const reach = i === 0 ? 90 : i === 1 ? 110 : 190; // casters up-sun of the volume
      const proj = ortho(x - r, x + r, y - r, y + r, -(zq + r + reach), -(zq - r - 25));
      mat4Mul(proj, view, this.vp[i]);
      mat4Mul(BIAS, this.vp[i], this.uv[i]);
    }
    this.planes = this.vp.map((m) => frustumPlanes(m));
  }
  begin(i) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbs[i]);
    gl.viewport(0, 0, this.size, this.size);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
  }
  end() { gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
}
