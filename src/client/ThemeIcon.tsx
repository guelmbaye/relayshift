import type { Theme } from '../shared/themes';
export function ThemeIcon({theme, className=''}:{theme:Theme;className?:string}) {
  return <svg className={`rs-theme-icon ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke={theme.accent} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={theme.iconPath}/></svg>;
}
export function BrandMark(){return <svg className="rs-brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="1" y="1" width="30" height="30" rx="8" fill="#173d3e" stroke="#51816b"/><path d="M6 25V7h12a6 6 0 0 1 0 12H6 M16 19l10 8" fill="none" stroke="#a0fc79" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><circle cx="6" cy="25" r="3" fill="#e8ffd0"/><circle cx="26" cy="27" r="2.5" fill="#ffcb73"/></svg>}
