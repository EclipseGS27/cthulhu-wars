import type { FactionId } from '../src/engine/data';

// Original engraved faction seals. Each half is reflected across the vertical axis.
const cuts: Record<FactionId,string> = {
 GC: 'M50 19Q26 19 31 41L25 35Q23 50 38 47C31 56 14 55 23 69C23 59 39 61 39 49C44 62 16 74 39 78C30 70 47 63 44 49C52 60 34 69 50 86L50 19 M33 36L45 41Q36 46 33 36',
 CC: 'M50 27L43 41Q28 19 13 25L26 35 13 34 31 47 18 45 36 59 38 46 46 56 34 71 45 66 50 85Z M50 14L35 27 46 24 50 31Z',
 BG: 'M50 34C30 40 25 16 41 14C10 10 10 51 38 49Q14 48 28 69Q23 52 37 56L42 69 50 82Z M34 41C14 37 23 19 29 20Q19 33 34 41 M39 48L48 53Q40 58 39 48',
 YS: 'M50 15L23 55 35 48 31 72 44 63 50 83Z M50 32L39 49 43 59 50 65Z M50 37L46 51 50 59Z M19 60L20 29 28 37Z'
};
export function seal(f: FactionId) {
 const half = '<path fill="currentColor" fill-rule="evenodd" d="'+cuts[f]+'"/>';
 return '<svg aria-hidden="true" viewBox="0 0 100 100" class="seal"><g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="48"/><circle stroke-dasharray="1 4" stroke-width="4" cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="40"/></g>'+half+'<g transform="translate(100) scale(-1 1)">'+half+'</g></svg>';
}
