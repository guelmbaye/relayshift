import type { PublicRelayState } from './types';
import { relayTree } from './tree';
import { confirmedHandoff, type HandoffReceipt } from './network';

/** IDs and numbering come exclusively from the saved snapshot. */
export function myStation(state: PublicRelayState | null, today: string) {
  const progress=state?.progress;
  if(!state || state.day!==today || progress?.status!=='passed' || !progress.childId)return null;
  const rows=relayTree(state.nodes);
  const station=rows.find(r=>r.node.id===progress.childId);
  const parent=rows.find(r=>r.node.id===progress.nodeId);
  if(!station || !parent || station.node.parentId!==parent.node.id || station.node.depth!==parent.node.depth+1 || (station.node.effect!=='detour'&&station.node.effect!=='switch'))return null;
  const next=rows.filter(r=>r.node.parentId===station.node.id && r.node.depth===station.node.depth+1);
  return {station,parent,next};
}
export function recoverContribution(state:PublicRelayState,today:string):HandoffReceipt|null {
  const own=myStation(state,today);
  return own && state.challenge.id===own.station.node.id ? confirmedHandoff(state,own.station.node.id,today) : null;
}
/** Recommend an existing terminal branch; no synthetic node, no score. */
export function frontierStation(state:PublicRelayState|null,today:string) {
  if(!state || state.day!==today || !state.canSubmit || state.progress || state.nodes.length<2)return null;
  return relayTree(state.nodes).filter(r=>r.childCount===0&&r.node.parentId!==null).sort((a,b)=>b.node.depth-a.node.depth||a.number-b.number)[0]??null;
}
