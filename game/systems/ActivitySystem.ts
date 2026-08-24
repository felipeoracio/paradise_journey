import { Data } from './DataRegistry';
import { GameState } from './GameState';
import { evaluate } from './Conditions';
import { applyEffects, type EffectReport } from './Effects';
import type { ActivityDef } from './types';

/**
 * Spiritual activities: reading, prayer, association, ministry, family worship,
 * helping someone. Ordinary life (work, rest, recreation) is never punished by
 * the system itself — only accumulated priorities move vulnerabilities.
 */
class ActivitySystem {
  available(activityId: string): { ok: boolean; reason?: string } {
    const def = Data.activity(activityId);
    if (!def) return { ok: false, reason: 'ui.activity_unknown' };
    if (def.requires && !evaluate(def.requires)) return { ok: false, reason: 'ui.activity_locked' };
    const lastSlot = GameState.data.flags[`activity_slot_${activityId}`];
    if (typeof lastSlot === 'number' && def.cooldown) {
      const now = this.absoluteSlot();
      if (now - lastSlot < def.cooldown) return { ok: false, reason: 'ui.activity_cooldown' };
    }
    return { ok: true };
  }

  perform(activityId: string): EffectReport | null {
    const def = Data.activity(activityId);
    if (!def) return null;
    if (!this.available(activityId).ok) return null;
    GameState.setFlag(`activity_slot_${activityId}`, this.absoluteSlot());
    const report = applyEffects(def.effects, `activity:${activityId}`);
    if (def.timeCost) {
      applyEffects({ advanceTime: def.timeCost }, `activity_time:${activityId}`);
    }
    return report;
  }

  timesCompleted(activityId: string): number {
    return GameState.data.completedActivities[activityId] ?? 0;
  }

  all(): ActivityDef[] {
    return Data.activities;
  }

  private absoluteSlot(): number {
    return GameState.data.day * 3 + GameState.data.timeSlot;
  }
}

export const Activities = new ActivitySystem();
