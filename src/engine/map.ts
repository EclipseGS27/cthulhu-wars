// Earth map, 2/4-player layout: Western hemisphere 3-player side, Eastern hemisphere 5-player side (17 Areas).
// Adjacency read from the board image. Edges marked VERIFY are uncertain and should be checked against the physical board.

export type AreaId =
  | 'ArcticOcean' | 'NorthAtlantic' | 'SouthAtlantic' | 'NorthPacific' | 'SouthPacific' | 'IndianOcean'
  | 'NorthAmerica' | 'SouthAmerica' | 'Australia' | 'Antarctica'
  | 'Scandinavia' | 'Europe' | 'NorthAsia' | 'SouthAsia' | 'Arabia' | 'WestAfrica' | 'EastAfrica';

export interface AreaDef { id: AreaId; name: string; ocean: boolean }

export const AREAS: Record<AreaId, AreaDef> = {
  ArcticOcean: { id: 'ArcticOcean', name: 'Arctic Ocean', ocean: true },
  NorthAtlantic: { id: 'NorthAtlantic', name: 'North Atlantic', ocean: true },
  SouthAtlantic: { id: 'SouthAtlantic', name: 'South Atlantic', ocean: true },
  NorthPacific: { id: 'NorthPacific', name: 'North Pacific', ocean: true },
  SouthPacific: { id: 'SouthPacific', name: 'South Pacific', ocean: true },
  IndianOcean: { id: 'IndianOcean', name: 'Indian Ocean', ocean: true },
  NorthAmerica: { id: 'NorthAmerica', name: 'North America', ocean: false },
  SouthAmerica: { id: 'SouthAmerica', name: 'South America', ocean: false },
  Australia: { id: 'Australia', name: 'Australia', ocean: false },
  Antarctica: { id: 'Antarctica', name: 'Antarctica', ocean: false },
  Scandinavia: { id: 'Scandinavia', name: 'Scandinavia', ocean: false },
  Europe: { id: 'Europe', name: 'Europe', ocean: false },
  NorthAsia: { id: 'NorthAsia', name: 'North Asia', ocean: false },
  SouthAsia: { id: 'SouthAsia', name: 'South Asia', ocean: false },
  Arabia: { id: 'Arabia', name: 'Arabia', ocean: false },
  WestAfrica: { id: 'WestAfrica', name: 'West Africa', ocean: false },
  EastAfrica: { id: 'EastAfrica', name: 'East Africa', ocean: false },
};

const EDGES: [AreaId, AreaId][] = [
  ['ArcticOcean', 'NorthAmerica'], ['ArcticOcean', 'NorthAtlantic'], ['ArcticOcean', 'Scandinavia'],
  ['ArcticOcean', 'NorthAsia'], ['ArcticOcean', 'NorthPacific'], // VERIFY Arctic-North Pacific
  ['NorthAtlantic', 'NorthAmerica'], ['NorthAtlantic', 'SouthAmerica'], ['NorthAtlantic', 'NorthPacific'], // N.Pacific per FAQ
  ['NorthAtlantic', 'SouthAtlantic'], ['NorthAtlantic', 'Scandinavia'], ['NorthAtlantic', 'Europe'],
  ['NorthAtlantic', 'WestAfrica'], ['NorthAtlantic', 'Arabia'], // VERIFY Mediterranean touching Arabia
  ['SouthAtlantic', 'SouthAmerica'], ['SouthAtlantic', 'WestAfrica'], ['SouthAtlantic', 'EastAfrica'],
  ['SouthAtlantic', 'Antarctica'], ['SouthAtlantic', 'SouthPacific'], ['SouthAtlantic', 'IndianOcean'],
  ['NorthPacific', 'NorthAmerica'], ['NorthPacific', 'SouthPacific'], ['NorthPacific', 'IndianOcean'],
  ['NorthPacific', 'NorthAsia'], ['NorthPacific', 'SouthAsia'],
  ['SouthPacific', 'SouthAmerica'], ['SouthPacific', 'Australia'], ['SouthPacific', 'Antarctica'],
  ['SouthPacific', 'IndianOcean'],
  ['IndianOcean', 'Australia'], ['IndianOcean', 'Antarctica'], ['IndianOcean', 'SouthAsia'],
  ['IndianOcean', 'Arabia'], ['IndianOcean', 'EastAfrica'],
  ['NorthAmerica', 'SouthAmerica'],
  ['Scandinavia', 'Europe'], ['Scandinavia', 'NorthAsia'],
  ['Europe', 'NorthAsia'], ['Europe', 'Arabia'],
  ['NorthAsia', 'Arabia'], ['NorthAsia', 'SouthAsia'],
  ['SouthAsia', 'Arabia'],
  ['Arabia', 'WestAfrica'], ['Arabia', 'EastAfrica'],
  ['WestAfrica', 'EastAfrica'],
];

export const ADJ: Record<AreaId, AreaId[]> = Object.fromEntries(
  (Object.keys(AREAS) as AreaId[]).map((a) => [a, [] as AreaId[]]),
) as Record<AreaId, AreaId[]>;
for (const [a, b] of EDGES) { ADJ[a].push(b); ADJ[b].push(a); }

export const AREA_IDS = Object.keys(AREAS) as AreaId[];
export const isArea = (x: string): x is AreaId => x in AREAS;

/** Areas reachable in up to `steps` moves (excluding origin). */
export function within(from: AreaId, steps: number): Set<AreaId> {
  const seen = new Set<AreaId>([from]);
  let frontier: AreaId[] = [from];
  for (let i = 0; i < steps; i++) {
    const next: AreaId[] = [];
    for (const a of frontier) for (const b of ADJ[a]) if (!seen.has(b)) { seen.add(b); next.push(b); }
    frontier = next;
  }
  seen.delete(from);
  return seen;
}
