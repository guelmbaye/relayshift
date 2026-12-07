import type { PublicRelayState } from './types';
import type { TreeRow } from './tree';

export type Station = { row: TreeRow; x: number; y: number };
export type RailwayEdge = { parent: Station; child: Station; highlighted: boolean };
export type Network = { stations: Station[]; edges: RailwayEdge[]; width: number; height: number };
// Rows are filtered by the caller. Missing parents are never replaced by invented edges.
export function railwayNetwork(rows: readonly TreeRow[]): Network {
  const unique = new Map<string,TreeRow>();
  for (const row of rows) if (!unique.has(row.node.id)) unique.set(row.node.id,row);
  const children = new Map<string,TreeRow[]>();
  for (const row of unique.values()) {
    const p = row.node.parentId;
    if (!p || p === row.node.id || !unique.has(p)) continue;
    const list = children.get(p) ?? []; list.push(row); children.set(p,list);
  }
  let lane = 0, lastDepth = 0;
  const stations: Station[] = [], byId = new Map<string,Station>();
  const visit = (row: TreeRow, depth: number, column: number) => {
    if (byId.has(row.node.id)) return;
    const station = {row,x:72+column*136,y:31+depth*76};
    byId.set(row.node.id,station); stations.push(station); lastDepth=Math.max(lastDepth,depth);
    let first = true;
    for (const child of children.get(row.node.id) ?? []) {
      if (byId.has(child.node.id)) continue;
      visit(child,depth+1,first?column:lane++); first=false;
    }
  };
  for (const row of unique.values()) if (!row.node.parentId || !unique.has(row.node.parentId)) visit(row,0,lane++);
  for (const row of unique.values()) if (!byId.has(row.node.id)) visit(row,0,lane++);
  const edges: RailwayEdge[] = [];
  for (const child of stations) {
    const parent = child.row.node.parentId ? byId.get(child.row.node.parentId) : undefined;
    // Defensive against malformed cyclic snapshots: only forward real parent links.
    if (parent && child.y===parent.y+76) edges.push({parent,child,highlighted:parent.row.highlighted&&child.row.highlighted});
  }
  return {stations,edges,width:Math.max(240,lane*136+8),height:Math.max(76,lastDepth*76+65)};
}
export type HandoffReceipt = { day:string; postId:string; childId:string; parentId:string; childNumber:number; parentNumber:number; depth:number; effect:'detour'|'switch'; minCells:number; minTurns:number; minJunctions:number; handoffs:number };
/** A celebration requires a read-back of the committed record for this account and day. */
export function confirmedHandoff(state:PublicRelayState, requestedId:string, expectedDay:string):HandoffReceipt|null {
  const {progress,challenge,nodes,quality}=state;
  if(state.day!==expectedDay || progress?.status!=='passed' || progress.childId!==requestedId || challenge.id!==requestedId || !challenge.parentId || progress.nodeId!==challenge.parentId || (challenge.effect!=='detour'&&challenge.effect!=='switch') || !quality) return null;
  const ordered=[...nodes].reverse();
  const childNumber=ordered.findIndex(n=>n.id===requestedId&&n.parentId===challenge.parentId&&n.effect===challenge.effect&&n.depth===challenge.depth);
  const parentNumber=ordered.findIndex(n=>n.id===challenge.parentId&&n.depth+1===challenge.depth);
  if(childNumber<0||parentNumber<0||parentNumber>=childNumber) return null;
  return {day:state.day,postId:state.postId,childId:challenge.id,parentId:challenge.parentId,childNumber,parentNumber,depth:challenge.depth,effect:challenge.effect,minCells:quality.minCells,minTurns:quality.minTurns,minJunctions:quality.minJunctions,handoffs:state.handoffs};
}
export function shareHandoff(receipt:HandoffReceipt, theme:string):string {
  const type=receipt.effect==='detour'?'Detour':'Switch';
  const lines=[`🚂 RELAYSHIFT · ${receipt.day} · ${theme}`,`I extended the railway: #${receipt.parentNumber} → #${receipt.childNumber} (${type}, depth ${receipt.depth})`,`New challenge: ${receipt.minCells} min. route cells · ${receipt.minTurns} optimal turns${receipt.effect==='switch'?` · ${receipt.minJunctions} required junctions`:''}`,`Can you continue branch #${receipt.childNumber}?`];
  if(/^t3_[a-z0-9]+$/i.test(receipt.postId)) lines.push(`Open the game on Reddit and select the dated relay and branch in the railway map: https://www.reddit.com/comments/${receipt.postId.slice(3)}/`);
  return lines.join('\n');
}
