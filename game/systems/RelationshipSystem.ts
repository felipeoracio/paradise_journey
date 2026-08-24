import { Data } from './DataRegistry';
import { GameState } from './GameState';
import type { NpcDef, QualityId, QualityMap } from './types';

/** NPC relationships and Christian companions. */
class RelationshipSystem {
  /** Seeds starting relationship values for every important NPC. */
  initialize(): void {
    for (const npc of Data.npcs) {
      const rel = GameState.relationship(npc.id);
      if (rel.interactions === 0 && rel.level === 0) {
        rel.level = npc.startingRelationship;
        rel.trust = npc.startingTrust;
      }
    }
    GameState.touch();
  }

  noteInteraction(npcId: string): void {
    GameState.relationship(npcId).interactions += 1;
    GameState.touch();
  }

  companions(): NpcDef[] {
    return GameState.data.companions
      .map((id) => Data.npc(id))
      .filter((n): n is NpcDef => Boolean(n));
  }

  /** Vulnerability reduction supplied by travelling companions. */
  companionRelief(methodKey: string): number {
    let relief = 0;
    for (const npc of this.companions()) {
      relief += npc.companion?.reduces[methodKey] ?? 0;
    }
    return relief;
  }

  companionQualityBonus(): Partial<QualityMap> {
    const total: Partial<QualityMap> = {};
    for (const npc of this.companions()) {
      for (const [id, value] of Object.entries(npc.companion?.qualityBonus ?? {})) {
        const key = id as QualityId;
        total[key] = (total[key] ?? 0) + (value as number);
      }
    }
    return total;
  }

  /** Whether an NPC is close enough to show up for the player in a hard moment. */
  supportAvailable(npcId: string): boolean {
    return GameState.relationship(npcId).level >= 20 || GameState.hasCompanion(npcId);
  }
}

export const Relationships = new RelationshipSystem();
