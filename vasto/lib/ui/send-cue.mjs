let audioContext;

function context() {
  if (typeof window === 'undefined') return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  audioContext ||= new AudioContext();
  if (audioContext.state === 'suspended') void audioContext.resume().catch(() => {});
  return audioContext;
}

// Unlock audio during the user's submit gesture without making a sound yet.
export function prepareSuccessCue() {
  try { context(); } catch { /* Audio is optional. */ }
}

// A short, original three-note confirmation chime, played only after the server accepts the send.
export function playSuccessCue() {
  try {
    const audio = context();
    if (!audio) return;
    const start = audio.currentTime + 0.015;
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const at = start + index * 0.065;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(index === 0 ? 0.032 : 0.025, at + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.31);
      oscillator.addEventListener('ended', () => { oscillator.disconnect(); gain.disconnect(); }, { once: true });
    });
  } catch {
    // Audio must never interrupt a successfully sent request.
  }
}
