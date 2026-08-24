import { GameState } from './GameState';
import type { Condition, NumericRange, QualityId } from './types';

function inRange(value: number, range: NumericRange): boolean {
  if (range.min !== undefined && value < range.min) return false;
  if (range.max !== undefined && value > range.max) return false;
  return true;
}

/**
 * Pure, data-driven gate used by dialogue choices, encounters, objectives,
 * chapter completion, achievements and chain breaking.
 * An undefined condition always passes.
 */
export function evaluate(condition?: Condition): boolean {
  if (!condition) return true;
  const s = GameState.data;

  if (condition.flags) {
    for (const [name, expected] of Object.entries(condition.flags)) {
      const actual = s.flags[name];
      if (expected === false || expected === undefined) {
        if (actual !== undefined && actual !== false) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
  }

  if (condition.flagRanges) {
    for (const [name, range] of Object.entries(condition.flagRanges)) {
      const raw = s.flags[name];
      const value = typeof raw === 'number' ? raw : 0;
      if (!inRange(value, range)) return false;
    }
  }

  if (condition.qualities) {
    for (const [id, range] of Object.entries(condition.qualities)) {
      if (!range) continue;
      if (!inRange(GameState.quality(id as QualityId), range)) return false;
    }
  }

  if (condition.spiritualStrength && !inRange(s.spiritualStrength, condition.spiritualStrength)) {
    return false;
  }

  if (condition.vulnerabilities) {
    for (const [key, range] of Object.entries(condition.vulnerabilities)) {
      if (!inRange(GameState.vulnerability(key), range)) return false;
    }
  }

  if (condition.relationships) {
    for (const [npc, range] of Object.entries(condition.relationships)) {
      if (!inRange(GameState.relationship(npc).level, range)) return false;
    }
  }

  if (condition.methodsDiscovered) {
    for (const key of condition.methodsDiscovered) {
      if (!GameState.isMethodDiscovered(key)) return false;
    }
  }

  if (condition.scripturesUnlocked) {
    for (const id of condition.scripturesUnlocked) {
      if (!GameState.hasScripture(id)) return false;
    }
  }

  if (condition.encountersCompleted) {
    for (const id of condition.encountersCompleted) {
      if (!s.completedEncounters.includes(id)) return false;
    }
  }

  if (condition.chain) {
    const chain = s.chains[condition.chain.id];
    if (condition.chain.active !== undefined) {
      const isActive = !!chain?.active;
      if (isActive !== condition.chain.active) return false;
    }
    if (condition.chain.stage) {
      if (!chain || !inRange(chain.stage, condition.chain.stage)) return false;
    }
    if (condition.chain.active === undefined && condition.chain.stage === undefined && !chain) {
      return false;
    }
  }

  if (condition.companion && !GameState.hasCompanion(condition.companion)) return false;
  if (condition.chapter && s.currentChapter !== condition.chapter) return false;
  if (condition.timeOfDay && !condition.timeOfDay.includes(String(s.timeSlot))) return false;

  if (condition.not && evaluate(condition.not)) return false;
  if (condition.any && condition.any.length > 0) {
    if (!condition.any.some((c) => evaluate(c))) return false;
  }

  return true;
}
