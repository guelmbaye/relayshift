import { useEffect, useState } from 'react';
import type { PublicRelayState } from '../shared/types';
import { RailwayNetwork } from './RailwayNetwork';
import { relayTree } from '../shared/tree';

export function CommunityTree({state,disabled,onSelect,archived=false,newId}: {archived?:boolean;newId?:string | undefined;state:PublicRelayState|null;disabled:boolean;onSelect:(id:string)=>void}) {
  const [longestOnly,setLongestOnly] = useState(false);
  const [listView,setListView]=useState(false);
  useEffect(()=>{if(newId){setListView(false);setLongestOnly(false);}},[newId]);
  const rows = relayTree(state?.nodes ?? []);
  const current = rows.find(r => r.node.id === state?.challenge.id);
  const visible = longestOnly ? rows.filter(r=>r.highlighted) : rows;
  const byId = new Map(rows.map(r=>[r.node.id,r]));
  const lineage = [];
  const seen = new Set<string>();
  for(let cursor=current;cursor&&!seen.has(cursor.node.id);cursor=cursor.node.parentId?byId.get(cursor.node.parentId):undefined){lineage.unshift(cursor);seen.add(cursor.node.id);}
  const trail = lineage.length>5 ? [lineage[0]!,null,...lineage.slice(-3)] : lineage;
  return <div className="rs-living-tree">
    <div className="rs-tree-heading"><h3>Living Railway Network</h3><span>{rows.length} challenges</span></div>
    <div className="rs-tree-filters" aria-label="Relay map filter"><button type="button" aria-pressed={!longestOnly} onClick={()=>setLongestOnly(false)}>All branches</button><button type="button" aria-pressed={longestOnly} onClick={()=>setLongestOnly(true)}>Longest chain</button></div>
    <div className="rs-tree-filters rs-network-toggle" aria-label="Network view"><button type="button" aria-pressed={!listView} onClick={()=>setListView(false)}>Railway map</button><button type="button" aria-pressed={listView} onClick={()=>setListView(true)}>Branch list</button></div>
    <p className="rs-tree-legend"><span>◆</span> Longest chain in green · Select a station to play its challenge.</p>
    {current && <p className="rs-tree-current">Playing #{current.number} · depth {current.node.depth}{longestOnly && !current.highlighted && <button type="button" onClick={()=>setLongestOnly(false)}>Show current branch</button>}</p>}
    {trail.length>0 && <div className="rs-lineage" aria-label="Selected challenge ancestry">{trail.map((r,i)=><span key={r?.node.id??'ellipsis'}>{i>0&&<b aria-hidden="true">→</b>}{r?<button type="button" disabled={disabled} aria-pressed={r.node.id===state?.challenge.id} onClick={()=>onSelect(r.node.id)}>{r.node.effect==='root'?'ROOT':`#${r.number} ${r.node.effect==='detour'?'D':'S'}`}</button>:<span>…</span>}</span>)}</div>}
    {!listView && rows.length>0 && <RailwayNetwork rows={visible} selectedId={state?.challenge.id} newId={newId} disabled={disabled} onSelect={onSelect}/>}
    {listView && <ul className="rs-tree rs-graph" aria-label="Community challenge ancestry">{visible.map(row=>{
      const {node,number,parentNumber,level,highlighted,childCount}=row;
      const selected=state?.challenge.id===node.id;
      return <li key={node.id} style={{paddingInlineStart:Math.min(level,3)*12}} className={highlighted?'rs-chain-row':''}>
        <div className="rs-edge" aria-hidden="true">{node.parentId?'└─':'●'}</div>
        <button type="button" aria-pressed={selected} className={`${selected?'rs-selected ':''}rs-graph-node rs-effect-${node.effect}`} onClick={()=>onSelect(node.id)} disabled={disabled}>
          <span className="rs-node-main"><strong>{highlighted?'◆ ':''}#{number} · {node.effect==='root'?'Daily root':node.effect==='detour'?'↝ Detour':'⤨ Switch'}</strong><small>{parentNumber===null?'Start of relay':`From #${parentNumber}`} · depth {node.depth}</small></span>
          <span className="rs-node-meta"><small>{node.author}</small><small>{childCount} {childCount===1?'child':'children'}</small></span>
        </button>
      </li>;
    })}</ul>}
    {!rows.length && <p className="rs-muted">Loading the relay map…</p>}
    {rows.length===1 && <p className="rs-tree-invite">{archived ? 'Archived daily root. Explore this puzzle in practice mode.' : 'First delivery? Send the next Redditor a challenge.'}</p>}
  </div>;
}
