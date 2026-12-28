// One object for all rooms together: how much they have used today. It is asked when somebody opens or enters a room and every few thousand messages.
import { DurableObject } from 'cloudflare:workers';
import { Ledger } from './limits.js';

export class Day extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.blockConcurrencyWhile(async () => { this.ledger = new Ledger(await ctx.storage.get('day'), Date.now(), +env.MESSAGES || undefined); }); }
  async ask(what, address) { const a = this.ledger.ask(what, address, Date.now()); if (a === 'yes') await this.keep(); return a; } // whoever is told no costs no row
  async spend(n, writes) { const ok = this.ledger.spend(n, writes, Date.now()); await this.keep(); return ok; }
  keep() { this.ledger.D.writes++; return this.ctx.storage.put('day', this.ledger.D); }
}
