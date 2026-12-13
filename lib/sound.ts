"use client";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
}

/** Must be called from a user gesture once (browser autoplay policy). */
export async function unlockAudio(): Promise<boolean> {
  const a = audio();
  if (!a) return false;
  if (a.state === "suspended") await a.resume();
  return a.state === "running";
}

export function audioUnlocked(): boolean {
  return ctx?.state === "running";
}

function tone(a: AudioContext, freq: number, start: number, dur: number, gain = 0.25, type: OscillatorType = "sine") {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(a.destination);
  o.start(start);
  o.stop(start + dur + 0.05);
}

/** Three-note rising chime for new kitchen orders. */
export function playNewOrderChime() {
  const a = audio();
  if (!a || a.state !== "running") return;
  const t = a.currentTime;
  tone(a, 659.25, t, 0.35);
  tone(a, 830.61, t + 0.16, 0.35);
  tone(a, 987.77, t + 0.32, 0.6, 0.3);
  tone(a, 1318.5, t + 0.32, 0.6, 0.08, "triangle");
}

/** Short double beep for waiter calls / alerts. */
export function playAlertBeep() {
  const a = audio();
  if (!a || a.state !== "running") return;
  const t = a.currentTime;
  tone(a, 880, t, 0.15, 0.2, "square");
  tone(a, 880, t + 0.22, 0.15, 0.2, "square");
}
