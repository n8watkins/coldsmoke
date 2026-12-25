// The third camera operator: rides along inside a superpipe. Chase (camera.js) hands over to it once the rider is in there and takes over again at
// the end, or when they stop. Behind somebody on a wall there is only wall, and behind somebody above the lip there is only sky, so this one hangs out over the middle of
// the pipe, a little up the hill, and climbs half as high as they do: the rider and the lip they left are both in the picture, all the way.
import { sat, clamp, lerp, smooth, damp, DEG } from './math.js';

const CHEST = 0.95;

export class PipeCam {
  constructor() { this.k = 0; this.off = [0, 0, 0]; this.pitch = 0; this.look = [0, 0]; }
  // cam: what Chase would show, changed in place. Returns how much of it is ours, 0 to 1.
  update(cam, R, P, world, dt, cut, aspect) {
    const pipe = world.plan.superpipe, d = -P[2];
    if (!pipe || (d < pipe.top - 4 && !this.k)) return (this.k = 0);
    const u = P[0] - pipe.x0, side = clamp(u / 9, -1, 1), lip = pipe.lipAt(d), floor = pipe.floorAt(d), high = lip - floor, up = P[1] - floor, over = Math.max(0, P[1] - lip);
    const flying = !!R.pipe?.flying, on = high > 2 && d > pipe.d0 - 8 && d < pipe.d1 && (flying || R.pipe?.on || (R.mode === 'air' && this.k > 0.4 && P[1] < lip)) && Math.abs(u) < pipe.widthAt(d) + 18; // a hop off the wall is no reason to leave
    this.k = damp(cut ? 0 : this.k, on ? 1 : 0, on ? 1.4 : 2.2, dt);
    if (this.k < 0.002) { this.fresh = true; return (this.k = 0); }
    // Where to hang, from the rider: towards the middle, up the hill, and in height. An upright picture is narrow, so stand further off.
    const wall = smooth(1, 14, up), far = 1 + 0.25 * sat((1 - aspect) / 0.4), { off } = this, c = !!this.fresh;
    const want = [-side * (1.6 + 6.6 * wall + 3.2 * sat(over / 9)) * far, 1.7 - 0.5 * wall - 0.42 * over, (5.4 + 2.6 * sat(over / 9)) * far];
    for (let i = 0; i < 3; i++) off[i] = c ? want[i] : damp(off[i], want[i], i === 1 ? 5 : 4, dt);
    const x = P[0] + off[0], z = P[2] + off[2]; let y = P[1] + off[1];
    y = Math.max(y, world.heightAt(x, z) + 1.1);
    // The rider below the middle while there is wall ahead of them, and above it once the lip is below.
    const dx = P[0] - x, dz = P[2] - z, flat = Math.hypot(dx, dz), half = (cam.fov += 9 * DEG * this.k * sat(over / 9)) * 0.5, to = Math.atan2(P[1] + CHEST - y, flat);
    const place = lerp(0.36, -0.56, flying ? sat(0.25 + over / 8) : 0.3 * wall);
    const pitch = clamp(to + Math.atan(place * Math.tan(half)), -50 * DEG, 42 * DEG);
    this.pitch = c ? pitch : damp(this.pitch, pitch, 5, dt);
    const tilt = clamp(this.pitch, to - Math.atan(0.68 * Math.tan(half)), to + Math.atan(0.44 * Math.tan(half)));
    this.fresh = false;
    // Hand over by moving the lens and turning the head together.
    const k = this.k * this.k * (3 - 2 * this.k), { pos, dir } = cam, yaw = Math.atan2(dx, -dz), yaw0 = Math.atan2(dir[0], -dir[2]), pitch0 = Math.asin(clamp(dir[1], -1, 1));
    pos[0] = lerp(pos[0], x, k); pos[1] = lerp(pos[1], y, k); pos[2] = lerp(pos[2], z, k);
    pos[1] = Math.max(pos[1], world.heightAt(pos[0], pos[2]) + 0.75);
    this.yaw = yaw0 + Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)) * k;
    // Half way between two lenses neither of their aims is right: from where it really is, never let the rider near the edge.
    const at = Math.atan2(P[1] + CHEST - pos[1], Math.hypot(P[0] - pos[0], P[2] - pos[2])), low = Math.atan(0.5 * Math.tan(half)), top = Math.atan(0.6 * Math.tan(half));
    this.tilt = lerp(pitch0, tilt, k); this.tilt = lerp(this.tilt, clamp(this.tilt, at - top, at + low), sat(k * 6));
    const there = Math.atan2(P[0] - pos[0], pos[2] - P[2]), miss = Math.atan2(Math.sin(this.yaw - there), Math.cos(this.yaw - there)), wide = Math.atan(0.55 * Math.tan(half) * aspect);
    this.yaw += (clamp(miss, -wide, wide) - miss) * sat(k * 40);
    return k;
  }
}
