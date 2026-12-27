// The loose snow you cut off a steep face does not stay where it is. It runs: beside you, behind you, picks up more, and keeps going
// for a while after you have turned the other way. A handful of parcels, each a tongue of moving snow; the particles draw them.
// It never touches the rider. It cannot be ridden into either: whatever gets close steps aside, and what gets ahead dies away.
import { sat, smooth, clamp } from './math.js';

const MOST = { high: 40, medium: 26, low: 14 }, TOP = 15.5, KEEP = 0.93; // parcels; how fast it runs at most, m/s; or, beside somebody faster than that, how much of their speed: seen from behind you it has to keep up
export class Sluff {
  constructor(quality) {
    const n = (this.cap = MOST[quality] || MOST.high); this.n = 0; for (const k of ['x', 'y', 'z', 'vx', 'vz', 'm', 'age', 'side']) this[k] = new Float32Array(n);
    this.all = Object.values(this).filter((a) => a instanceof Float32Array); this.saved = 0; this.load = 0; this.pan = 0; this.nn = [0, 1, 0]; this.pick = 0; // load: how much is on the move near the rider, 0 to 1, for the ears
  }
  reset() { this.n = 0; this.saved = 0; this.load = 0; }
  shift({ x, y, z }) { for (let i = 0; i < this.n; i++) { this.x[i] += x; this.y[i] += y; this.z[i] += z; } }
  kill(i) { const j = --this.n; if (i !== j) for (let k = 0; k < this.all.length; k++) this.all[k][i] = this.all[k][j]; }
  // Snow cut loose at a place, pushed off toward (ox, oz). It gathers until there is enough for a parcel to break away.
  cut(x, y, z, vx, vz, ox, oz, amount) {
    this.saved += amount; if (this.saved < 0.32) return; const m = Math.min(1, this.saved); this.saved = 0;
    let i = this.n; if (i < this.cap) this.n++; else { i = 0; for (let k = 1; k < this.cap; k++) if (this.m[k] < this.m[i]) i = k; }
    this.x[i] = x + ox * 0.5; this.y[i] = y; this.z[i] = z + oz * 0.5; this.vx[i] = vx * 0.86 + ox * 3.4; this.vz[i] = vz * 0.86 + oz * 3.4; this.m[i] = m; this.age[i] = 0; this.side[i] = ox < 0 ? -1 : 1;
  }
  step(dt, world, R) {
    const { x, y, z, vx, vz, m, age, side, nn } = this, P = R.pos, V = R.vel, sp = Math.hypot(V[0], V[2]) || 1, top = clamp(sp * KEEP, TOP, 25), fx = V[0] / sp, fz = V[2] / sp; let load = 0, pan = 0;
    for (let i = 0; i < this.n; i++) {
      age[i] += dt; world.normalAt(x[i], z[i], nn); const steep = Math.sqrt(nn[0] * nn[0] + nn[2] * nn[2]) / nn[1], v = Math.sqrt(vx[i] * vx[i] + vz[i] * vz[i]), run = Math.min(1.2, v / (age[i] < 4 ? top : TOP));
      // Grows while it is steep and quick, starves where the slope lets up.
      m[i] += (steep > 0.42 ? 0.20 * run * (1.3 - m[i]) : -0.55 * smooth(0.42, 0.22, steep) - 0.05) * dt - (age[i] > 4.5 ? 0.42 * dt : 0);
      const a = 9.8 * nn[1], mu = 0.20 + 0.32 * run * run, f = Math.min(1, mu * a * dt / Math.max(v, 0.2)); vx[i] += a * nn[0] * dt - vx[i] * f; vz[i] += a * nn[2] * dt - vz[i] * f;
      // Where it is as seen from the rider: `on` metres ahead, `off` to the right.
      const dx = x[i] - P[0], dz = z[i] - P[2], on = dx * fx + dz * fz, off = -dx * fz + dz * fx, d = Math.sqrt(dx * dx + dz * dz);
      const s = Math.abs(off) > 0.6 ? Math.sign(off) : side[i], room = 3.0 + 1.6 * smooth(-3, 6, on); if (on > -5 && on < 26 && Math.abs(off) < room) { const push = (room - Math.abs(off)) * 16 * dt; vx[i] -= fz * s * push; vz[i] += fx * s * push; }
      if (on > 7) { const b = Math.exp(-1.5 * dt); m[i] *= b; vx[i] *= b; vz[i] *= b; }
      x[i] += vx[i] * dt; z[i] += vz[i] * dt; y[i] = world.heightAt(x[i], z[i]);
      if (m[i] < 0.05 || v < 0.6 && age[i] > 0.6 || age[i] > 9) { this.kill(i--); continue; }
      const near = m[i] * run / (1 + d * d * 0.006); load += near; pan += near * clamp(off / 8, -1, 1);
    }
    const want = sat(load * 0.24); this.load += (want - this.load) * (1 - Math.exp(-(want > this.load ? 5 : 1.6) * dt)); this.pan += ((load ? pan / load : 0) - this.pan) * (1 - Math.exp(-4 * dt));
  }
  // One of them, the heavy ones more often.
  any(r) { for (let k = 0; k < 4; k++) { const i = (this.pick = (this.pick + 1 + ((r * 7919 + k * 31) | 0)) % this.n); if (this.m[i] > (r * 13.7 + k * 0.37) % 1) return i; } return this.pick; }
}
