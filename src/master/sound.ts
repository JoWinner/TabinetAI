let audio: AudioContext | undefined;
export function soundEnabled(): boolean { try { return localStorage.getItem('tabinet.master.sound') !== 'off'; } catch { return true; } }
export function saveSound(enabled: boolean) { try { localStorage.setItem('tabinet.master.sound', enabled ? 'on' : 'off'); } catch { /* The current session can still use sound. */ } }
export async function unlockSound() { try { audio ||= new AudioContext(); if (audio.state === 'suspended') await audio.resume(); } catch { /* Sound is optional when audio hardware is unavailable. */ } }
export async function playAlert(kind: 'attention' | 'finished' = 'attention') {
  if (!soundEnabled()) return;
  try {
    await unlockSound(); if (!audio || audio.state !== 'running') return;
    const now = audio.currentTime;
    for (const [index, frequency] of (kind === 'finished' ? [587.33, 783.99] : [523.25, 659.25]).entries()) {
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now + index * 0.16); gain.gain.linearRampToValueAtTime(0.07, now + index * 0.16 + 0.012); gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.16 + 0.2);
      oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(now + index * 0.16); oscillator.stop(now + index * 0.16 + 0.22);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    }
  } catch { /* A muted device must not interrupt a goal. */ }
}
