import { useState } from 'react';
import { shareHandoff, type HandoffReceipt } from '../shared/network';

export function ContributionCard({receipt,theme,childrenCount,fresh,disabled,onView}:{receipt:HandoffReceipt;theme:string;childrenCount:number;fresh:boolean;disabled:boolean;onView:()=>void}) {
  const [copyStatus,setCopyStatus]=useState('');
  const [showText,setShowText]=useState(false);
  const invite=shareHandoff(receipt,theme);
  async function copy(){
    try{await navigator.clipboard.writeText(invite);setCopyStatus('Invitation copied.');}
    catch{setShowText(true);setCopyStatus('Clipboard unavailable. Select and copy the text below.');}
  }
  return <section className={`rs-win rs-handoff-receipt rs-contribution ${fresh?'rs-contribution-fresh':''}`} aria-label="Confirmed handoff">
    <span className="rs-handoff-eyebrow">OFFICIAL HANDOFF · SAVED · {receipt.day}</span>
    <h3>{fresh?'You extended the railway!':'Your railway contribution'}</h3>
    <p className="rs-ticket-world">{theme} · {receipt.effect==='detour'?'Detour':'Switch'}</p>
    <div className="rs-handoff-track" aria-label={`Station ${receipt.parentNumber} to station ${receipt.childNumber}`}><span>#{receipt.parentNumber}</span><i aria-hidden="true"/><span>#{receipt.childNumber}</span></div>
    <div className="rs-ticket-stats"><div><strong>{receipt.depth}</strong><small>Station depth</small></div><div><strong>{receipt.minCells}</strong><small>New route · min. cells</small></div><div><strong>{receipt.minTurns}</strong><small>New route · optimal turns</small></div></div>
    {receipt.effect==='switch'&&<p>{receipt.minJunctions} required junctions in the new puzzle.</p>}
    <p>{childrenCount===0?'Your station is ready for the next Redditor.':`${childrenCount} direct ${childrenCount===1?'handoff continues':'handoffs continue'} your station.`} Practice is unlocked.</p>
    <div className="rs-actions"><button type="button" className="rs-primary" disabled={disabled} onClick={()=>void copy()}>Copy relay invitation</button><button type="button" className="rs-secondary" disabled={disabled} onClick={onView}>View railway</button></div>
    <button type="button" className="rs-text-button" aria-expanded={showText} onClick={()=>setShowText(v=>!v)}>{showText?'Hide share text':'Preview share text'}</button>
    <p className="rs-muted" role="status">{copyStatus}</p>
    {showText&&<textarea className="rs-invite-text" readOnly aria-label="Relay invitation text" value={invite} rows={6} onFocus={e=>e.currentTarget.select()}/>}
  </section>;
}
