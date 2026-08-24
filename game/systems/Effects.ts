import { Data } from './DataRegistry';
import { bus, EVENTS } from './EventBus';
import { GameState } from './GameState';
import { Chains } from './ChainSystem';
import { Achievements } from './Achievements';
import type { Effects, QualityId } from './types';

export interface EffectLine {
  /** i18n key of the label. */
  key: string;
  params?: Record<string, string | number>;
  delta?: number;
  kind: 'quality' | 'strength' | 'vulnerability' | 'relationship' | 'method' | 'scripture' | 'chain' | 'note' | 'achievement' | 'companion';
}

export interface EffectReport {
  lines: EffectLine[];
  /** Effects that were applied but deliberately not shown (delayed consequences). */
  hiddenCount: number;
  crisis: boolean;
}

function isHidden(effects: Effects, group: string): boolean {
  const h = effects.hidden;
  if (!h) return false;
  return h.includes('all') || h.includes(group);
}

/**
 * The one place where a data-authored `Effects` object becomes state change.
 * Used by dialogue choices, dialogue nodes, activities, interactables,
 * chapters and chain stages alike.
 */
export function applyEffects(effects: Effects | undefined, source = 'unknown'): EffectReport {
  const report: EffectReport = { lines: [], hiddenCount: 0, crisis: false };
  if (!effects) return report;

  const push = (line: EffectLine, group: string) => {
    if (isHidden(effects, group)) report.hiddenCount += 1;
    else report.lines.push(line);
  };

  if (effects.qualities) {
    for (const [id, delta] of Object.entries(effects.qualities)) {
      if (!delta) continue;
      const applied = GameState.addQuality(id as QualityId, delta);
      if (applied !== 0) {
        push({ key: `quality.${id}.name`, delta: applied, kind: 'quality' }, 'qualities');
      }
    }
  }

  if (effects.spiritualStrength) {
    const applied = GameState.addStrength(effects.spiritualStrength);
    if (applied !== 0) {
      push({ key: 'ui.spiritual_strength', delta: applied, kind: 'strength' }, 'strength');
    }
  }

  if (effects.vulnerabilities) {
    for (const [key, delta] of Object.entries(effects.vulnerabilities)) {
      if (!delta) continue;
      const applied = GameState.addVulnerability(key, delta);
      if (applied !== 0) {
        push(
          { key: 'ui.vulnerability_to', params: { method: `method.${key}.name` }, delta: applied, kind: 'vulnerability' },
          'vulnerabilities',
        );
      }
    }
  }

  if (effects.relationships) {
    for (const [npcId, delta] of Object.entries(effects.relationships)) {
      if (!delta) continue;
      GameState.addRelationship(npcId, delta);
      const npc = Data.npc(npcId);
      push(
        { key: 'ui.relationship_with', params: { name: npc ? npc.nameKey : `npc.${npcId}.name` }, delta, kind: 'relationship' },
        'relationships',
      );
    }
  }

  if (effects.flags) {
    for (const [name, value] of Object.entries(effects.flags)) GameState.setFlag(name, value);
    if (isHidden(effects, 'flags')) report.hiddenCount += Object.keys(effects.flags).length;
  }

  if (effects.discoverMethods) {
    for (const key of effects.discoverMethods) {
      if (GameState.discoverMethod(key)) {
        push({ key: 'ui.method_identified', params: { method: `method.${key}.name` }, kind: 'method' }, 'methods');
      }
    }
  }

  if (effects.unlockScriptures) {
    for (const id of effects.unlockScriptures) {
      if (GameState.unlockScripture(id)) {
        push({ key: 'ui.scripture_found', params: { ref: `scripture.${id}.ref` }, kind: 'scripture' }, 'scriptures');
      }
    }
  }

  if (effects.discoverScriptureFrom) {
    const { topics, methods, count = 1 } = effects.discoverScriptureFrom;
    const pool = Data.scripturesFor({ topics, methods }).filter((s) => !GameState.hasScripture(s.id));
    for (let i = 0; i < count && pool.length > 0; i += 1) {
      const pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      if (GameState.unlockScripture(pick.id)) {
        push({ key: 'ui.scripture_found', params: { ref: `scripture.${pick.id}.ref` }, kind: 'scripture' }, 'scriptures');
      }
    }
  }

  if (effects.addCompanion) {
    GameState.addCompanion(effects.addCompanion);
    const npc = Data.npc(effects.addCompanion);
    push({ key: 'ui.companion_joined', params: { name: npc ? npc.nameKey : effects.addCompanion }, kind: 'companion' }, 'companions');
  }
  if (effects.removeCompanion) GameState.removeCompanion(effects.removeCompanion);

  if (effects.unlockEncounters) {
    for (const id of effects.unlockEncounters) {
      if (!GameState.data.unlockedEncounters.includes(id)) GameState.data.unlockedEncounters.push(id);
    }
  }

  if (effects.completeActivity) {
    const s = GameState.data;
    s.completedActivities[effects.completeActivity] =
      (s.completedActivities[effects.completeActivity] ?? 0) + 1;
    if (effects.completeActivity === 'helping_someone') s.stats.peopleHelped += 1;
  }

  if (effects.startChain) {
    if (Chains.start(effects.startChain)) {
      const chain = Data.chain(effects.startChain);
      if (chain && !isHidden(effects, 'chain')) {
        report.lines.push({ key: 'ui.chain_started', kind: 'chain' });
      }
    }
  }
  if (effects.advanceChain) {
    const advanced = Chains.advance(effects.advanceChain);
    if (advanced && !isHidden(effects, 'chain')) {
      report.lines.push({ key: 'ui.chain_deepens', kind: 'chain' });
    }
  }
  if (effects.breakChain) {
    if (Chains.break(effects.breakChain)) {
      report.lines.push({ key: 'ui.chain_broken', kind: 'chain' });
    }
  }

  if (effects.advanceTime) {
    GameState.data.timeSlot += effects.advanceTime;
    while (GameState.data.timeSlot > 2) {
      GameState.data.timeSlot -= 3;
      GameState.data.day += 1;
      GameState.setFlag('prayed_today', false);
    }
    bus.emit(EVENTS.TIME_ADVANCED, GameState.data.timeSlot);
  }

  if (effects.noteKey) report.lines.push({ key: effects.noteKey, kind: 'note' });

  if (effects.achievements) {
    for (const id of effects.achievements) Achievements.grant(id);
  }

  Achievements.check();

  if (GameState.data.spiritualStrength <= 0 && !GameState.data.flags['in_crisis']) {
    report.crisis = true;
    GameState.setFlag('in_crisis', true);
    bus.emit(EVENTS.CRISIS_TRIGGERED, source);
  } else if (GameState.data.spiritualStrength > 20) {
    GameState.setFlag('in_crisis', false);
  }

  GameState.touch();
  return report;
}
