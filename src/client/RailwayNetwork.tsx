import { useEffect, useRef } from 'react';
import type { TreeRow } from '../shared/tree';
import { railwayNetwork } from '../shared/network';

export function RailwayNetwork({rows,selectedId,newId,disabled,onSelect}:{rows:TreeRow[];selectedId:string|undefined;newId:string|undefined;disabled:boolean;onSelect:(id:string)=>void}) {
  const map=railwayNetwork(rows);
  const viewport=useRef<HTMLDivElement>(null);
  const selected=map.stations.find(s=>s.row.node.id===selectedId);
  const offset=map.width===240?48:0;
  const sx=selected===undefined?undefined:selected.x+offset, sy=selected?.y;
  useEffect(()=>{
    const el=viewport.current;if(!el||sx===undefined||sy===undefined)return;
    el.scrollLeft=Math.max(0,sx-el.clientWidth/2);
    el.scrollTop=Math.max(0,sy-el.clientHeight/2);
  },[selectedId,sx,sy]);
  return <div className="rs-network-view" role="region" aria-label="Scrollable railway network" tabIndex={0} ref={viewport}>
    <div className="rs-network-canvas" style={{width:map.width,height:map.height}}>
      <svg className="rs-network-lines" width={map.width} height={map.height} viewBox={`0 0 ${map.width} ${map.height}`} aria-hidden="true">
        {[...map.edges].sort((a,b)=>Number(a.highlighted)-Number(b.highlighted)||Number(a.child.row.node.id===newId)-Number(b.child.row.node.id===newId)).map(({parent,child,highlighted})=>{
          const a=parent.x+offset,b=child.x+offset, top=parent.y+22,bottom=child.y-22,mid=(top+bottom)/2;
          const d=`M${a} ${top} V${mid} H${b} V${bottom}`;
          return <g key={child.row.node.id} className={`${highlighted?'rs-network-deep ':''}${child.row.node.id===newId?'rs-network-new-edge':''}`}>
            <path className="rs-network-track-bed" d={d}/><path className="rs-network-track" d={d}/><path className="rs-network-sleepers" d={d}/>
            {child.row.node.id===newId&&<path className="rs-network-build" d={d} pathLength="1"/>}
          </g>;
        })}
      </svg>
      {map.stations.map(({row,x,y})=>{
        const {node,number,highlighted}=row;const label=node.effect==='root'?'Daily root':node.effect==='detour'?'Detour':'Switch';
        return <button key={node.id} type="button" className={`rs-network-station ${highlighted?'rs-network-main ':''}${node.id===newId?'rs-network-new ':''}${node.effect==='switch'?'rs-network-switch':''}`} style={{left:x+offset-62,top:y-22}} aria-label={`Play challenge ${number}, ${label}, depth ${node.depth}`} aria-pressed={node.id===selectedId} disabled={disabled} onClick={()=>onSelect(node.id)}>
          <svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="34" rx="18" ry="4" fill="#071820" opacity=".5"/><rect x="3" y="29" width="34" height="5" rx="2" fill="#b4a28a"/><rect x="8" y="15" width="24" height="15" rx="2" fill="#d4bd98" stroke="#51483d"/><path d="M4 17L20 4 36 17Z" fill="currentColor" stroke="#253b3f" strokeWidth="1.5" strokeLinejoin="round"/><path d="M9 15L20 6 31 15" fill="none" stroke="#fff" opacity=".55"/><rect x="17" y="21" width="6" height="9" rx="1" fill="#34444a"/><rect x="10" y="19" width="5" height="6" rx="1" fill="#ffe6a5" stroke="#6c5b43"/><rect x="25" y="19" width="5" height="6" rx="1" fill="#ffe6a5" stroke="#6c5b43"/></svg>
          <span><strong>#{number} · {label}</strong><small>Depth {node.depth}{node.id===newId?' · NEW':''}</small></span>
        </button>;
      })}
    </div>
  </div>;
}
