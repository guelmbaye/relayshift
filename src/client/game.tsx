import './relayshift.css';
import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { findRoute, portsAt, reachableRails, relayRunMode, type Choice, type Tile } from '../shared/game';
import { TUTORIAL_KEY, tutorialBoard, rotateTutorial, tutorialChild, shouldOfferTutorial } from '../shared/tutorial';
import { DailyPanel } from './DailyPanel';
import { dailyTheme, type DailyHistory } from '../shared/daily';
import { BrandMark, ThemeIcon } from './ThemeIcon';
import type { CSSProperties, KeyboardEvent } from 'react';
import { nextRailFocus, requestFailure } from '../shared/accessibility';
import { CommunityTree } from './CommunityTree';
import { configureSound, playSound, storedSound, unlockSound } from './audio';
import { shareRelay } from '../shared/tree';
import { confirmedHandoff, type HandoffReceipt } from '../shared/network';
import { myStation, recoverContribution, frontierStation } from '../shared/engagement';
import { ContributionCard } from './ContributionCard';
import { analyzePuzzle, detourMinimum } from '../shared/quality';
import type { PlayerProgress, PublicRelayState, RelayNode } from '../shared/types';

async function jsonApi<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  const started = performance.now();
  let status = 0;
  try {
    const response = await fetch(`/api/${path}`, { ...options, signal: controller.signal, headers: { 'content-type': 'application/json', ...options?.headers } });
    status = response.status;
    const body = await response.json().catch(() => { throw new Error(`Invalid server response (${response.status})`); });
    if (!response.ok) throw new Error(body.error || `Server error ${response.status}`);
    return body as T;
  } catch (err) {
    if(controller.signal.aborted) throw new Error('Request timed out.');
    throw err;
  } finally { window.clearTimeout(timer); console.info('[RS perf]', options?.method ?? 'GET', path.split('?')[0], status, Math.round(performance.now()-started), 'ms'); }
}
const endPoints: Record<number, [number, number]> = { 0: [50, 2], 1: [98, 50], 2: [50, 98], 3: [2, 50] };
const directions = ['north', 'east', 'south', 'west'];
const copyBoard = (board: Tile[]) => board.map(t => ({ ...t, ports: [...t.ports] }));

function storedClassic(): boolean { try { return localStorage.getItem('relayshift-visual-mode') === 'classic'; } catch { return false; } }
function railHeading(route: number[], step: number): number {
  const here = route[step];
  const next = route[step + 1];
  const previous = route[step - 1];
  const delta = here === undefined ? 1 : next !== undefined ? next - here : previous !== undefined ? here - previous : 1;
  return delta === -5 ? -90 : delta === 5 ? 90 : delta === -1 ? 180 : 0;
}
// Cosmetic two-port track geometry. Logical ports and train route are unchanged.
function CornerTrack({ports}:{ports:number[]}) {
  const points = [[50,0],[100,50],[50,100],[0,50]] as const;
  const a=points[ports[0]!]!, b=points[ports[1]!]!;
  const u=[(50-a[0])/50,(50-a[1])/50], v=[(b[0]-50)/50,(b[1]-50)/50];
  const p=[50-u[0]!*12,50-u[1]!*12], q=[50+v[0]!*12,50+v[1]!*12];
  const rail=(offset:number)=>{const n=[-u[1]!*offset,u[0]!*offset],m=[-v[1]!*offset,v[0]!*offset];return `M${a[0]+n[0]!} ${a[1]+n[1]!} L${p[0]!+n[0]!} ${p[1]!+n[1]!} Q${50+n[0]!+m[0]!} ${50+n[1]!+m[1]!} ${q[0]!+m[0]!} ${q[1]!+m[1]!} L${b[0]+m[0]!} ${b[1]+m[1]!}`;};
  return <g className="rs-corner-track"><path d={rail(0)} className="rs-track-shadow" strokeWidth="27"/><path d={rail(0)} stroke="#a18464" strokeWidth="30" strokeDasharray="4 7" fill="none" className="rs-curve-sleepers"/>{[-7,7].map(o=><g key={o}><path d={rail(o)} className="rs-metal-dark" strokeWidth="6"/><path d={rail(o)} className="rs-metal" strokeWidth="3.5"/><path d={rail(o)} className="rs-metal-shine" strokeWidth="1"/></g>)}</g>;
}
function jumpTo(id:string) {
  const target=document.getElementById(id);
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'start',behavior:'auto'});
}
function boardKeys(event:KeyboardEvent<HTMLDivElement>) {
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const target=event.target;
  if(!(target instanceof HTMLButtonElement)||!target.hasAttribute('data-rail-index'))return;
  const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-rail-index]:not(:disabled)'));
  const index=Number(target.dataset.railIndex);
  const next=nextRailFocus(index,event.key,buttons.map(b=>Number(b.dataset.railIndex)));
  if(next===null)return;
  event.preventDefault();buttons.find(b=>Number(b.dataset.railIndex)===next)?.focus();
}
function Rail({ tile, index, onRotate, flow, route, disabled }: { tile: Tile; index: number; onRotate: () => void; flow: boolean; route: boolean; disabled: boolean }) {
  const start = index === 10, goal = index === 14;
  const ports=portsAt(tile); const corner=ports.length===2 && Math.abs(ports[0]!-ports[1]!)!==2;
  return <button type="button"
    className={`rs-tile ${start ? 'rs-start' : ''} ${goal ? 'rs-goal' : ''} ${flow ? 'rs-flow' : ''} ${route ? 'rs-connected' : ''}`}
    aria-label={`${start ? 'Start station' : goal ? 'Destination' : 'Rotate rail'} row ${Math.floor(index / 5) + 1}, column ${index % 5 + 1}; ${portsAt(tile).map(d => directions[d]).join(', ')}${flow ? '; connected to start' : ''}`}
    data-rail-index={index} disabled={disabled || tile.locked} onClick={onRotate}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {portsAt(tile).map(dir => { const [x,y] = endPoints[dir]!; return <g key={dir}>
        <line x1="50" y1="50" x2={x} y2={y} className="rs-rail-bed" strokeWidth="19" strokeLinecap="round" />
        <line x1="50" y1="50" x2={x} y2={y} className="rs-rail-line" strokeWidth="10" strokeLinecap="round" />
      </g>; })}
      <circle cx="50" cy="50" r="7" className="rs-rail-hub rs-flat-hub" fill="#142b31" />
      <g className="rs-raised-track">
        {corner ? <CornerTrack ports={ports}/> : <>{ports.map(dir => <g key={dir} transform={`rotate(${dir * 90} 50 50)`}>
          <path d="M50 50V0" className="rs-track-shadow" strokeWidth="26"/>
          {[8,19,30,41].map(y=><rect key={y} x="34" y={y} width="32" height="5" rx="1.7" className="rs-sleeper"/>)}
          <path d="M43 50V0 M57 50V0" className="rs-metal-dark" strokeWidth="6"/>
          <path d="M43 50V0 M57 50V0" className="rs-metal" strokeWidth="3.5"/>
          <path d="M42 49V1 M56 49V1" className="rs-metal-shine" strokeWidth="1"/>
        </g>)}
        {ports.length>=3 && <><circle cx="50" cy="50" r="13" className="rs-junction-ring"/>
        <circle cx="50" cy="50" r="6" className="rs-junction-core"/></>}</>}
      </g>
      {start && <><circle cx="50" cy="50" r="17" fill="#b8ff75"/><path d="M45 40 L60 50 L45 60Z" fill="#203c2a"/></>}
      {goal && <><rect x="32" y="32" width="36" height="36" rx="7" fill="#ff9ab0"/><path d="M42 50l6 6 11-13" stroke="#532c43" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round"/></>}
    </svg>
    {(start || goal) && <span className="rs-station-label">{start ? 'START' : 'FINISH'}</span>}
  </button>;
}

function TrainOverlay({resultRoute,trainStep,trainIndex}:{resultRoute:number[];trainStep:number;trainIndex:number}) {
  return <div className="rs-train-layer" aria-hidden="true"><div className={`rs-train ${trainStep < resultRoute.length - 1 ? 'rs-train-moving' : ''}`} style={{left:`${(trainIndex % 5 + .5)*20}%`,top:`${(Math.floor(trainIndex / 5) + .5)*20}%`}}><svg className="rs-flat-train" viewBox="0 0 40 40"><rect x="5" y="13" width="28" height="19" rx="5" fill="#ffd47a" stroke="#182a38" strokeWidth="2"/><rect x="20" y="6" width="13" height="17" rx="3" fill="#ffd47a" stroke="#182a38" strokeWidth="2"/><rect x="23" y="9" width="7" height="8" rx="1" fill="#254752"/><circle cx="11" cy="32" r="4" fill="#203444" stroke="#fff1ad"/><circle cx="28" cy="32" r="4" fill="#203444" stroke="#fff1ad"/></svg><svg className="rs-raised-train" viewBox="0 0 64 64"><g transform={`rotate(${railHeading(resultRoute,trainStep)} 32 32)`}>
          <ellipse cx="31" cy="35" rx="25" ry="19" fill="#071522" opacity=".55"/>
          <rect x="8" y="20" width="47" height="28" rx="10" fill="#18282e" stroke="#121c26" strokeWidth="2"/>
          <path d="M11 22h38l7 6v12l-7 6H11Z" fill="#be8239" className="rs-livery-side" stroke="#503e2a" strokeWidth="2"/>
          <rect x="10" y="20" width="21" height="25" rx="5" fill="#ffe0a0" className="rs-livery-cab" stroke="#865c2f" strokeWidth="2"/>
          <path d="M13 23h15v4H13Z" fill="#fff4cf" className="rs-livery-highlight"/><rect x="14" y="29" width="13" height="11" rx="3" fill="#274957"/>
          <rect x="31" y="24" width="23" height="18" rx="8" fill="#ffcf72" className="rs-livery-body" stroke="#9c642e" strokeWidth="2"/>
          <path d="M32 27h15" stroke="#fff0bc" className="rs-livery-highlight-line" strokeWidth="3" strokeLinecap="round"/>
          <circle cx="45" cy="33" r="5" fill="#40505a" stroke="#f4c477" strokeWidth="2"/>
          <path d="M53 28v10" stroke="#fff6c9" strokeWidth="3" strokeLinecap="round"/>
          <path d="M12 17h13m-13 34h13m9 -34h13m-13 34h13" stroke="#23323a" strokeWidth="5" strokeLinecap="round"/>
          </g></svg></div></div>;
}

function FirstRelay({onClose}:{onClose:()=>void}) {
  const [board,setBoard]=useState(tutorialBoard);
  const [turns,setTurns]=useState(0);
  const [stage,setStage]=useState<'solve'|'travel'|'twist'|'preview'>('solve');
  const [route,setRoute]=useState<number[]>([]);
  const [step,setStep]=useState(0);
  const [choice,setChoice]=useState<Choice|null>(null);
  const [child,setChild]=useState<Tile[]>([]);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[stage]);
  const flow=new Set(reachableRails(board));
  const ready=flow.has(14);
  useEffect(()=>{
    if(stage!=='travel')return;
    if(step>=route.length-1){playSound('arrive');setStage('twist');return;}
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setStep(route.length-1);return;}
    const timer=window.setTimeout(()=>{setStep(n=>n+1);playSound('roll');},145);
    return ()=>window.clearTimeout(timer);
  },[stage,route,step]);
  function rotate(i:number){
    if(stage!=='solve')return;
    const next=rotateTutorial(board,i); if(next===board)return;
    unlockSound();setBoard(next);setTurns(n=>n+1);
    playSound(findRoute(next)?'ready':reachableRails(next).length>flow.size?'connect':'rotate');
  }
  function deliver(){if(stage!=='solve')return;const path=findRoute(board);if(!path)return;unlockSound();playSound('depart');setRoute(path);setStep(0);setStage('travel');}
  function twist(next:Choice){if(stage!=='twist')return;const example=tutorialChild(next);unlockSound();playSound('twist');setChoice(next);setChild(example);setStage('preview');}
  function restart(){setBoard(tutorialBoard());setTurns(0);setRoute([]);setStep(0);setChoice(null);setChild([]);setStage('solve');}
  const index=stage==='preview'||stage==='twist'?3:stage==='travel'||ready?2:1;
  const childQuality=stage==='preview'&&child.length===25?analyzePuzzle(child):null;
  return <section className="rs-card rs-first-relay" aria-labelledby="rs-lesson-title">
    <div className="rs-lesson-top"><span className="rs-mode rs-mode-practice">TRAINING · NO OFFICIAL STATS</span><button type="button" className="rs-secondary" onClick={onClose}>{stage==='preview'?'Close tutorial':'Skip tutorial →'}</button></div>
    <div className="rs-lesson-steps" aria-label={`Step ${index} of 3`}>
      {['1 · Connect','2 · Deliver','3 · Pass it on'].map((label,i)=><span key={label} aria-current={index===i+1?'step':undefined} className={index===i+1?'rs-lesson-active':index>i+1?'rs-lesson-done':''}>{label}</span>)}
    </div>
    <h2 id="rs-lesson-title" ref={heading} tabIndex={-1}>{stage==='preview'?'You created a new challenge!':stage==='twist'?'Your victory is someone’s next puzzle':stage==='travel'?'Your train is on its way!':'Connect START to FINISH'}</h2>
    <p className="rs-muted">{stage==='preview'?'This is a local preview of the next playable puzzle. Nothing was published to Reddit.':stage==='twist'?'Pick a twist. In the daily relay, this creates a new branch for another Redditor.':stage==='travel'?'Follow your train along the route.':ready?'The route is connected. Deliver your train.':'Tap the three highlighted rails to turn them clockwise. Follow the glowing connection.'}</p>
    <div className="rs-lesson-body">
      <div className={`rs-board rs-lesson-board ${stage==='preview'?'rs-lesson-preview':''}`} role="group" onKeyDown={boardKeys} aria-label={stage==='preview'?'Example child puzzle':'Tutorial puzzle'}>
        {(stage==='preview'?child:board).map((tile,i)=>stage!=='preview'&&!tile.ports.length?<div key={i} className="rs-lesson-empty" aria-hidden="true"/>:<Rail key={i} tile={tile} index={i} flow={stage!=='preview'&&flow.has(i)} route={stage!=='preview'&&route.includes(i)} disabled={stage!=='solve'||ready} onRotate={()=>rotate(i)}/>)}
        {stage!=='preview'&&route[step]!==undefined&&<TrainOverlay resultRoute={route} trainStep={step} trainIndex={route[step]!}/>}
      </div>
      <div className="rs-lesson-detail">
        {stage==='solve'&&<><p role="status" className="rs-lesson-status">{ready?'Route ready! Send your train.':`${turns} turns · connect the glowing rails`}</p><button type="button" className="rs-primary" disabled={!ready} onClick={deliver}>Deliver train →</button><button type="button" className="rs-secondary" onClick={restart}>Reset tutorial</button></>}
        {stage==='travel'&&<p role="status" className="rs-lesson-status">Delivering…</p>}
        {stage==='twist'&&<><div className="rs-twists"><button type="button" onClick={()=>twist('detour')}>↝ Detour<small>Create a longer-route challenge.</small></button><button type="button" onClick={()=>twist('switch')}>⤨ Switch<small>Introduce a required junction.</small></button></div><p className="rs-muted">One official handoff per signed-in player each UTC day. Practice never changes the community.</p></>}
        {stage==='preview'&&<><div className="rs-lesson-lineage"><span>Training root</span><span aria-hidden="true">↓</span><strong>{choice==='detour'?'↝ Detour':'⤨ Switch'} · example child</strong></div>{childQuality&&<p className="rs-muted">Min. route <strong>{childQuality.minCells} cells</strong> · Optimal <strong>{childQuality.minTurns} turns</strong>{choice==='switch'&&<> · Required junctions <strong>{childQuality.minJunctions}</strong></>}</p>}<p className="rs-muted">In the real relay this branch is saved and another player can continue it.</p><button type="button" className="rs-primary" onClick={onClose}>Back to the relay →</button><button type="button" className="rs-secondary" onClick={restart}>Replay tutorial</button></>}
      </div>
    </div>
    <p className="rs-footnote">Training only · No official handoffs, records or streaks are changed.</p>
  </section>;
}

function App() {
  const [state, setState] = useState<PublicRelayState | null>(null);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [rotations, setRotations] = useState(0);
  const [resultRoute, setResultRoute] = useState<number[]>([]);
  const [deliveredAsPractice, setDeliveredAsPractice] = useState(false);
  const [trainStep, setTrainStep] = useState(0);
  const [progress, setProgress] = useState<PlayerProgress | null>(null);
  const [practice, setPractice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Loading the daily relay…');
  const [failed, setFailed] = useState(false);
  const [recoveringWrite,setRecoveringWrite]=useState(false);
  const retryTarget=useRef<{node?:string;day?:string}>({});
  const [online,setOnline]=useState(()=>navigator.onLine);
  const [copyFallback,setCopyFallback]=useState('');
  useEffect(()=>{
    const sync=()=>setOnline(navigator.onLine);
    window.addEventListener('online',sync);window.addEventListener('offline',sync);
    return()=>{window.removeEventListener('online',sync);window.removeEventListener('offline',sync);};
  },[]);
  const [receipt, setReceipt] = useState<HandoffReceipt|null>(null);
  const published=receipt!==null;
  const [freshId,setFreshId]=useState<string|undefined>(undefined);
  const [history, setHistory] = useState<DailyHistory | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [today,setToday]=useState(()=>new Date().toISOString().slice(0,10));
  useEffect(()=>{const tick=()=>setToday(new Date().toISOString().slice(0,10));const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);},[]);
  const loadHistory = useCallback(async () => { try { setHistory(await jsonApi<DailyHistory>('history')); setHistoryError(false); } catch { setHistoryError(true); } }, []);
  useEffect(()=>{void loadHistory();},[loadHistory,today]);
  const [sound, setSound] = useState(storedSound);
  const [classic, setClassic] = useState(storedClassic);
  const [tutorialOpen,setTutorialOpen]=useState(false);
  const tutorialOffered=useRef(false);
  const helpButton=useRef<HTMLButtonElement>(null);
  function closeTutorial(){
    try{localStorage.setItem(TUTORIAL_KEY,'seen');}catch{/* browser may block storage */}
    setTutorialOpen(false);window.requestAnimationFrame(()=>helpButton.current?.focus());
  }
  useEffect(()=>{
    if(!state||tutorialOffered.current)return;tutorialOffered.current=true;
    let seen=false;try{seen=localStorage.getItem(TUTORIAL_KEY)==='seen';}catch{/* optional */}
    if(shouldOfferTutorial(seen,!!state.progress))setTutorialOpen(true);
  },[state]);
  function toggleVisuals() { const next = !classic; setClassic(next); try { localStorage.setItem('relayshift-visual-mode', next ? 'classic' : 'immersive'); } catch { /* optional browser storage */ } }
  useEffect(() => { configureSound(sound); }, [sound]);
  function toggleSound() {
    const next = !sound; configureSound(next, true); setSound(next);
    if (next) unlockSound(() => playSound('connect'));
  }

  const load = useCallback(async (node?: string, justPublished = false, day?: string) => {
    try {
      setBusy(true); retryTarget.current={...(node!==undefined?{node}:{}),...(day!==undefined?{day}:{})};
      setMessage('Loading relay…');
      const data = await jsonApi<PublicRelayState>(`state?${new URLSearchParams({...(node?{node}:{}),...(day?{day}:{})}).toString()}`);
      if (!Array.isArray(data.board) || data.board.length !== 25) throw new Error('Board protocol mismatch. Reload after the app upgrade.');
      setState(data); setProgress(data.progress); setTiles(copyBoard(data.board));
      setRotations(0); setResultRoute([]); setTrainStep(0); setPractice(false); setFailed(false); setRecoveringWrite(false); setCopyFallback('');
      const ack = justPublished && node && day ? confirmedHandoff(data,node,day) : null;
      setReceipt(recoverContribution(data,new Date().toISOString().slice(0,10)));
      setFreshId(ack?.childId);
      setMessage(day && data.day !== new Date().toISOString().slice(0,10) ? 'Archived relay — practice only.' : ack ? 'Handoff published! Your new branch is ready for another Redditor.' : data.progress?.status === 'passed'
        ? 'Official handoff recorded. You can still play any branch in practice mode.'
        : data.progress?.status === 'solved' && data.challenge.id === data.progress.nodeId
          ? 'Official solution recorded. Choose your twist.' : 'Rotate the rails. Follow the glowing flow from START.');
      return ack;
    } catch (err) { setFailed(true); setMessage(requestFailure(err,false)); return null; }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const archived = !!state && state.day !== today;
  const mode = archived ? 'practice' : relayRunMode(!!state?.canSubmit, progress?.status, state?.challenge.id === progress?.nodeId, practice);
  const pending = mode === 'pending';
  const practiceRun = mode === 'practice';
  const passed = !archived && progress?.status === 'passed';
  const otherOfficialBranch = !archived && progress?.status === 'solved' && !pending;
  const flow = new Set(reachableRails(tiles));
  const liveConnected = flow.has(14);
  const animating = resultRoute.length > 0 && trainStep < resultRoute.length - 1;
  const canEdit = !!state && !busy && !failed && !recoveringWrite && !pending && resultRoute.length === 0;
  const canReset = !!state && !busy && !failed && !recoveringWrite && !pending && !animating;
  const trainIndex = resultRoute[trainStep];
  const writeBlocked=failed||recoveringWrite||!online;
  const navigationBlocked=busy||animating||recoveringWrite;
  function verifySavedState(){
    // No automatic retry of a POST. Current-day GET selects actual saved progress.
    void load(undefined,false,undefined).then(()=>void loadHistory());
  }
  function selectStation(id:string){
    void load(id,false,state?.day).then(()=>window.requestAnimationFrame(()=>jumpTo('rs-puzzle-heading')));
  }

  useEffect(() => {
    if (!animating) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTrainStep(resultRoute.length - 1); return;
    }
    const timer = window.setTimeout(() => setTrainStep(step => step + 1), 145);
    return () => window.clearTimeout(timer);
  }, [animating, resultRoute, trainStep]);

  useEffect(() => {
    if (!resultRoute.length) return;
    playSound(trainStep === resultRoute.length - 1 ? 'arrive' : trainStep === 0 ? 'depart' : 'roll');
  }, [resultRoute, trainStep]);

  function rotate(index: number) {
    if (!canEdit || tiles[index]?.locked) return;
    unlockSound();
    const next = tiles.map((tile, i) => i === index ? { ...tile, rotation: (tile.rotation + 1) % 4 } : tile);
    const nextFlow = reachableRails(next);
    const ready = nextFlow.includes(14);
    setTiles(next); setRotations(n => n + 1);
    setMessage(ready ? 'Route ready! Deliver your train.' : 'Follow the glowing rails and close the gaps.');
    playSound(ready && !liveConnected ? 'ready' : nextFlow.length > flow.size ? 'connect' : 'rotate');
  }
  function reset() {
    if (!state || !canReset) return;
    setTiles(copyBoard(state.board)); setRotations(0); setResultRoute([]); setTrainStep(0);
    setMessage('Board reset. Find the route!');
  }
  function togglePractice() {
    if (!state || !state.canSubmit || progress || busy || animating || failed || recoveringWrite) return;
    setPractice(p => !p); setTiles(copyBoard(state.board)); setRotations(0); setResultRoute([]); setTrainStep(0);
    setMessage(practice ? 'Official run ready. Complete and pass on one challenge today.' : 'Practice mode — no official stats or handoffs are changed.');
  }
  async function testRoute() {
    if (!state || !canEdit || tiles.length !== 25 || (!practiceRun && writeBlocked)) return;
    unlockSound();
    const route = findRoute(tiles);
    if (!route) { playSound('error'); setMessage('Not connected yet. Follow the glowing rails and close the gaps.'); return; }
    if (practiceRun) {
      setDeliveredAsPractice(true); setTrainStep(0); setResultRoute(route); setMessage('Practice delivery complete! Replay or choose another branch.'); return;
    }
    try {
      setBusy(true);
      const data = await jsonApi<{ progress: PlayerProgress }>('complete', {
        method: 'POST', body: JSON.stringify({ day: state.day, challengeId: state.challenge.id, orientations: tiles.map(t => t.rotation) }),
      });
      setDeliveredAsPractice(false); setProgress(data.progress); setTrainStep(0); setResultRoute(route);
      setMessage(data.progress.status === 'passed' ? 'Your official handoff is already recorded.' : 'Delivery confirmed! Your train is on its way.');
    } catch (err) { setRecoveringWrite(true); setMessage(requestFailure(err,true)); }
    finally { setBusy(false); }
  }
  async function handoff(choice: Choice) {
    if (!state || archived || !pending || busy || animating || writeBlocked) return;
    unlockSound(); playSound('twist');
    try {
      setBusy(true);
      const { child } = await jsonApi<{ child: RelayNode }>('handoff', { method: 'POST', body: JSON.stringify({ day: state.day, choice }) });
      const ack=await load(child.id, true, state.day); void loadHistory();
      if(ack) playSound('published');
      else {setRecoveringWrite(true);setMessage('Handoff response received. Verify your saved station before continuing.');}
    } catch (err) { setRecoveringWrite(true); setMessage(requestFailure(err,true)); }
    finally { setBusy(false); }
  }
  async function copyResult() {
    if (!state) return;
    const delivered = resultRoute.length > 0 && !animating;
    const value = shareRelay({theme:dailyTheme(state.day).name,day:state.day,postId:state.postId,handoffs:state.handoffs,maxDepth:state.maxDepth,depth:state.challenge.depth,effect:state.challenge.effect,...(delivered ? {cells:resultRoute.length,turns:rotations,...(state.quality ? {optimal:state.quality.minTurns} : {}),practice:deliveredAsPractice} : {})});
    try { await navigator.clipboard.writeText(value); setCopyFallback(''); setMessage('Result copied.'); } catch { setCopyFallback(value); window.requestAnimationFrame(()=>jumpTo('rs-copy-fallback')); setMessage('Clipboard unavailable. Select and copy the result below.'); }
  }
  const own=myStation(state,today);
  const frontier=frontierStation(state,today);
  const modeLabel = archived ? 'ARCHIVE · PRACTICE' : pending ? 'TWIST TO SEND' : practiceRun ? 'PRACTICE' : 'OFFICIAL RUN';
  const theme = dailyTheme(state?.day ?? today);
  return <main className={`rs-app rs-game-v031 rs-brand-v040 rs-world-v041 rs-world-v042 rs-world-v045 rs-world-v046 rs-access-v048 ${classic ? 'rs-classic' : 'rs-immersive'}`} data-theme={theme.id} style={{'--rs-world-accent':theme.accent} as CSSProperties}>
      <div className="rs-atmosphere" aria-hidden="true"><span className="rs-weather"/><span className="rs-ambient"/></div>
    <header className="rs-header">
      <div className="rs-brand-lockup"><BrandMark/><div><div className="rs-eyebrow">ONE PUZZLE · INFINITE HANDOFFS</div><h1>RELAY<span>SHIFT</span></h1><p>Solve it. Twist it. Pass it on.</p></div></div>
      <div className="rs-header-tools"><button ref={helpButton} type="button" className="rs-sound rs-help-button" aria-label="How to play" aria-expanded={tutorialOpen} disabled={busy || animating || tutorialOpen || !state} onClick={()=>setTutorialOpen(true)}>How to play</button><button type="button" className="rs-sound rs-visual-mode" aria-pressed={!classic} onClick={toggleVisuals}>{classic ? 'Classic' : 'Immersive'}</button><button type="button" className="rs-sound" aria-pressed={sound} onClick={toggleSound}>{sound ? '♫ Sound ON' : '♪ Sound OFF'}</button><div className="rs-day rs-theme-chip" title={theme.name}><ThemeIcon theme={theme}/><span>{state ? `${state.day} · UTC` : 'DAILY RELAY'}</span></div></div>
    </header>
    {!tutorialOpen && <nav className="rs-quick-nav" aria-label="Game sections"><button type="button" onClick={()=>jumpTo('rs-puzzle-heading')}>Puzzle</button><button type="button" onClick={()=>jumpTo('rs-network-section')}>Railway · {state?.handoffs??0}</button><button type="button" onClick={()=>jumpTo('rs-daily-anchor')}>Daily &amp; archive</button></nav>}
    {!online && <p className="rs-connection" role="status">You appear to be offline. Official delivery and handoff are paused until you reconnect.</p>}
    {tutorialOpen && <FirstRelay onClose={closeTutorial}/>}
    <div className={`rs-layout ${tutorialOpen ? 'rs-lesson-hidden' : ''}`}>
      <section className="rs-card rs-play-card" aria-label="Daily railway puzzle">
        <div className="rs-heading"><h2 id="rs-puzzle-heading" tabIndex={-1}>{archived ? 'Archived relay' : "Today's relay"}</h2><span className="rs-pill">{state?.challenge.parentId ? `DEPTH ${state.challenge.depth}` : 'ROOT'}</span></div>
        <div className="rs-mode-row"><span className={`rs-mode ${practiceRun ? 'rs-mode-practice' : ''}`}>{modeLabel}</span>
          {!archived && state?.canSubmit && !progress && <button className="rs-text-button" onClick={togglePractice} disabled={navigationBlocked||failed}>{practice ? 'Switch to official' : 'Try practice'}</button>}
        </div>
        <p className="rs-muted rs-instructions">Rotate rails to connect START to FINISH. Follow the glow.</p>
        {state?.quality && <p className="rs-muted rs-quality">Min. route <strong>{state.quality.minCells} cells</strong> · Optimal <strong>{state.quality.minTurns} turns</strong>{state.challenge.effect === 'switch' && <> · Junctions <strong>{state.quality.minJunctions}</strong></>}{state.parentQuality && <> · vs parent <strong>{state.quality.minCells - state.parentQuality.minCells > 0 ? '+' : ''}{state.quality.minCells - state.parentQuality.minCells}</strong></>}</p>}
        <div className={`rs-board ${resultRoute.length && !animating ? 'rs-board-delivered' : ''}`} role="group" aria-label="Railway puzzle, five rows and five columns" aria-describedby="rs-keyboard-help" onKeyDown={boardKeys}>
          {tiles.length === 25 ? tiles.map((tile,i) => <Rail key={i} tile={tile} index={i} disabled={!canEdit} flow={flow.has(i)} route={resultRoute.includes(i)} onRotate={() => rotate(i)}/>) : <div className="rs-loading">{failed ? 'Unavailable' : 'Preparing the puzzle…'}</div>}
          {trainIndex !== undefined && <TrainOverlay resultRoute={resultRoute} trainStep={trainStep} trainIndex={trainIndex}/>}
        </div>
        <p id="rs-keyboard-help" className="rs-keyboard-help">Keyboard: arrows move between available rails; Enter or Space rotates. Tab moves through buttons.</p>
        <div className="rs-control-row"><div className="rs-stats"><div>Turns<strong>{rotations}</strong></div><div>Link<strong className={liveConnected ? 'rs-ready' : ''}>{resultRoute.length && !animating ? 'DELIVERED' : liveConnected ? 'READY' : 'OPEN'}</strong></div></div>
          <div className="rs-actions"><button onClick={() => void testRoute()} disabled={!canEdit || tiles.length !== 25 || (!practiceRun && writeBlocked)} className="rs-primary">{busy ? 'Checking…' : liveConnected ? 'Deliver →' : 'Test route →'}</button><button onClick={reset} disabled={!canReset} className="rs-secondary">{practiceRun && resultRoute.length ? 'Replay' : 'Reset'}</button></div></div>
        <p role="status" className="rs-message">{animating ? 'Train on the way…' : pending && resultRoute.length && !recoveringWrite && !failed ? 'Delivery complete! Choose a twist for the next Redditor.' : message}</p>
        {recoveringWrite ? <div className="rs-recovery"><p>The server may have saved your action. Check before trying again. Your local board may reset to the saved state.</p><button type="button" className="rs-secondary" onClick={verifySavedState} disabled={busy||!online}>Verify saved progress</button></div> : failed && <div className="rs-recovery"><button type="button" className="rs-secondary" onClick={() => void load(retryTarget.current.node, false, retryTarget.current.day)} disabled={busy||!online}>Retry load</button><button type="button" className="rs-secondary" onClick={verifySavedState} disabled={busy||!online}>Open today's relay</button></div>}
        {copyFallback && <textarea id="rs-copy-fallback" className="rs-invite-text" aria-label="Result text to copy" readOnly value={copyFallback} onFocus={e=>e.currentTarget.select()}/>}
        {otherOfficialBranch && <div className="rs-win"><p>Your official solution is waiting for a twist. This branch is practice only.</p><button className="rs-secondary" disabled={navigationBlocked} onClick={() => void load(progress!.nodeId)}>Back to my solved challenge</button></div>}
        {pending && !animating && <div className="rs-win rs-celebrate"><h3>⚡ Delivery complete!</h3><p>{resultRoute.length ? `${resultRoute.length} cells travelled · ${rotations} turns. ${rotations === state?.quality?.minTurns ? 'Perfect turns! ' : ''}` : ''}Choose a twist for the next Redditor.</p><div className="rs-twists"><button disabled={busy || writeBlocked} onClick={() => void handoff('detour')}>↝ Add a detour<small>{state?.quality ? `At least ${detourMinimum(state.quality.minCells)} cells${state.quality.minCells >= 13 ? ' · long-route tier' : ' · longer minimum route'}` : 'A long-route challenge'}</small></button><button disabled={busy || writeBlocked} onClick={() => void handoff('switch')}>⤨ Change the switch<small>At least one unavoidable junction</small></button></div></div>}
        {practiceRun && deliveredAsPractice && resultRoute.length > 0 && !animating && <div className="rs-win rs-celebrate"><h3>Practice delivery complete!</h3><p>{resultRoute.length} cells · {rotations} turns.{rotations === state?.quality?.minTurns && ' Perfect turns!'} No official handoff created.</p><button className="rs-secondary" onClick={reset}>Play again</button></div>}
        {!archived && receipt && <ContributionCard key={`${receipt.day}:${receipt.childId}`} receipt={receipt} theme={dailyTheme(receipt.day).name} childrenCount={own?.next.length??0} fresh={freshId===receipt.childId} disabled={navigationBlocked} onView={()=>jumpTo('rs-network-section')}/>}
        {passed && !published && own && <div className="rs-own-mini"><strong>Your station #{own.station.number} · depth {own.station.node.depth}</strong><p>{own.next.length?`${own.next.length} direct continuation${own.next.length===1?'':'s'}`:'Ready for another Redditor.'}</p><button type="button" className="rs-secondary" disabled={navigationBlocked} onClick={()=>selectStation(own.station.node.id)}>View my contribution</button></div>}
        {passed && !published && <p className="rs-footnote">Official handoff complete for today. Practice as much as you like.</p>}
      </section>
      <aside className="rs-card rs-aside">
        <div id="rs-daily-anchor" tabIndex={-1} role="group" aria-label="Daily relay and archives">{state && <DailyPanel day={state.day} today={today} history={history} historyError={historyError} handoffs={state.handoffs} disabled={navigationBlocked} onDay={day=>void load(undefined,false,day)} onRetry={()=>void loadHistory()}/>}</div>
        <h2 id="rs-network-section" tabIndex={-1}>Community railway</h2><button type="button" className="rs-back-puzzle rs-secondary" onClick={()=>jumpTo('rs-puzzle-heading')}>Back to puzzle ↑</button><p className="rs-muted">Each handoff creates a branch without overwriting other challenges.</p>
        <div className="rs-totals"><div><strong>{state?.handoffs ?? 0}</strong><small>{archived?'Archived handoffs':'Handoffs today'}</small></div><div><strong>{state?.maxDepth ?? 0}</strong><small>Deepest chain</small></div></div>
        {frontier && <div className="rs-own-mini"><strong>Continue the railway</strong><p>Station #{frontier.number} · depth {frontier.node.depth} · open for a continuation.</p><button type="button" className="rs-secondary" disabled={navigationBlocked} onClick={()=>selectStation(frontier.node.id)}>Play station #{frontier.number} →</button></div>}
        {own && own.next.length>0 && <div className="rs-own-mini"><strong>Your station has a continuation!</strong><p>{own.next.length} direct {own.next.length===1?'branch':'branches'} from #{own.station.number}.</p><div className="rs-actions">{own.next.slice(0,3).map(r=><button key={r.node.id} type="button" className="rs-secondary" disabled={navigationBlocked} onClick={()=>selectStation(r.node.id)}>Explore #{r.number}</button>)}</div>{own.next.length>3&&<small>See all continuations in the railway map.</small>}</div>}
        <CommunityTree newId={!archived?freshId:undefined} archived={archived} state={state} disabled={navigationBlocked} onSelect={selectStation}/>
        <div className="rs-actions"><button className="rs-secondary" onClick={() => void load(state?.challenge.id, false, state?.day)} disabled={navigationBlocked}>Refresh branches</button><button className="rs-secondary" onClick={() => void copyResult()} disabled={!state || animating}>Copy result</button></div>
        <p className="rs-footnote">New puzzles every day (UTC). One official handoff per signed-in account, per day, per post. Practice never writes to the relay.</p>
      </aside>
    </div>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App />);
