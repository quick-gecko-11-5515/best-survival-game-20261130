// audio.js — Procedural WebAudio synthesizer for wilderness survival effects (zero external assets)

export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuffer = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx && !noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.5);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let seed = 1337;
      for (let i = 0; i < length; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 1073741823.5) - 1;
      }
    }
    return ctx;
  }

  function playTone(freqStart, freqEnd, duration, type = 'triangle', volume = 0.14) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playNoiseBurst(duration, filterFreq, filterType = 'bandpass', volume = 0.14) {
    const c = ensureContext();
    if (!c || !noiseBuffer) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    unlock() {
      ensureContext();
    },
    playSwing() {
      playNoiseBurst(0.11, 950, 'bandpass', 0.08);
      playTone(260, 120, 0.09, 'sine', 0.05);
    },
    playChop() {
      playNoiseBurst(0.09, 520, 'lowpass', 0.18);
      playTone(170, 72, 0.11, 'triangle', 0.16);
    },
    playMine() {
      playNoiseBurst(0.08, 2200, 'highpass', 0.12);
      playTone(1180, 620, 0.12, 'square', 0.07);
    },
    playPickup() {
      playTone(480, 740, 0.08, 'sine', 0.11);
      setTimeout(() => playTone(740, 980, 0.09, 'sine', 0.09), 55);
    },
    playCraft() {
      playTone(320, 480, 0.1, 'triangle', 0.12);
      setTimeout(() => playTone(520, 780, 0.14, 'triangle', 0.11), 70);
    },
    playBuild() {
      playNoiseBurst(0.12, 400, 'lowpass', 0.16);
      playTone(145, 95, 0.14, 'triangle', 0.16);
      setTimeout(() => playTone(290, 410, 0.12, 'triangle', 0.1), 85);
    },
    playEat() {
      playNoiseBurst(0.07, 1100, 'bandpass', 0.11);
      setTimeout(() => playTone(360, 520, 0.09, 'sine', 0.09), 60);
    },
    playHit() {
      playNoiseBurst(0.1, 680, 'lowpass', 0.15);
      playTone(220, 88, 0.12, 'sawtooth', 0.12);
    },
    playHurt() {
      playTone(190, 68, 0.22, 'sawtooth', 0.16);
      playNoiseBurst(0.16, 420, 'lowpass', 0.14);
    },
    playWolfGrowl() {
      playTone(115, 72, 0.34, 'sawtooth', 0.12);
      playNoiseBurst(0.28, 320, 'bandpass', 0.1);
    },
    playFireCrackle() {
      playNoiseBurst(0.06, 2600, 'highpass', 0.05);
    },
  };
}
