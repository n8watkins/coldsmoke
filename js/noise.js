// Seeded 2D/3D gradient noise for everything built on the CPU.
import { rng } from './math.js';

export class Noise {
  constructor(seed) {
    const r = rng(seed);
    const p = new Uint8Array(512);
    const base = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
    for (let i = 0; i < 512; i++) p[i] = base[i & 255];
    this.p = p;
    this.gx = new Float32Array(256);
    this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; this.gx[i] = Math.cos(a); this.gy[i] = Math.sin(a); }
  }
  // Gradient noise, roughly -0.7..0.7
  n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const p = this.p, gx = this.gx, gy = this.gy;
    const X = xi & 255, Y = yi & 255;
    const a = p[p[X] + Y], b = p[p[(X + 1) & 255] + Y];
    const c = p[p[X] + ((Y + 1) & 255)], d = p[p[(X + 1) & 255] + ((Y + 1) & 255)];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const n00 = gx[a] * fx + gy[a] * fy, n10 = gx[b] * (fx - 1) + gy[b] * fy;
    const n01 = gx[c] * fx + gy[c] * (fy - 1), n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const i0 = n00 + (n10 - n00) * u, i1 = n01 + (n11 - n01) * u;
    return i0 + (i1 - i0) * v;
  }
  fbm(x, y, oct = 4, gain = 0.5, lac = 2.03) {
    let a = 1, s = 0, t = 0;
    for (let i = 0; i < oct; i++) { s += a * this.n2(x, y); t += a; x = x * lac + 17.3; y = y * lac + 9.1; a *= gain; }
    return s / t;
  }
  ridged(x, y, oct = 4, gain = 0.5) {
    let a = 1, s = 0, t = 0, w = 1;
    for (let i = 0; i < oct; i++) {
      let n = 1 - Math.abs(this.n2(x, y)) * 1.9; n = n < 0 ? 0 : n; n *= n;
      s += a * n * w; t += a; w = n; a *= gain; x = x * 2.07 + 5.2; y = y * 2.07 + 1.3;
    }
    return s / t;
  }
  // Cheap 3D noise from two 2D slices, good enough to roughen meshes.
  n3(x, y, z) {
    const zi = Math.floor(z), f = z - zi, u = f * f * (3 - 2 * f);
    const a = this.n2(x + zi * 37.17, y + zi * 17.31), b = this.n2(x + (zi + 1) * 37.17, y + (zi + 1) * 17.31);
    return a + (b - a) * u;
  }
}
