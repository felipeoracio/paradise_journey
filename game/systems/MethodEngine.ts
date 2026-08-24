import { Data } from './DataRegistry';
import { GameState } from './GameState';
import { Chains } from './ChainSystem';
import { Relationships } from './RelationshipSystem';
import type { MethodDef, QualityId } from './types';

export interface DifficultyBreakdown {
  methodKey: string;
  base: number;
  vulnerability: number;
  exposure: number;
  chainEscalation: number;
  primaryCounter: { id: QualityId; value: number; applied: number };
  secondaryCounter: { id: QualityId; value: number; applied: number };
  strengthBonus: number;
  companionRelief: number;
  final: number;
  band: 'easy' | 'medium' | 'hard' | 'severe';
  potentialNext: string[];
}

/**
 * Encounter difficulty is contextual, never "more enemy HP":
 *
 *   base difficulty
 * + player vulnerability to this method
 * + character archetype exposure
 * + active chain escalation
 * - primary spiritual counter (full weight)
 * - secondary spiritual counter (half weight)
 * - spiritual strength margin
 * - companion relief
 * = final difficulty
 */
class MethodEngineImpl {
  difficulty(methodKey: string): DifficultyBreakdown {
    const def = Data.method(methodKey);
    const base = def?.difficulty ?? 50;
    const vulnerability = GameState.vulnerability(methodKey);
    const character = Data.character(GameState.data.characterId);
    const exposureMult = character?.exposure[methodKey] ?? 1;
    const exposure = Math.round(base * (exposureMult - 1));
    const chainEscalation = Chains.escalationFor(methodKey);

    const primaryId = (def?.primaryCounter ?? 'faith') as QualityId;
    const secondaryId = (def?.secondaryCounter ?? 'endurance') as QualityId;
    const bonuses = Relationships.companionQualityBonus();
    const primaryValue = GameState.quality(primaryId) + (bonuses[primaryId] ?? 0);
    const secondaryValue = GameState.quality(secondaryId) + (bonuses[secondaryId] ?? 0);
    const primaryApplied = Math.round(primaryValue * 0.6);
    const secondaryApplied = Math.round(secondaryValue * 0.25);

    const strengthBonus = Math.round((GameState.data.spiritualStrength - 50) * 0.2);
    const companionRelief = Relationships.companionRelief(methodKey);

    const final = clampScore(
      base +
        vulnerability +
        exposure +
        chainEscalation -
        primaryApplied -
        secondaryApplied -
        strengthBonus -
        companionRelief,
    );

    return {
      methodKey,
      base,
      vulnerability,
      exposure,
      chainEscalation,
      primaryCounter: { id: primaryId, value: primaryValue, applied: primaryApplied },
      secondaryCounter: { id: secondaryId, value: secondaryValue, applied: secondaryApplied },
      strengthBonus,
      companionRelief,
      final,
      band: band(final),
      potentialNext: def?.chainNext ?? [],
    };
  }

  /** Records an encounter with a method and (optionally) whether it was resisted. */
  record(methodKey: string, outcome: 'resisted' | 'yielded' | 'neutral'): void {
    const rec = GameState.methodRecord(methodKey);
    rec.encounters += 1;
    if (outcome === 'resisted') rec.resisted += 1;
    if (outcome === 'yielded') rec.yielded += 1;
    GameState.touch();
  }

  /** Applies a method's authored consequences when the player yields to it. */
  applyYield(methodKey: string): void {
    const def = Data.method(methodKey);
    if (!def) return;
    for (const effect of def.effects) {
      if (effect.quality) GameState.addQuality(effect.quality, effect.delta);
      if (effect.vulnerability) GameState.addVulnerability(effect.vulnerability, effect.delta);
    }
  }

  discovered(): MethodDef[] {
    return Data.methods.filter((m) => GameState.isMethodDiscovered(m.key));
  }

  progress(): { found: number; total: number } {
    return { found: GameState.discoveredMethodCount(), total: Data.totalMethods };
  }
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function band(v: number): DifficultyBreakdown['band'] {
  if (v < 25) return 'easy';
  if (v < 50) return 'medium';
  if (v < 75) return 'hard';
  return 'severe';
}

export const MethodEngine = new MethodEngineImpl();
