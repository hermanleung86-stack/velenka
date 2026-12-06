let ctx: AudioContext | null = null;
let rainGain: GainNode | null = null;
let rainSource: AudioBufferSourceNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

export function startRain() {
  return;
}

export function stopRain() {
  try {
    rainSource?.stop();
  } catch {
    /* ignore */
  }
  rainSource?.disconnect();
  rainGain?.disconnect();
  rainSource = null;
  rainGain = null;
}

export function playStamp() {
  const ac = audio();
  if (!ac) return;
  void ac.resume();
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(190, t);
  osc.frequency.exponentialRampToValueAtTime(70, t + 0.08);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.14);
}
