import { themeForUtcDay } from './themes';
export const HISTORY_DAYS = 14;
export const COMMUNITY_GOAL = 10;
export function dayOffset(day: string, offset: number): string {
  return new Date(Date.parse(day+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
}
export function recentDays(today: string): string[] { return Array.from({length:HISTORY_DAYS},(_,i)=>dayOffset(today,-i)); }
export function dailyTheme(day: string) {
  return themeForUtcDay(day);
}
export function untilNextDay(now: number): string {
  const seconds=Math.max(0, Math.ceil((Math.floor(now/86400000)*86400000+86400000-now)/1000));
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export type DailyEntry = {day:string;handoffs:number;maxDepth:number;contributed:boolean;myDepth:number};
export type DailyHistory = {today:string;entries:DailyEntry[];streak:number;bestStreak:number;contributions:number;maxDepth:number;signedIn:boolean};
export function summarizeHistory(today:string,entries:DailyEntry[],signedIn:boolean):DailyHistory {
  const byDay=new Map(entries.map(e=>[e.day,e]));
  const days=recentDays(today);
  const passed=days.map(day=>!!byDay.get(day)?.contributed);
  let streak=0,bestStreak=0,run=0;
  // Today is still open; yesterday's streak survives until the UTC rollover.
  for(let i=passed[0]?0:1;i<passed.length&&passed[i];i++)streak++;
  for(const value of passed){run=value?run+1:0;bestStreak=Math.max(bestStreak,run);}
  return {today,entries:days.flatMap(day=>{const e=byDay.get(day);return e?[e]:[];}),streak,bestStreak,contributions:passed.filter(Boolean).length,maxDepth:Math.max(0,...entries.filter(e=>e.contributed).map(e=>e.myDepth)),signedIn};
}
