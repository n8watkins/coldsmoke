// Shared set-up for the dev pages: a View with the real mountain in it, plus contact-sheet rendering.
//   const st = await stage(canvas, { seed: 1, level, res: 1024, quality: 'high', cond: 0 });
//   st.view.solids.push(thing); st.view.casters.push(thing);
//   await st.sheet([{ d: 560, u: 0, h: 9, yaw: 8, pitch: -12, fov: 58 }, ...], { cols: 2, w: 960, h: 540 });
import { initGL, gl } from '../js/gl.js';
import { planCourse, sculpt, Heightfield } from '../js/course.js';
import { makeRegionProgram, generateRegion, COARSE, REG_SPAN, REG_X0, REG_Z0 } from '../js/region.js';
import { View } from '../js/view.js';
import { compileAll } from './compile.js';
import { CONDITIONS } from '../js/atmosphere.js';
import { DEG } from '../js/math.js';
import { levelOf } from '../js/levels.js';
import { buildWorld } from '../js/world.js';

export const query = new URLSearchParams(location.search);
export const num = (k, d) => (query.has(k) ? +query.get(k) : d);

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };

// The region bake takes seconds in software GL, so keep it between runs until its source changes.
async function cachedRegion(plan, res) {
  const src = await Promise.all(['../js/region.js', '../js/course.js', '../js/levels.js'].map((u) => fetch(new URL(u, import.meta.url)).then((r) => r.text())));
  const url = `/cache/region-${hash(src.join())}-${plan.level || 'full'}-${plan.seed}-${res}.bin`;
  try {
    const r = await fetch(url);
    if (r.ok) { const H = new Float32Array(await r.arrayBuffer()); if (H.length === res * res) return new Heightfield(H, res, res, REG_X0, REG_Z0, REG_SPAN / res); }
  } catch { /* fall through and bake */ }
  const reg = generateRegion(plan, res, makeRegionProgram(res).finish());
  fetch(url, { method: 'POST', body: reg.H }).catch(() => {});
  return reg;
}

// ?level=night-shift takes the place of a seed.
export async function stage(canvas, { level = query.has('level') ? levelOf(query.get('level')) : undefined, seed = num('seed', level?.seed || 1), res = num('res', 1024), quality = query.get('q') || 'high', cond = num('cond', 0), setup = null } = {}) {
  if (!canvas.width || canvas.width === 300) { canvas.width = innerWidth; canvas.height = innerHeight; }
  if (!initGL(canvas)) throw new Error('No WebGL2');
  const view = new View({ quality });
  const mine = setup ? await setup(view) : null; // build programs here so they compile with the rest
  await compileAll();
  view.init();
  if (cond) view.setCondition(CONDITIONS[cond]);
  const plan = planCourse(seed, level), region = await cachedRegion(plan, res), field = await sculpt(plan, region, async () => {});
  const world = await buildWorld(plan, field, region, undefined, res === COARSE ? region : await cachedRegion(plan, COARSE));
  view.setWorld(plan, field, region, world.trees);
  view.motionBlur = 0; view.time = num('t', 10);
  const yAt = (x, z) => (field.inside(x, z) ? field : region).at(x, z);
  // Course-relative camera: d down the run, u to the right, h above the snow, yaw right, pitch up.
  const camera = ({ d = 0, u = 0, h = 2.2, yaw = 0, pitch = -8, fov = 58, y = null }) => {
    const x = plan.at(plan.cx, d) + u, z = -d, a = yaw * DEG, p = pitch * DEG;
    return { pos: [x, y ?? yAt(x, z) + h, z], dir: [Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)], fov: fov * DEG, cut: true };
  };
  const sheet = async (views, { cols = 2, w = 960, h = 540, scale = 1 } = {}) => {
    const out = document.createElement('canvas'), rows = Math.ceil(views.length / cols);
    out.width = cols * w; out.height = rows * h; out.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#000;z-index:9';
    const x = out.getContext('2d'); document.body.appendChild(out);
    canvas.width = w; canvas.height = h; view.resize(w, h, scale);
    for (let i = 0; i < views.length; i++) {
      const v = views[i]; if (v.before) await v.before(v);
      const cam = v.pos ? { fov: 58 * DEG, cut: true, ...v } : camera(v);
      if (!v.keepRider) view.rider = [cam.pos[0] + (cam.dir ? cam.dir[0] * 6 : 0), cam.pos[1] - 1.5, cam.pos[2] + (cam.dir ? cam.dir[2] * 6 : 0)];
      view.frame(cam, 0);
      x.drawImage(canvas, (i % cols) * w, ((i / cols) | 0) * h);
    }
    const e = gl.getError(); if (e) console.log('GL error 0x' + e.toString(16));
    return out;
  };
  return { view, plan, region, field, world, yAt, camera, sheet, mine, gl };
}
export const parseViews = (s) => s.split('|').map((v) => { const [d, u, h, yaw, pitch, fov] = v.split(',').map(Number); return { d, u: u || 0, h: h || 2.2, yaw: yaw || 0, pitch: Number.isFinite(pitch) ? pitch : -8, fov: fov || 58 }; });
