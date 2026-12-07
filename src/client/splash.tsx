import './relayshift.css';
import { dailyTheme } from '../shared/daily';
import { BrandMark } from './ThemeIcon';
import { requestExpandedMode } from '@devvit/web/client';
import { createRoot } from 'react-dom/client';

function Splash() {
  let classic = false; try { classic = localStorage.getItem('relayshift-visual-mode') === 'classic'; } catch { /* optional browser storage */ }
  const theme = dailyTheme(new Date().toISOString().slice(0,10));
  return (
    <main className={`rs-splash rs-world-v041 rs-world-v042 rs-world-v045 rs-world-v046 ${classic ? 'rs-classic' : 'rs-immersive'}`} data-theme={theme.id}>
      <div className="rs-atmosphere" aria-hidden="true"><span className="rs-weather"/><span className="rs-ambient"/></div>
      <BrandMark/>
      <span className="rs-eyebrow">ONE PUZZLE · INFINITE HANDOFFS</span>
      <h1>RELAY<span>SHIFT</span></h1>
      <p>Solve a daily railway puzzle. Choose a twist. Pass a new challenge to the next Redditor.</p>
      <button className="rs-primary" onClick={(event) => requestExpandedMode(event.nativeEvent, 'game')}>
        Play today's relay →
      </button>
      <div className="rs-splash-steps" aria-hidden="true"><span>01 · Solve</span><span>02 · Twist</span><span>03 · Pass it on</span></div>
      <small>A fresh puzzle every day · 45–90 seconds</small>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Splash />);
