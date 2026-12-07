import type { RelayNode } from './types';

/** Full bounded daily snapshot, newest first for old clients. */
export function publicTreeNodes(nodes: readonly RelayNode[]): RelayNode[] {
  return [...nodes].reverse();
}
export type TreeRow = { node: RelayNode; number: number; parentNumber: number | null; level: number; highlighted: boolean; childCount: number };
/** Parent-before-child order, with stable branch numbers and one deepest chain. */
export function relayTree(nodes: readonly RelayNode[]): TreeRow[] {
  const chronological = [...nodes].reverse(); // public snapshot is newest-first; insertion order is immutable
  const byId = new Map(chronological.map(n => [n.id,n]));
  const numbers = new Map(chronological.map((n,i) => [n.id,i]));
  const children = new Map<string,RelayNode[]>();
  for (const n of chronological) {
    if (!n.parentId || !byId.has(n.parentId)) continue;
    const list = children.get(n.parentId) ?? [];
    list.push(n); children.set(n.parentId,list);
  }
  const deepest = chronological.reduce<RelayNode | undefined>((best,n) => !best || n.depth >= best.depth ? n : best,undefined);
  const highlighted = new Set<string>();
  for (let n = deepest; n && !highlighted.has(n.id); n = n.parentId ? byId.get(n.parentId) : undefined) highlighted.add(n.id);
  const rows: TreeRow[] = [], visited = new Set<string>();
  function walk(node: RelayNode, level: number) {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const descendants = children.get(node.id) ?? [];
    rows.push({node,number:numbers.get(node.id)!,parentNumber:node.parentId ? numbers.get(node.parentId) ?? null : null,level,highlighted:highlighted.has(node.id),childCount:descendants.length});
    for (const child of descendants) walk(child,level+1);
  }
  for (const n of chronological) if (!n.parentId || !byId.has(n.parentId)) walk(n,0);
  for (const n of chronological) walk(n,0); // defensive: no infinite loops if bad data
  return rows;
}
export function shareRelay(input: { day:string;theme?:string;postId:string;handoffs:number;maxDepth:number;depth:number;effect:string;cells?:number;turns?:number;optimal?:number;practice?:boolean }): string {
  const lines = [`🚂 RELAYSHIFT · ${input.day}${input.theme ? ` · ${input.theme}` : ''}`,`${input.effect.toUpperCase()} · depth ${input.depth}`,`${input.handoffs} community handoffs · deepest chain ${input.maxDepth}`];
  if (input.cells !== undefined && input.turns !== undefined) {
    lines.push(`${input.practice ? 'Practice' : 'Official delivery'}: ${input.cells} cells · ${input.turns} turns${input.turns === input.optimal ? ' · PERFECT TURNS' : ''}`);
  }
  if (/^t3_[a-z0-9]+$/i.test(input.postId)) lines.push(`Play on Reddit: https://www.reddit.com/comments/${input.postId.slice(3)}/`);
  return lines.join('\n');
}
