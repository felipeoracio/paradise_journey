import { Data } from './DataRegistry';
import { GameState } from './GameState';
import { evaluate } from './Conditions';
import type { AchievementDef, Condition } from './types';

type StatCondition = { stat: string; min: number };

function isStatCondition(c: AchievementDef['condition']): c is StatCondition {
  return typeof (c as StatCondition).stat === 'string';
}

class AchievementSystem {
  private statValue(name: string): number {
    const s = GameState.data;
    switch (name) {
      case 'methodsDiscovered':
        return GameState.discoveredMethodCount();
      case 'methodsIdentified':
        return s.stats.methodsIdentified;
      case 'scripturesUnlocked':
        return s.scripturesUnlocked.length;
      case 'chainsBroken':
        return s.stats.chainsBroken;
      case 'peopleHelped':
        return s.stats.peopleHelped;
      case 'encountersResolved':
        return s.stats.encountersResolved;
      default:
        return 0;
    }
  }

  /** Evaluates every achievement; returns the ids newly unlocked. */
  check(): string[] {
    const unlocked: string[] = [];
    for (const def of Data.achievements) {
      if (GameState.data.achievements.includes(def.id)) continue;
      const passed = isStatCondition(def.condition)
        ? this.statValue(def.condition.stat) >= def.condition.min
        : evaluate(def.condition as Condition);
      if (passed && GameState.unlockAchievement(def.id)) unlocked.push(def.id);
    }
    return unlocked;
  }

  grant(id: string): boolean {
    return GameState.unlockAchievement(id);
  }

  progress(): { earned: number; total: number } {
    return { earned: GameState.data.achievements.length, total: Data.achievements.length };
  }
}

export const Achievements = new AchievementSystem();
