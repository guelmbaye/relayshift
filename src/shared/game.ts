/** RELAYSHIFT: deterministic, side-effect-free puzzle rules. */
export const SIZE = 5;
export const TILE_COUNT = SIZE * SIZE;
export const START = 10;
export const GOAL = 14;
export type Effect = 'root' | 'detour' | 'switch';
export type Choice = Exclude<Effect, 'root'>;
export type Direction = 0 | 1 | 2 | 3;
export type Tile = { ports: Direction[]; rotation: number; locked: boolean };
export type Board = { tiles: Tile[]; authoredPath: number[] };

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const opposite = (dir: number): Direction => ((dir + 2) % 4) as Direction;

export function hashString(input: string): number {
  let value = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    value = Math.imul(value ^ input.charCodeAt(i), 16777619) >>> 0;
  }
  return value >>> 0;
}

function random(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let intermediate = value;
    intermediate = Math.imul(intermediate ^ (intermediate >>> 15), intermediate | 1);
    intermediate ^= intermediate + Math.imul(intermediate ^ (intermediate >>> 7), intermediate | 61);
    return ((intermediate ^ (intermediate >>> 14)) >>> 0) / 4294967296;
  };
}

function neighbor(index: number, direction: number): number {
  const x = index % SIZE;
  const y = Math.floor(index / SIZE);
  const dx = DX[direction];
  const dy = DY[direction];
  if (dx === undefined || dy === undefined) return -1;
  const nextX = x + dx;
  const nextY = y + dy;
  return nextX >= 0 && nextX < SIZE && nextY >= 0 && nextY < SIZE
    ? nextY * SIZE + nextX
    : -1;
}

function directionOf(from: number, to: number): Direction {
  for (let d = 0; d < 4; d++) {
    if (neighbor(from, d) === to) return d as Direction;
  }
  throw new Error('Path contains non-adjacent tiles');
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function authoredRoute(rng: () => number, min: number, max: number): number[] {
  let best: number[] | null = null;
  for (let attempt = 0; attempt < 250; attempt++) {
    const path = [10, 11];
    const visited = new Set(path);
    function walk(at: number): boolean {
      if (at === 13) return true;
      const candidates = shuffle([0, 1, 2, 3], rng)
        .map((d) => neighbor(at, d))
        .filter((p) => p >= 0 && !visited.has(p) && p !== GOAL && p !== START && (p % 5 !== 0 && p % 5 !== 4 || p === 13));
      // Consume RNG in a fixed order, never inside a sort comparator.
      const ranked = candidates.map((index) => ({
        index,
        rank: Math.abs((index % 5) - 3) + Math.abs(Math.floor(index / 5) - 2) + (rng() - 0.5) * 5,
      }));
      ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
      candidates.splice(0, candidates.length, ...ranked.map((entry) => entry.index));
      for (const next of candidates) {
        if (path.length >= max - 1) continue;
        visited.add(next);
        path.push(next);
        if (walk(next)) return true;
        path.pop();
        visited.delete(next);
      }
      return false;
    }
    if (walk(11)) {
      path.push(GOAL);
      if (path.length >= min && path.length <= max) return path;
      if (!best || Math.abs(path.length - min) < Math.abs(best.length - min)) best = [...path];
    }
  }
  if (best && best.length >= min) return best;
  if (min >= 11) {
    return rng() < 0.5
      ? [10, 11, 6, 1, 2, 3, 8, 7, 12, 13, 14]
      : [10, 11, 16, 21, 22, 23, 18, 17, 12, 13, 14];
  }
  return best ?? [10, 11, 12, 13, 14];
}

export function portsAt(tile: Tile): Direction[] {
  return tile.ports.map((p) => ((p + tile.rotation) % 4) as Direction);
}

/** Returns an actual connected route, or null. Not an authored-path shortcut. */
export function findRoute(tiles: Tile[]): number[] | null {
  if (tiles.length !== TILE_COUNT) return null;
  const seen = new Set([START]);
  const previous: Record<number, number> = {};
  const queue = [START];
  while (queue.length) {
    const index = queue.shift()!;
    if (index === GOAL) {
      const route = [GOAL];
      while (route[route.length - 1] !== START) route.push(previous[route[route.length - 1]!]!);
      return route.reverse();
    }
    for (const dir of portsAt(tiles[index]!)) {
      const next = neighbor(index, dir);
      if (next < 0 || seen.has(next)) continue;
      if (!portsAt(tiles[next]!).includes(opposite(dir))) continue;
      seen.add(next);
      previous[next] = index;
      queue.push(next);
    }
  }
  return null;
}

export function createBoard(seed: string, effect: Effect = 'root', attempt = 0): Board {
  const rng = random(hashString(seed));
  const [min, max] = effect === 'detour' ? [11, 19] : [8, 15];
  const authoredPath = authoredRoute(rng, min, max);
  const pathSet = new Set(authoredPath);
  const shapes: Direction[][] = [[0, 2], [0, 1], [0, 1, 2]];
  const tiles: Tile[] = Array.from({ length: TILE_COUNT }, () => ({
    ports: [...shapes[Math.floor(rng() * shapes.length)]!],
    rotation: Math.floor(rng() * 4),
    locked: false,
  }));
  for (let i = 0; i < authoredPath.length; i++) {
    const index = authoredPath[i]!;
    if (index === START) {
      tiles[index] = { ports: [1], rotation: 0, locked: true };
      continue;
    }
    if (index === GOAL) {
      tiles[index] = { ports: [3], rotation: 0, locked: true };
      continue;
    }
    const pathPorts = [directionOf(index, authoredPath[i - 1]!), directionOf(index, authoredPath[i + 1]!)];
    if (effect === 'switch' && (i <= 2 || rng() < 0.5)) {
      const choices = shuffle(([0, 1, 2, 3] as Direction[]).filter((p) => !pathPorts.includes(p)), rng);
      pathPorts.push(choices[0]!);
    }
    tiles[index] = { ports: pathPorts, rotation: Math.floor(rng() * 4), locked: false };
  }
  let scrambled = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    if (!tiles[i]!.locked) {
      tiles[i]!.rotation = Math.floor(rng() * 4);
      if (pathSet.has(i) && tiles[i]!.rotation !== 0) scrambled++;
    }
  }
  if (scrambled < 4) {
    for (const i of authoredPath.slice(1, -1).slice(0, 5)) {
      tiles[i]!.rotation = ((tiles[i]!.rotation + 1) % 4) || 1;
    }
  }
  // A generated board should not already be solved by accident.
  if (findRoute(tiles)) {
    for (const i of authoredPath.slice(1, -1)) {
      tiles[i]!.rotation = (tiles[i]!.rotation + 1) % 4;
      if (!findRoute(tiles)) break;
    }
  }
  if (findRoute(tiles)) {
    if (attempt >= 12) throw new Error('Could not generate an unsolved puzzle');
    return createBoard(`${seed}|retry:${attempt}`, effect, attempt + 1);
  }
  return { tiles, authoredPath };
}

/** Rotations are tile orientations relative to the authored base ports, not a move counter. */
export function boardFromOrientations(seed: string, effect: Effect, orientations: unknown): Tile[] | null {
  if (!Array.isArray(orientations) || orientations.length !== TILE_COUNT) return null;
  if (!orientations.every((n) => Number.isInteger(n) && n >= 0 && n <= 3)) return null;
  const board = createBoard(seed, effect).tiles;
  for (let i = 0; i < TILE_COUNT; i++) {
    if (board[i]!.locked && orientations[i] !== board[i]!.rotation) return null;
    board[i]!.rotation = orientations[i];
  }
  return board;
}

export function getUtcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Live flow uses only reciprocal connections from the immutable start station. */
export function reachableRails(tiles: readonly Tile[]): number[] {
  if (tiles.length !== TILE_COUNT) return [];
  const seen = new Set<number>([START]);
  const queue = [START];
  while (queue.length) {
    const index = queue.shift()!;
    for (const dir of portsAt(tiles[index]!)) {
      const next = neighbor(index, dir);
      if (next < 0 || seen.has(next) || !portsAt(tiles[next]!).includes(opposite(dir))) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return [...seen];
}

/** UI mode only. The server remains authoritative for official actions. */
export function relayRunMode(canSubmit: boolean, status: 'solved' | 'passed' | undefined, sameNode: boolean, practice: boolean): 'official' | 'pending' | 'practice' {
  if (status === 'solved' && sameNode) return 'pending';
  return canSubmit && !status && !practice ? 'official' : 'practice';
}
