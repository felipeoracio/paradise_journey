import { PALETTES, THEME_FILTERS, blend, conditionFilter, type ThemeFilter } from '../art/palettes';
import type { InteractableDef, LocationDef, VisualTheme } from '../systems/types';

export interface Actor {
  id: string;
  x: number;
  facing: 1 | -1;
  moving: boolean;
  kind: 'player' | 'npc';
  labelKey?: string;
  portrait?: string;
}

/** Horizon position. Portrait phones need a higher ground line or the scene
 *  reads as one large empty sky. */
const GROUND_Y_PORTRAIT = 0.66;
const GROUND_Y_LANDSCAPE = 0.78;

/**
 * Canvas renderer for placeholder 2D art: gradient sky, parallax bands,
 * simple prop shapes and two-frame walk animation. Everything is procedural,
 * so no binary assets are needed until real art exists (Rule 2).
 */
export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  width = 0;
  height = 0;
  cameraX = 0;
  private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.resize();
  }

  /** Y of the ground line in CSS pixels. */
  private get groundY(): number {
    const ratio = this.height > this.width ? GROUND_Y_PORTRAIT : GROUND_Y_LANDSCAPE;
    return this.height * ratio;
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  draw(
    location: LocationDef,
    actors: Actor[],
    playerX: number,
    strength: number,
    theme: VisualTheme,
    dt: number,
    reduceMotion: boolean,
  ): void {
    this.time += dt;
    const ctx = this.ctx;
    const filter = blend(conditionFilter(strength), THEME_FILTERS[theme] ?? THEME_FILTERS.neutral, 0.5);
    const palette = PALETTES[location.palette] ?? PALETTES.street;

    this.cameraX = clamp(playerX - this.width / 2, 0, Math.max(0, location.width - this.width));

    ctx.clearRect(0, 0, this.width, this.height);
    this.drawSky(palette.sky, filter);
    this.drawParallax(palette, filter, reduceMotion);
    this.drawGround(palette, filter);

    for (const item of location.interactables) {
      this.drawProp(item, palette, filter);
    }
    for (const actor of actors) {
      this.drawActor(actor, palette, filter, reduceMotion);
    }
    this.drawVignette(filter);
  }

  private drawSky(colors: [string, string], f: ThemeFilter): void {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, this.groundY);
    grad.addColorStop(0, shade(colors[0], f));
    grad.addColorStop(1, shade(colors[1], f));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  private drawParallax(palette: { prop: string }, f: ThemeFilter, reduceMotion: boolean): void {
    const ctx = this.ctx;
    const groundY = this.groundY;
    const drift = reduceMotion ? 0 : Math.sin(this.time * 0.4) * f.drift * 4;
    ctx.globalAlpha = 0.35 * (1 - f.emptiness * 0.6);
    ctx.fillStyle = shade(palette.prop, f);
    const bandOffset = -this.cameraX * 0.3;
    for (let i = -1; i < 14; i += 1) {
      const w = 90 + ((i * 37) % 60);
      const h = 60 + ((i * 53) % 110);
      const x = bandOffset + i * 160 + drift;
      if (x > this.width || x + w < 0) continue;
      ctx.fillRect(x, groundY - h, w, h);
    }
    ctx.globalAlpha = 1;
  }

  private drawGround(palette: { ground: string; groundLine: string }, f: ThemeFilter): void {
    const ctx = this.ctx;
    const groundY = this.groundY;
    ctx.fillStyle = shade(palette.ground, f);
    ctx.fillRect(0, groundY, this.width, this.height - groundY);
    ctx.strokeStyle = shade(palette.groundLine, f);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(this.width, groundY);
    ctx.stroke();
  }

  private drawProp(item: InteractableDef, palette: { prop: string; propAlt: string; accent: string }, f: ThemeFilter): void {
    if (item.sprite === 'none') return;
    const ctx = this.ctx;
    const x = item.x - this.cameraX;
    if (x < -160 || x > this.width + 160) return;
    const groundY = this.groundY;
    const h = item.type === 'door' ? 110 : 70;
    const w = item.type === 'door' ? 60 : 54;
    ctx.fillStyle = shade(item.type === 'door' ? palette.propAlt : palette.prop, f);
    ctx.fillRect(x - w / 2, groundY - h, w, h);
    ctx.fillStyle = shade(palette.accent, f);
    ctx.fillRect(x - w / 2, groundY - h, w, 6);
  }

  private drawActor(actor: Actor, palette: { propAlt: string; accent: string }, f: ThemeFilter, reduceMotion: boolean): void {
    const ctx = this.ctx;
    const x = actor.x - this.cameraX;
    if (x < -80 || x > this.width + 80) return;
    const groundY = this.groundY;
    const bob = actor.moving && !reduceMotion ? Math.abs(Math.sin(this.time * 9)) * 5 : 0;
    const h = 84;
    const w = 26;
    const top = groundY - h - bob;

    ctx.fillStyle = actor.kind === 'player' ? shade(palette.accent, f) : shade(palette.propAlt, f);
    ctx.fillRect(x - w / 2, top + 20, w, h - 20);
    ctx.beginPath();
    ctx.arc(x, top + 12, 13, 0, Math.PI * 2);
    ctx.fill();

    // legs: two-frame walk cycle
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    const swing = actor.moving && !reduceMotion ? Math.sin(this.time * 9) * 7 : 0;
    ctx.fillRect(x - 9 + swing, groundY - 18 - bob, 7, 18);
    ctx.fillRect(x + 2 - swing, groundY - 18 - bob, 7, 18);

    // facing marker
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(x + actor.facing * 8 - 2, top + 8, 4, 4);
  }

  private drawVignette(f: ThemeFilter): void {
    if (f.vignette <= 0.01) return;
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.25,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.75,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.75, f.vignette)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  screenX(worldX: number): number {
    return worldX - this.cameraX;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Applies saturation/brightness of the current spiritual + method theme. */
function shade(hex: string, f: ThemeFilter): string {
  const { r, g, b } = hexToRgb(hex);
  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = (c: number) => gray + (c - gray) * f.saturation;
  const adj = (c: number) => clamp(Math.round(sat(c) * f.brightness), 0, 255);
  return `rgb(${adj(r)}, ${adj(g)}, ${adj(b)})`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const value = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}
