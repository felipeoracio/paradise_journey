import { GameState } from '../systems/GameState';

type ThemeName = 'neutral' | 'warped' | 'low_drone' | 'inner' | 'crowd' | 'warm';

/**
 * Procedural WebAudio — no audio assets required for the vertical slice.
 * Each method carries an `audioTheme`, so the ambience shifts with the attack.
 * Everything is created lazily after the first touch (mobile autoplay policy).
 */
class AudioSystem {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private currentTheme: ThemeName | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.06;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Called from the first user gesture. */
  unlock(): void {
    this.ensure();
  }

  setTheme(theme: string): void {
    const name = (['neutral', 'warped', 'low_drone', 'inner', 'crowd', 'warm'] as ThemeName[]).includes(theme as ThemeName)
      ? (theme as ThemeName)
      : 'neutral';
    if (name === this.currentTheme) return;
    this.currentTheme = name;
    if (!GameState.data.settings.music) return;
    const ctx = this.ensure();
    if (!ctx || !this.musicGain) return;

    this.stopOscillators();
    const chords: Record<ThemeName, number[]> = {
      neutral: [196, 261.6, 329.6],
      warm: [174.6, 220, 277.2],
      warped: [185, 233.1, 311.1],
      low_drone: [110, 164.8, 196],
      inner: [130.8, 155.6, 207.7],
      crowd: [146.8, 220, 293.7],
    };
    for (const freq of chords[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = name === 'warped' ? 'sawtooth' : 'sine';
      osc.frequency.value = freq;
      gain.gain.value = 0.34;
      osc.connect(gain).connect(this.musicGain);
      osc.start();
      this.oscillators.push(osc);
    }
  }

  /** Short UI blip. */
  sfx(kind: 'select' | 'confirm' | 'warn' | 'reward'): void {
    if (!GameState.data.settings.sfx) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const freqs: Record<string, number> = { select: 440, confirm: 587.3, warn: 196, reward: 659.3 };
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freqs[kind] ?? 440;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  }

  setMusicEnabled(enabled: boolean): void {
    if (!enabled) {
      this.stopOscillators();
      this.currentTheme = null;
    } else if (this.currentTheme) {
      const theme = this.currentTheme;
      this.currentTheme = null;
      this.setTheme(theme);
    }
  }

  private stopOscillators(): void {
    for (const osc of this.oscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        /* already stopped */
      }
    }
    this.oscillators = [];
  }
}

export const Audio = new AudioSystem();
