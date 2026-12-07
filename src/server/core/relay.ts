import {
  boardFromOrientations,
  createBoard,
  findRoute,
  getUtcDay,
  hashString,
} from '../../shared/game';

import { analyzePuzzle, qualifiedSeed, type PuzzleQuality } from '../../shared/quality';

// Only deterministic puzzle quality is cached; progress and Redis snapshots are never cached.
const qualityCache = new Map<string, PuzzleQuality>();
function qualityFor(seed: string, effect: RelayNode['effect'], board?: ReturnType<typeof createBoard>['tiles']): PuzzleQuality {
  const key = JSON.stringify([seed,effect]);
  let value = qualityCache.get(key);
  if (value) { qualityCache.delete(key); }
  else { value = analyzePuzzle(board ?? createBoard(seed,effect).tiles); }
  qualityCache.set(key,value);
  if (qualityCache.size > 128) { const oldest = qualityCache.keys().next().value; if (oldest !== undefined) qualityCache.delete(oldest); }
  return {...value};
}
import { recentDays, summarizeHistory, type DailyEntry, type DailyHistory } from '../../shared/daily';
import { publicTreeNodes } from '../../shared/tree';
import type { PlayerProgress, PublicRelayState, RelayDay, RelayNode } from '../../shared/types';

export class RelayError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

type Transaction = {
  multi(): Promise<unknown>;
  set(key: string, value: string): Promise<unknown>;
  exec(): Promise<unknown>;
  unwatch(): Promise<unknown>;
  discard(): Promise<unknown>;
};
export type RelayRedis = {
  get(key: string): Promise<string | null | undefined>;
  watch(key: string): Promise<Transaction>;
};

const MAX_NODES_PER_DAY = 400;
const RETRIES = 20;
const validPostId = (postId: string) => /^t3_[A-Za-z0-9]+$/.test(postId);
const validNodeId = (nodeId: string) => /^[A-Za-z0-9-]{1,40}$/.test(nodeId);
export function keyFor(postId: string, day: string): string {
  if (!validPostId(postId)) throw new RelayError(400, 'Invalid Reddit post context');
  return `rs:2:${postId}:${day}`;
}
export function anonymousTag(userId: string): string {
  return `Redditor ${hashString(userId).toString(16).padStart(8, '0').slice(0, 8).toUpperCase()}`;
}
export function freshDay(postId: string, day: string): RelayDay {
  const base = `root:${postId}:${day}`;
  // Keep the current and historical root seeds unchanged across deployment.
  const seed = day >= '2026-11-20' ? qualifiedSeed(base, 'root') : base;
  return {
    version: 2,
    postId,
    day,
    nodes: [{ id: 'root', parentId: null, effect: 'root', seed, depth: 0, author: 'Daily seed', createdAt: `${day}T00:00:00.000Z` }],
    progress: {},
  };
}
async function load(redis: RelayRedis, postId: string, day: string): Promise<RelayDay> {
  const stored = await redis.get(keyFor(postId, day));
  if (!stored) return freshDay(postId, day);
  return parseStored(stored, postId, day);
}
function parseStored(stored: string, postId: string, day: string): RelayDay {
  const state = JSON.parse(stored) as RelayDay;
  if (state.version !== 2 || state.day !== day || state.postId !== postId || !Array.isArray(state.nodes)) {
    throw new RelayError(500, 'Invalid saved relay data');
  }
  return state;
}

/** CAS on a single day's state: completion, child creation and progress update commit together. */
async function changeDay<T>(redis: RelayRedis, postId: string, day: string, mutate: (state: RelayDay) => { result: T; dirty: boolean }): Promise<T> {
  const key = keyFor(postId, day);
  for (let i = 0; i < RETRIES; i++) {
    const txn = await redis.watch(key);
    let inMulti = false;
    try {
      const state = await load(redis, postId, day); // read AFTER WATCH
      const { result, dirty } = mutate(state);
      if (!dirty) {
        await txn.unwatch();
        return result;
      }
      await txn.multi();
      inMulti = true;
      await txn.set(key, JSON.stringify(state));
      const reply = await txn.exec();
      inMulti = false;
      // A watched-key conflict aborts the transaction. Retry against current data.
      if (reply === null || reply === undefined) continue;
      return result;
    } catch (error) {
      try { if (inMulti) await txn.discard(); else await txn.unwatch(); } catch { /* best effort */ }
      throw error;
    }
  }
  throw new RelayError(409, 'Many players updated this relay simultaneously; please retry');
}

export async function readRelay(redis: RelayRedis, postId: string, userId: string | undefined, requestedNode?: string, requestedDay?: string): Promise<PublicRelayState> {
  const today = getUtcDay();
  const day = requestedDay ?? today;
  if (!recentDays(today).includes(day)) throw new RelayError(400, 'Archive day outside the last 14 UTC days');
  const archived = day !== today;
  const raw = await redis.get(keyFor(postId,day));
  if (archived && !raw) throw new RelayError(404, 'No saved relay for this day');
  const state = raw ? parseStored(raw,postId,day) : freshDay(postId,day);
  const progress = !archived && userId ? state.progress[userId] ?? null : null;
  const chosen = requestedNode && validNodeId(requestedNode)
    ? state.nodes.find((n) => n.id === requestedNode)
    : undefined;
  const current = chosen ?? (progress
    ? state.nodes.find((n) => n.id === (progress.childId ?? progress.nodeId))
    : [...state.nodes].reverse().find((n) => n.author !== anonymousTag(userId ?? '')))
    ?? state.nodes[0]!;
  const board = createBoard(current.seed, current.effect).tiles;
  const parent = state.nodes.find(n => n.id === current.parentId);
  return {
    day,
    postId,
    challenge: current,
    board,
    quality: qualityFor(current.seed,current.effect,board),
    parentQuality: parent ? qualityFor(parent.seed,parent.effect) : null,
    progress,
    nodes: publicTreeNodes(state.nodes),
    handoffs: state.nodes.length - 1,
    maxDepth: Math.max(...state.nodes.map((n) => n.depth)),
    canSubmit: !archived && !!userId && !progress,
  };
}

/** Read only: use existing atomic day records, never a fabricated or separate counter. */
export async function readDailyHistory(redis: RelayRedis, postId: string, userId: string | undefined): Promise<DailyHistory> {
  const today = getUtcDay();
  const entries: DailyEntry[] = [];
  const days = recentDays(today);
  // Small bounded batches, no writes and no cached per-user information.
  for (let offset=0; offset<days.length; offset+=4) {
    const batch=days.slice(offset,offset+4);
    const rows=await Promise.all(batch.map(async day=>({day,raw:await redis.get(keyFor(postId,day))})));
    for(const {day,raw} of rows) {
    if (!raw) continue;
    const state = JSON.parse(raw) as RelayDay;
    if(state.version!==2 || state.day!==day || state.postId!==postId || !Array.isArray(state.nodes)) throw new RelayError(500,'Invalid saved relay data');
    const progress = userId ? state.progress[userId] : undefined;
    const child = progress?.status==='passed' ? state.nodes.find(n=>n.id===progress.childId) : undefined;
    entries.push({day,handoffs:state.nodes.length-1,maxDepth:Math.max(0,...state.nodes.map(n=>n.depth)),contributed:!!child,myDepth:child?.depth??0});
  }
  }
  return summarizeHistory(today,entries,!!userId);
}

export async function completeRelay(redis: RelayRedis, postId: string, userId: string, payload: unknown): Promise<PlayerProgress> {
  if (!userId || !/^t2_[A-Za-z0-9]+$/.test(userId)) throw new RelayError(401, 'Sign in to Reddit to complete a relay');
  if (!payload || typeof payload !== 'object') throw new RelayError(400, 'Invalid completion');
  const { day, challengeId, orientations } = payload as { day?: unknown; challengeId?: unknown; orientations?: unknown };
  const today = getUtcDay();
  if (day !== today) throw new RelayError(409, 'New daily challenge available. Refresh to play.');
  if (typeof challengeId !== 'string' || !validNodeId(challengeId)) throw new RelayError(400, 'Invalid challenge ID');
  return changeDay(redis, postId, today, (state) => {
    const existing = state.progress[userId];
    if (existing) {
      if (existing.nodeId === challengeId) return { result: existing, dirty: false };
      throw new RelayError(409, 'You have already completed your official daily relay');
    }
    const node = state.nodes.find((n) => n.id === challengeId);
    if (!node) throw new RelayError(404, 'Challenge no longer exists');
    const board = boardFromOrientations(node.seed, node.effect, orientations);
    if (!board || !findRoute(board)) throw new RelayError(422, 'The route does not connect the stations');
    const result: PlayerProgress = { nodeId: node.id, status: 'solved' };
    state.progress[userId] = result;
    return { result, dirty: true };
  });
}

export async function handoffRelay(redis: RelayRedis, postId: string, userId: string, payload: unknown): Promise<RelayNode> {
  if (!userId || !/^t2_[A-Za-z0-9]+$/.test(userId)) throw new RelayError(401, 'Sign in to Reddit to create a handoff');
  if (!payload || typeof payload !== 'object') throw new RelayError(400, 'Invalid handoff');
  const { day, choice } = payload as { day?: unknown; choice?: unknown };
  const today = getUtcDay();
  if (day !== today) throw new RelayError(409, 'New daily challenge available. Refresh to play.');
  if (choice !== 'detour' && choice !== 'switch') throw new RelayError(400, 'Invalid twist selection');
  return changeDay(redis, postId, today, (state) => {
    const progress = state.progress[userId];
    if (!progress) throw new RelayError(409, 'Solve a puzzle before creating a handoff');
    if (progress.childId) {
      const found = state.nodes.find((n) => n.id === progress.childId);
      if (found) return { result: found, dirty: false }; // idempotent replay
    }
    if (state.nodes.length >= MAX_NODES_PER_DAY) throw new RelayError(409, 'Today’s relay is full. Return tomorrow.');
    const parent = state.nodes.find((n) => n.id === progress.nodeId);
    if (!parent) throw new RelayError(404, 'Missing parent challenge');
    const signature = `${today}:${parent.id}:${userId}:${choice}`;
    const id = `r-${hashString(signature).toString(16)}-${hashString(signature + ':2').toString(16)}`;
    if (state.nodes.some((n) => n.id === id)) throw new RelayError(409, 'Handoff ID collision');
    const parentCells = analyzePuzzle(createBoard(parent.seed, parent.effect).tiles).minCells;
    const seed = qualifiedSeed(`g1:${postId}:${today}:${id}:${choice}`, choice, parentCells);
    const child: RelayNode = {
      id, parentId: parent.id, effect: choice,
      seed, depth: parent.depth + 1,
      author: anonymousTag(userId), createdAt: new Date().toISOString(),
    };
    // Prove the intended path is possible before publishing it.
    const candidate = createBoard(child.seed, child.effect);
    const solved = candidate.tiles.map((t) => ({ ...t, rotation: 0 }));
    if (!findRoute(solved)) throw new RelayError(500, 'Generated child could not be solved');
    state.nodes.push(child);
    progress.status = 'passed';
    progress.childId = child.id;
    return { result: child, dirty: true };
  });
}
