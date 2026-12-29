// A small mark for every station, drawn in the colour of the lettering beside it. They go by the station's id, and one that has none yet
// gets the bars of a level meter, in heights of its own: a new station needs nothing here.
import { picture } from './plates.js';

const MARKS = {
  // A snowflake: drums and bells.
  front: '<path fill="none" stroke="currentColor" stroke-width="2.2" d="M12 2v20M3.3 7l17.4 10M3.3 17 20.700 7M9.4 3.4 12 6l2.6-2.600M9.4 20.600 12 18l2.6 2.6"/>',
  // The flame in the stove.
  thaw: '<path d="M12.6 1.500c.6 4.2 6.900 7.6 6.900 13.300a7.500 7.500 0 0 1-15 0c0-3.3 1.700-5.200 3.300-6.800.2 2 1 3.200 2.300 3.9-.6-3.900.4-8 2.500-10.400zM12 13c-1.700 1.900-3 3.2-3 4.9a3 3 0 0 0 6 0c0-1.700-1.300-3-3-4.900z" fill-rule="evenodd"/>',
  // A bolt come loose.
  bolts: '<path d="M14.500 1 4 14h6.500L9 23l11-14h-6.800z"/>',
  // Headlamps over the corduroy.
  groomer: '<path d="M5 5h9l4 6h3v6H3V11h2zm2 2v4h8.600l-2.700-4zM6 19h12a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4zM17 1h2v4h-2zm3.6 3.200 1.4 1.4-2.800 2.8-1.400-1.400z"/>',
  // A sun on warm boots.
  boots: '<circle cx="12" cy="12" r="5.500"/><path fill="none" stroke="currentColor" stroke-width="2.4" d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.200 7 7M17 17l2.800 2.800M4.200 19.800 7 17M17 7l2.800-2.800"/>',
  // A banjo by the cabin.
  cabin: '<path d="M8.500 9a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM12 10.200 18.200 4l-.700-2.200 2-1.300 3.5 3.5-1.300 2-2.200-.700-6.200 6.200z" fill-rule="evenodd"/>',
  // The top of it all, with a flag.
  summit: '<path d="M11 1h1.800l5.2 2.600L12.800 6v3.200L23 23H1L11 9.200zM12 12l-3 4.200 1.800-.8 1.4 1.500 1.6-1.5 1.700.8z" fill-rule="evenodd"/>',
  // The mirror ball.
  gondola: '<path d="M11 1h2v4.100a9 9 0 1 1-2 0zM4.6 12.800h3.1a14 14 0 0 0 0 2.400H4.600a7.500 7.500 0 0 1 0-2.400zm5 0h4.8a12 12 0 0 1 0 2.4H9.600a12 12 0 0 1 0-2.4zm6.7 0h3.1a7.500 7.500 0 0 1 0 2.4h-3.1a14 14 0 0 0 0-2.4zM5.6 17.200h2.600c.3 1.3.8 2.400 1.3 3.200a7.500 7.500 0 0 1-3.900-3.200zm4.6 0h3.600c-.5 2.300-1.3 3.6-1.800 3.600s-1.3-1.300-1.8-3.6zm5.6 0h2.600a7.500 7.500 0 0 1-3.9 3.2c.5-.8 1-1.900 1.300-3.2zM9.500 7.600c-.5.8-1 1.900-1.3 3.2H5.6a7.500 7.500 0 0 1 3.9-3.2zm2.500-.4c.5 0 1.3 1.3 1.8 3.6h-3.600c.5-2.3 1.3-3.6 1.800-3.6zm2.500.4a7.500 7.500 0 0 1 3.9 3.200h-2.6c-.3-1.3-.8-2.4-1.300-3.2z" fill-rule="evenodd"/>',
  // Something deep coming down the slope.
  avalanche: '<path d="M1 3 23 19v4H1zM15 4.500a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 0 1 0-6.400zm6 6.500a2.400 2.4 0 1 1 0 4.800 2.400 2.4 0 0 1 0-4.800z"/>',
  // The works at night: a chimney, a roof of teeth and a moon.
  nightshift: '<path d="M2 23V8h4v7l6-4v4l6-4v4l4-2.600V23zM17 1.500a4.500 4.500 0 1 0 4.500 6.300A4 4 0 0 1 17 1.500z"/>',
  // The truck with its gate down.
  tailgate: '<path d="M1 9h9V6h6.500l3.500 5h3v7h-2.100a3 3 0 0 0-5.800 0H9.900a3 3 0 0 0-5.800 0H3v-3H1zm11-1v3h5.600l-2.1-3zM7 16.500a2.5 2.500 0 1 1 0 5 2.5 2.500 0 0 1 0-5zm11 0a2.5 2.500 0 1 1 0 5 2.5 2.500 0 0 1 0-5z" fill-rule="evenodd"/>',
  // Only the mountain: two peaks.
  none: '<path d="M1 20 9 7l4 6.500L16 10l7 10z"/>',
  // The radio itself.
  radio: '<path d="M7 7.6 17.4 2l.9 1.7L11 7.6h9.5V20h-17V7.6zM8.6 17.4a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm5.6-6.7v1.9h4v-1.9zm0 3.6v1.9h4v-1.9z"/>',
  // Your own: a note.
  own: '<path d="M9 3.500 21 1v15.500a3.500 3.500 0 1 1-2.400-3.3V6L11.4 7.500v11.500A3.500 3.500 0 1 1 9 15.700z"/>',
};

const bars = (id) => {
  let n = 7;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 9973;
  return [0, 1, 2, 3, 4].map((i) => { const tall = 6 + (n >> i * 2) % 4 * 5 + i % 2 * 2; return `<path d="M${2 + i * 4.2} ${22 - tall}h3v${tall}h-3z"/>`; }).join('');
};

export const markSvg = (id) => `<svg class="mark-of" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${Object.hasOwn(MARKS, id) ? MARKS[id] : bars(id)}</svg>`;
export const markOf = (id) => picture(markSvg(id));
