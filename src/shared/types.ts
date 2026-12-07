import type { Effect, Tile } from './game';
import type { PuzzleQuality } from './quality';

export type RelayNode = {
  id: string;
  parentId: string | null;
  effect: Effect;
  seed: string;
  depth: number;
  author: string;
  createdAt: string;
};
export type PlayerProgress = {
  nodeId: string;
  status: 'solved' | 'passed';
  childId?: string;
};
export type RelayDay = {
  version: 2;
  day: string;
  postId: string;
  nodes: RelayNode[];
  progress: Record<string, PlayerProgress>;
};
export type PublicRelayState = {
  day: string;
  postId: string;
  challenge: RelayNode;
  board: Tile[];
  quality: PuzzleQuality;
  parentQuality: PuzzleQuality | null;
  progress: PlayerProgress | null;
  nodes: RelayNode[];
  handoffs: number;
  maxDepth: number;
  canSubmit: boolean;
};
