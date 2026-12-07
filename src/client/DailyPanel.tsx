import { useEffect, useState } from 'react';
import { ThemeIcon } from './ThemeIcon';
import { dailyTheme, COMMUNITY_GOAL, untilNextDay, type DailyHistory } from '../shared/daily';
function RelayCountdown(){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  return <strong>{untilNextDay(now)}</strong>;
}
export function DailyPanel({day, today, history, historyError, handoffs, disabled, onDay, onRetry}: {
  day:string;today:string;history:DailyHistory|null;historyError:boolean;handoffs:number;disabled:boolean;onDay:(day?:string)=>void;onRetry:()=>void;
}) {
  const theme=dailyTheme(day); const archived=day!==today;
  const goal=Math.min(handoffs,COMMUNITY_GOAL);
  return <section className="rs-daily-panel" aria-label="Daily relay and archive" style={{borderColor:theme.accent}}>
    <div className="rs-daily-top"><div><small style={{color:theme.accent}}>{archived?'ARCHIVE · PRACTICE ONLY':`DAILY EXPRESS #${Math.max(1,Math.floor((Date.parse(day+'T00:00:00Z')-Date.parse('2026-11-18T00:00:00Z'))/86400000)+1)}`} · {day}</small><h3 className="rs-theme-title"><span className="rs-theme-icon-frame"><ThemeIcon theme={theme}/></span><span>{theme.name}</span></h3></div><div className="rs-next"><small>Next UTC relay</small><RelayCountdown/></div></div>
    {archived ? <button className="rs-secondary" disabled={disabled} onClick={()=>onDay()}>Return to today's relay →</button> : <><div className="rs-goal-line"><span>Today's community goal</span><strong>{handoffs}/{COMMUNITY_GOAL}</strong></div><progress aria-label="Community handoff goal" max={COMMUNITY_GOAL} value={goal}/><small>{goal===COMMUNITY_GOAL?'Goal reached! Keep the relay moving.':`${COMMUNITY_GOAL-goal} more handoffs to reach the goal.`}</small></>}
    <details className="rs-daily-details"><summary>My records &amp; relay archive <small>Last 14 UTC days</small></summary>
      {historyError ? <p>History unavailable. <button className="rs-secondary" onClick={onRetry}>Retry</button></p> : !history ? <p>Loading history…</p> : <>
        {history.signedIn ? <div className="rs-history-stats"><div><strong>{history.streak}</strong><small>Day streak</small></div><div><strong>{history.bestStreak}</strong><small>Best streak</small></div><div><strong>{history.contributions}</strong><small>Handoffs</small></div><div><strong>{history.maxDepth}</strong><small>Best depth</small></div></div> : <p>Sign in to track official contributions.</p>}
        <small>Only recorded official handoffs count. Streaks and records are limited to the last 14 days.</small>
        <div className="rs-archive-list">{history.entries.filter(e=>e.day!==today).length===0 && <p>No earlier saved relays yet.</p>}{history.entries.filter(e=>e.day!==today).map(e=><button className="rs-secondary" key={e.day} disabled={disabled} aria-pressed={e.day===day} onClick={()=>onDay(e.day)}><span className="rs-archive-item"><ThemeIcon theme={dailyTheme(e.day)}/><span><strong>{dailyTheme(e.day).name}{e.contributed?' ✓':''}</strong><small>{e.day} · {e.handoffs} handoffs · depth {e.maxDepth}</small></span></span></button>)}</div>
      </>}
    </details>
  </section>;
}
