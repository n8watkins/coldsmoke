// Tiny event bus. Everything that reacts to the ride (sound, HUD, camera, particles) listens here.
export class Bus {
  constructor() { this.m = new Map(); }
  on(name, fn) { if (!this.m.has(name)) this.m.set(name, new Set()); this.m.get(name).add(fn); return () => this.m.get(name).delete(fn); }
  emit(name, data = {}) { for (const fn of this.m.get(name) || []) fn(data); for (const fn of this.m.get('*') || []) fn(name, data); }
}
