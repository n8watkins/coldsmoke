// The run of the day: which day it is, which mountain that means, and what a run on it is worth. Nothing but numbers, for the page, the worker and
// the tests. Days are counted from 1970 and turn at seven in the morning UTC: before anybody is up in Europe, and late in the evening in America.
import { FROM, TABLE } from './days-table.js';

export const DAYMS = 864e5, TURN = 7 * 36e5, LATE = 30 * 60e3; // LATE: how long after the turn a run that was begun before it still counts
export const GEN = 1; // goes up when a change to the generator moves a mountain that is already out: then no page of before hands in any more, and no ghost of before is shown. The runs stay on the board, see ARCHITECTURE.md
export const dayOf = (ms) => Math.floor((ms - TURN) / DAYMS);
export const startOf = (n) => n * DAYMS + TURN;
const entry = (n) => (n < FROM ? '' : TABLE.slice((n - FROM) * 4, (n - FROM) * 4 + 4));
export const tryOf = (n) => +entry(n)[0] || 0;
export const parOf = (n) => +entry(n).slice(1) || 120;
export const seedOf = (n) => n + 100000 * tryOf(n); // one number for the mountain, and the day can be read back out of it
export const totalOf = (score, time, n) => Math.round(score * parOf(n) / time); // the same tricks in half the time count double
