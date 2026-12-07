import { createBoard, hashString, portsAt, START, GOAL, SIZE, TILE_COUNT, type Effect, type Tile } from './game';

export type PuzzleQuality = { minCells: number; minTurns: number; minJunctions: number };
const dx = [0, 1, 0, -1] as const;
const dy = [-1, 0, 1, 0] as const;

/** Exact optima over all simple START -> GOAL paths and legal clockwise rotations.
 * Paths can be simple: deleting a cycle from a connected walk preserves connectivity.
 * For a fixed simple path, each tile's required pair of ports is independent.
 * Metrics are independent optima; they need not be attained by the same solution.
 * 'Cells' includes both locked stations; turns count clockwise clicks, not changed tiles.
 */
export function analyzePuzzle(tiles: Tile[]): PuzzleQuality {
  if (tiles.length !== TILE_COUNT) throw new Error('Invalid board size');
  const masks = tiles.map(t => Array.from({length: t.locked ? 1 : 4}, (_, k) =>
    portsAt({...t, rotation: (t.rotation + k) % 4}).reduce<number>((m, p) => m | (1 << p), 0)));
  const cost = masks.map(list => Array.from({length: 16}, (_, needed) =>
    list.findIndex(mask => (mask & needed) === needed)));
  let minCells = Infinity, minTurns = Infinity, minJunctions = Infinity;
  function walk(at: number, entry: number, visited: number, cells: number, turns: number, junctions: number) {
    const c = cost[at]!;
    if (at === GOAL) {
      const k = c[1 << entry]!;
      if (k >= 0) {
        minCells = Math.min(minCells, cells);
        minTurns = Math.min(minTurns, turns + k);
        minJunctions = Math.min(minJunctions, junctions);
      }
      return;
    }
    for (let d = 0; d < 4; d++) {
      const x = at % SIZE + dx[d]!, y = Math.floor(at / SIZE) + dy[d]!;
      if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) continue;
      const next = y * SIZE + x;
      if (visited & (1 << next)) continue;
      const needed = (1 << d) | (entry < 0 ? 0 : 1 << entry);
      const k = c[needed]!;
      if (k < 0) continue;
      walk(next, (d + 2) % 4, visited | (1 << next), cells + 1, turns + k,
        junctions + (tiles[at]!.ports.length === 3 ? 1 : 0));
    }
  }
  walk(START, -1, 1 << START, 1, 0, 0);
  if (!Number.isFinite(minCells)) throw new Error('Puzzle has no possible route');
  return {minCells, minTurns, minJunctions};
}

/** Detour grows by at least two cells until the advertised 13-cell floor cap.
 * This is a cap on the target, not a maximum on the resulting board.
 * If a parent already has >=13 cells, a strict increase is not promised.
 */
export function detourMinimum(parentCells: number): number {
  return Math.min(13, Math.max(11, parentCells + 2));
}

export function qualifies(q: PuzzleQuality, effect: Effect, parentCells = 0): boolean {
  return q.minTurns >= 4 && q.minTurns <= 18
    && q.minCells >= (effect === 'detour' ? detourMinimum(parentCells) : 7)
    && (effect !== 'switch' || q.minJunctions >= 1);
}

// Verified reserves for the unchanged v0.2.1 generator. Bounded search even
// for high-depth branches; fallback remains deterministic and is rechecked.
const reserves: Record<Effect, readonly number[]> = {
  root: [0,1,2,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,20,21,22,23,24,25],
  detour: [3,24,26,35,112,129,183,209,319,325,369,453,481,513,514,520,569,592,615,815,844,851,861,894],
  switch: [2,7,12,18,19,23,27,29,30,31,35,39,42,45,49,53,55,58,60,61,64,66,67,69],
};

/** Return an immutable seed, not a regenerated parent or a hidden answer. */
export function qualifiedSeed(base: string, effect: Effect, parentCells = 0): string {
  for (let i = 0; i < 96; i++) {
    const seed = `${base}|g1:${i}`;
    try { if (qualifies(analyzePuzzle(createBoard(seed, effect).tiles), effect, parentCells)) return seed; }
    catch { /* skip invalid candidate */ }
  }
  const pool = reserves[effect];
  const offset = hashString(base) % pool.length;
  for (let i = 0; i < pool.length; i++) {
    const seed = `g1-reserve:${effect}:${pool[(offset + i) % pool.length]!}`;
    if (qualifies(analyzePuzzle(createBoard(seed, effect).tiles), effect, parentCells)) return seed;
  }
  throw new Error('No qualified puzzle available');
}
