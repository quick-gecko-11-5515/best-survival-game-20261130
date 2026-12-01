// EMBERWILD — Procedural WebAudio synthesizer for woodland survival SFX.

export function createAudio() {
  let ctx = null;
  const ensure = () => {
    if (!ctx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const C = window.AudioContext || window.webkitAudioContext;
      ctx = new C();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };

  const tone = (freq, endFreq, dur, type = 'triangle', vol = 0.12) => {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur);
  };

  return {
    playChop(kind) {
      if (kind === 'rock') tone(520, 190, 0.11, 'square', 0.09);
      else if (kind === 'hit') tone(220, 75, 0.12, 'sawtooth', 0.13);
      else tone(185, 68, 0.10, 'triangle', 0.14);
    },
    playPickup() { tone(520, 880, 0.12, 'sine', 0.10); },
    playCraft() { tone(330, 660, 0.18, 'triangle', 0.11); },
    playGrowl() { tone(125, 62, 0.34, 'sawtooth', 0.09); },
    playHurt() { tone(160, 48, 0.24, 'sawtooth', 0.16); },
  };
}
