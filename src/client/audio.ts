// Original synthesized effects. No asset downloads, autoplay or microphone access.
export type Sound = 'rotate' | 'connect' | 'ready' | 'depart' | 'roll' | 'arrive' | 'twist' | 'published' | 'error';
const key = 'relayshift:sound:v1';
export function storedSound(): boolean { try { return localStorage.getItem(key) === 'on'; } catch { return false; } }
let enabled = false;
let context: AudioContext | undefined;
let master: GainNode | undefined;
export function configureSound(on: boolean, persist = false) {
  enabled = on;
  try { if (master && context) master.gain.setValueAtTime(on ? .22 : 0, context.currentTime); } catch { /* closed audio context */ }
  if (persist) { try { localStorage.setItem(key,on ? 'on' : 'off'); } catch { /* storage may be blocked */ } }
}
/** Invoke only from direct user gestures; audio failure must not block gameplay. */
export function unlockSound(onReady?: () => void) {
  if (!enabled) return;
  try {
    if (!context) {
      const Ctor = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Ctor) return;
      context = new Ctor(); master = context.createGain(); master.gain.value = .22; master.connect(context.destination);
    }
    if (context.state !== 'running') void context.resume().then(() => { if (enabled) onReady?.(); }).catch(() => {});
    else onReady?.();
  } catch { /* unavailable in some embedded browsers */ }
}
type Note = [number,number,number,OscillatorType,number];
const sounds: Record<Sound,Note[]> = {
  rotate: [[320,.035,0,'triangle',.24]],
  connect: [[440,.055,0,'sine',.18]],
  ready: [[523,.09,0,'sine',.32],[659,.10,.08,'sine',.25],[784,.13,.16,'triangle',.20]],
  depart: [[392,.16,0,'triangle',.24],[523,.16,.07,'sine',.20]],
  roll: [[105,.045,0,'triangle',.12],[165,.025,.033,'sine',.09]],
  arrive: [[523,.14,0,'triangle',.26],[659,.14,.09,'sine',.23],[784,.20,.18,'sine',.25],[1047,.24,.27,'sine',.17]],
  twist: [[330,.07,0,'triangle',.20],[494,.10,.07,'sine',.20]],
  published: [[392,.11,0,'triangle',.26],[523,.12,.10,'sine',.23],[659,.12,.20,'sine',.22],[784,.24,.30,'triangle',.22]],
  error: [[180,.11,0,'triangle',.18],[135,.09,.08,'sine',.15]],
};
export function playSound(sound: Sound) {
  if (!enabled || !context || context.state !== 'running' || !master) return;
  try {
    const at = context.currentTime;
    for (const [hz,duration,delay,type,volume] of sounds[sound]) {
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = type; oscillator.frequency.value = hz;
      const start = at+delay, stop = start+duration;
      gain.gain.setValueAtTime(0,start); gain.gain.linearRampToValueAtTime(volume,start+.007);
      gain.gain.exponentialRampToValueAtTime(.001,stop);
      oscillator.connect(gain); gain.connect(master);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(stop+.01);
    }
  } catch { /* no audio error reaches the game */ }
}
