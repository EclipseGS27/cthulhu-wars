// Earth maps. Adjacency read from the official boards. Edges marked VERIFY are uncertain.
//  '3p'  both 3-player sides (13 Areas): Europe, Asia, Africa in the East.
//  '4p'  West 3-player side + East 5-player side (17 Areas). Used for 2 and 4 players (rulebook's recommended setup).

export type AreaId =
  | 'ArcticOcean' | 'NorthAtlantic' | 'SouthAtlantic' | 'NorthPacific' | 'SouthPacific' | 'IndianOcean'
  | 'NorthAmerica' | 'SouthAmerica' | 'Australia' | 'Antarctica'
  | 'Europe' | 'Asia' | 'Africa' // 3-player East
  | 'Scandinavia' | 'NorthAsia' | 'SouthAsia' | 'Arabia' | 'WestAfrica' | 'EastAfrica'; // 5-player East (+ Europe)

export type MapId = '3p' | '4p';

export interface AreaDef { id: AreaId; name: string; ocean: boolean }

const A = (id: AreaId, name: string, ocean = false): AreaDef => ({ id, name, ocean });
export const AREAS: Record<AreaId, AreaDef> = {
  ArcticOcean: A('ArcticOcean', 'Arctic Ocean', true),
  NorthAtlantic: A('NorthAtlantic', 'North Atlantic', true),
  SouthAtlantic: A('SouthAtlantic', 'South Atlantic', true),
  NorthPacific: A('NorthPacific', 'North Pacific', true),
  SouthPacific: A('SouthPacific', 'South Pacific', true),
  IndianOcean: A('IndianOcean', 'Indian Ocean', true),
  NorthAmerica: A('NorthAmerica', 'North America'),
  SouthAmerica: A('SouthAmerica', 'South America'),
  Australia: A('Australia', 'Australia'),
  Antarctica: A('Antarctica', 'Antarctica'),
  Europe: A('Europe', 'Europe'),
  Asia: A('Asia', 'Asia'),
  Africa: A('Africa', 'Africa'),
  Scandinavia: A('Scandinavia', 'Scandinavia'),
  NorthAsia: A('NorthAsia', 'North Asia'),
  SouthAsia: A('SouthAsia', 'South Asia'),
  Arabia: A('Arabia', 'Arabia'),
  WestAfrica: A('WestAfrica', 'West Africa'),
  EastAfrica: A('EastAfrica', 'East Africa'),
};

type E = [AreaId, AreaId];
const WEST: E[] = [
  ['ArcticOcean', 'NorthAmerica'], ['ArcticOcean', 'NorthAtlantic'], ['ArcticOcean', 'NorthPacific'], // VERIFY Arctic-N.Pacific
  ['NorthAtlantic', 'NorthAmerica'], ['NorthAtlantic', 'SouthAmerica'], ['NorthAtlantic', 'NorthPacific'], // FAQ
  ['NorthAtlantic', 'SouthAtlantic'],
  ['SouthAtlantic', 'SouthAmerica'], ['SouthAtlantic', 'Antarctica'], ['SouthAtlantic', 'SouthPacific'], ['SouthAtlantic', 'IndianOcean'],
  ['NorthPacific', 'NorthAmerica'], ['NorthPacific', 'SouthPacific'], ['NorthPacific', 'IndianOcean'],
  ['SouthPacific', 'SouthAmerica'], ['SouthPacific', 'Australia'], ['SouthPacific', 'Antarctica'], ['SouthPacific', 'IndianOcean'],
  ['IndianOcean', 'Australia'], ['IndianOcean', 'Antarctica'],
  ['NorthAmerica', 'SouthAmerica'],
];
const EAST3: E[] = [
  ['ArcticOcean', 'Europe'], ['ArcticOcean', 'Asia'],
  ['NorthAtlantic', 'Europe'], ['NorthAtlantic', 'Africa'], ['NorthAtlantic', 'Asia'], // VERIFY Mediterranean-Asia
  ['SouthAtlantic', 'Africa'],
  ['NorthPacific', 'Asia'],
  ['IndianOcean', 'Asia'], ['IndianOcean', 'Africa'],
  ['Europe', 'Asia'], ['Asia', 'Africa'],
];
const EAST5: E[] = [
  ['ArcticOcean', 'Scandinavia'], ['ArcticOcean', 'NorthAsia'],
  ['NorthAtlantic', 'Scandinavia'], ['NorthAtlantic', 'Europe'], ['NorthAtlantic', 'WestAfrica'],
  ['NorthAtlantic', 'Arabia'], // VERIFY Mediterranean-Arabia
  ['SouthAtlantic', 'WestAfrica'], ['SouthAtlantic', 'EastAfrica'],
  ['NorthPacific', 'NorthAsia'], ['NorthPacific', 'SouthAsia'],
  ['IndianOcean', 'SouthAsia'], ['IndianOcean', 'Arabia'], ['IndianOcean', 'EastAfrica'],
  ['Scandinavia', 'Europe'], ['Scandinavia', 'NorthAsia'],
  ['Europe', 'NorthAsia'], ['Europe', 'Arabia'],
  ['NorthAsia', 'Arabia'], ['NorthAsia', 'SouthAsia'],
  ['SouthAsia', 'Arabia'],
  ['Arabia', 'WestAfrica'], ['Arabia', 'EastAfrica'],
  ['WestAfrica', 'EastAfrica'],
];

export interface MapDef { id: MapId; areas: AreaId[]; adj: Record<string, AreaId[]> }

function build(id: MapId, edges: E[]): MapDef {
  const adj: Record<string, AreaId[]> = {};
  for (const [a, b] of edges) { (adj[a] ??= []).push(b); (adj[b] ??= []).push(a); }
  return { id, areas: Object.keys(adj) as AreaId[], adj };
}

export const MAPS: Record<MapId, MapDef> = {
  '3p': build('3p', [...WEST, ...EAST3]),
  '4p': build('4p', [...WEST, ...EAST5]),
};

export const mapForPlayers = (n: number): MapId => (n === 3 ? '3p' : '4p');
export const isArea = (x: string): x is AreaId => x in AREAS;

/** Areas reachable in up to `steps` moves (excluding origin). */
export function within(map: MapDef, from: AreaId, steps: number): Set<AreaId> {
  const seen = new Set<AreaId>([from]);
  let frontier: AreaId[] = [from];
  for (let i = 0; i < steps; i++) {
    const next: AreaId[] = [];
    for (const a of frontier) for (const b of map.adj[a] ?? []) if (!seen.has(b)) { seen.add(b); next.push(b); }
    frontier = next;
  }
  seen.delete(from);
  return seen;
}
