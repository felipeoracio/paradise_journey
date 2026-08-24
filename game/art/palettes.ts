import type { VisualTheme } from '../systems/types';

export interface Palette {
  sky: [string, string];
  ground: string;
  groundLine: string;
  prop: string;
  propAlt: string;
  accent: string;
}

/** Placeholder art: flat shapes drawn from palettes, no image assets required. */
export const PALETTES: Record<string, Palette> = {
  home: { sky: ['#2a2440', '#4a3f63'], ground: '#3b3350', groundLine: '#584a75', prop: '#8a7bb5', propAlt: '#c9b6f0', accent: '#ffd479' },
  street: { sky: ['#1d3557', '#457b9d'], ground: '#2f3e56', groundLine: '#4d6382', prop: '#7f9cc0', propAlt: '#a8dadc', accent: '#f1c453' },
  school: { sky: ['#22333b', '#3e5c62'], ground: '#2b3a40', groundLine: '#48626b', prop: '#7d9aa3', propAlt: '#c2dfe3', accent: '#e6b566' },
  park: { sky: ['#1f4034', '#3f7d5c'], ground: '#2c4a3a', groundLine: '#446b53', prop: '#6fa287', propAlt: '#b7e4c7', accent: '#f2cc8f' },
  hall: { sky: ['#2b2f4a', '#4c5680'], ground: '#343a5c', groundLine: '#525c8a', prop: '#8d97c9', propAlt: '#d5dbff', accent: '#ffe08a' },
  paradise: { sky: ['#2b6b4f', '#8ed6a8'], ground: '#3d8a5f', groundLine: '#5fb37f', prop: '#9fe0b5', propAlt: '#e8fff0', accent: '#ffe9a8' },
};

/**
 * Method-specific visual language (Step 30). Values are applied as a subtle
 * post-pass over the scene — never a literal supernatural overlay.
 */
export interface ThemeFilter {
  saturation: number;
  brightness: number;
  vignette: number;
  drift: number;
  clutter: number;
  emptiness: number;
}

export const THEME_FILTERS: Record<VisualTheme, ThemeFilter> = {
  neutral: { saturation: 1, brightness: 1, vignette: 0.1, drift: 0, clutter: 0, emptiness: 0 },
  distorted: { saturation: 0.9, brightness: 0.98, vignette: 0.25, drift: 1.2, clutter: 0.3, emptiness: 0 },
  muted: { saturation: 0.55, brightness: 0.85, vignette: 0.35, drift: 0.2, clutter: 0, emptiness: 0.2 },
  empty: { saturation: 0.7, brightness: 0.9, vignette: 0.4, drift: 0, clutter: 0, emptiness: 0.75 },
  bright: { saturation: 1.25, brightness: 1.12, vignette: 0.05, drift: 0.4, clutter: 0.5, emptiness: 0 },
  tense: { saturation: 0.85, brightness: 0.92, vignette: 0.45, drift: 0.8, clutter: 0.2, emptiness: 0 },
  busy: { saturation: 1.1, brightness: 1.02, vignette: 0.15, drift: 1.6, clutter: 0.9, emptiness: 0 },
};

/** Spiritual condition shifts the scene subtly: clear when strong, muted when low. */
export function conditionFilter(strength: number): ThemeFilter {
  const t = Math.max(0, Math.min(1, strength / 100));
  return {
    saturation: 0.55 + t * 0.5,
    brightness: 0.82 + t * 0.22,
    vignette: 0.45 - t * 0.33,
    drift: (1 - t) * 0.8,
    clutter: (1 - t) * 0.5,
    emptiness: (1 - t) * 0.3,
  };
}

export function blend(a: ThemeFilter, b: ThemeFilter, weight = 0.5): ThemeFilter {
  const mix = (x: number, y: number) => x * (1 - weight) + y * weight;
  return {
    saturation: mix(a.saturation, b.saturation),
    brightness: mix(a.brightness, b.brightness),
    vignette: mix(a.vignette, b.vignette),
    drift: mix(a.drift, b.drift),
    clutter: mix(a.clutter, b.clutter),
    emptiness: mix(a.emptiness, b.emptiness),
  };
}
