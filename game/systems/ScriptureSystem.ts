import { Data } from './DataRegistry';
import { GameState } from './GameState';
import type { ScriptureDef } from './types';

/**
 * Scriptures are tools the player has actually found — never a list of
 * "the one correct verse". Several unlocked scriptures can fit a situation.
 */
class ScriptureSystem {
  unlocked(): ScriptureDef[] {
    return Data.scriptures.filter((s) => GameState.hasScripture(s.id));
  }

  /** Unlocked scriptures offered to the player during an encounter. */
  optionsFor(filter: { methods?: string[]; topics?: string[] }): ScriptureDef[] {
    const unlocked = this.unlocked();
    if (!filter.methods && !filter.topics) return unlocked;
    // Fitting ones first, then the rest — the player still gets to choose wrongly.
    const fits = unlocked.filter((s) => this.fits(s, filter));
    const rest = unlocked.filter((s) => !this.fits(s, filter));
    return [...fits, ...rest];
  }

  fits(scripture: ScriptureDef, filter: { methods?: string[]; topics?: string[] }): boolean {
    const byMethod = filter.methods?.some((m) => scripture.methods.includes(m)) ?? false;
    const byTopic = filter.topics?.some((t) => scripture.topics.includes(t)) ?? false;
    return byMethod || byTopic;
  }

  progress(): { found: number; total: number } {
    return { found: GameState.data.scripturesUnlocked.length, total: Data.scriptures.length };
  }

  /** Scriptures tied to a method, split into found / not yet found. */
  forMethod(methodKey: string): { found: ScriptureDef[]; total: number } {
    const all = Data.scriptures.filter((s) => s.methods.includes(methodKey));
    return { found: all.filter((s) => GameState.hasScripture(s.id)), total: all.length };
  }
}

export const Scriptures = new ScriptureSystem();
