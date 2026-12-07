type Chime = 'received' | 'ready' | 'placed';
let context: AudioContext | null = null;
let enabled = false;
let mutedByUser = false;
const listeners = new Set<() => void>();
export const subscribeAlertSound = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const isAlertSoundEnabled = () => enabled;
const publish = () => listeners.forEach(listener => listener());

export async function enableAlertSound() {
  const Audio = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Audio) throw new Error('Sound alerts are unavailable in this browser.');
  if (!context || context.state === 'closed') context = new Audio();
  await context.resume();
  if (context.state !== 'running') throw new Error('Please tap Enable sound again to allow audio.');
  enabled = true;
  mutedByUser = false;
  publish();
}
export function muteAlertSound() { enabled = false; mutedByUser = true; publish(); }

// Call directly from the checkout click so browser audio permission is unlocked
// before the asynchronous database request. An explicit mute remains respected.
export function prepareOrderAlertSound(): Promise<boolean> {
  if (mutedByUser) return Promise.resolve(false);
  return enableAlertSound().then(() => true, () => false);
}
export async function playAlertSound(kind: Chime): Promise<boolean> {
  if (!enabled || !context) return false;
  if (context.state !== 'running') {
    try { await context.resume(); } catch { return false; }
    if (!enabled || (context as AudioContext).state !== 'running') return false;
  }
  try {
    const notes = kind === 'received' ? [659.25, 880, 659.25] : kind === 'placed' ? [523.25, 659.25, 783.99] : [523.25, 659.25, 783.99, 1046.5];
    const audio = context;
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + 0.04 + index * 0.25;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = 'triangle'; tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.28, start + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      tone.connect(volume); volume.connect(audio.destination);
      tone.onended = () => { tone.disconnect(); volume.disconnect(); };
      tone.start(start); tone.stop(start + 0.46);
    });
    return true;
  } catch { return false; }
}
