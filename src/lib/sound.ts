"use client";

/**
 * Plays a short, crisp POS barcode scanner beep using Web Audio API
 * if the user has sound alerts enabled.
 */
export function playScanBeep() {
  if (typeof window === "undefined") return;
  try {
    const prefs = window.localStorage.getItem("sreerama_user_prefs");
    if (prefs) {
      const parsed = JSON.parse(prefs);
      if (parsed.sound_alerts === false) return;
    }

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof window.AudioContext })
        .webkitAudioContext;

    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime); // 880 Hz (A5 pitch)
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch {
    // Audio context may fail if audio is not permitted by browser gesture
  }
}
