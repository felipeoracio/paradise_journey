import { Data } from '../systems/DataRegistry';
import { bus, EVENTS } from '../systems/EventBus';
import { GameState } from '../systems/GameState';
import { evaluate } from '../systems/Conditions';
import { applyEffects, type EffectLine, type EffectReport } from '../systems/Effects';
import { MethodEngine, type DifficultyBreakdown } from '../systems/MethodEngine';
import { Chains } from '../systems/ChainSystem';
import { Chapters } from '../systems/ChapterManager';
import { Scriptures } from '../systems/ScriptureSystem';
import { Save } from '../save/SaveSystem';
import type { ChoiceDef, DialogueNode, EncounterDef, ScriptureDef } from '../systems/types';

export interface PresentedChoice {
  choice: ChoiceDef;
  locked: boolean;
  lockedHint?: string;
}

export interface EncounterResult {
  encounterId: string;
  titleKey: string;
  lines: EffectLine[];
  hiddenCount: number;
  resistScore: number;
  outcome: 'resisted' | 'yielded' | 'mixed';
  methodsIdentified: string[];
  chainBroken: string[];
  crisis: boolean;
}

/**
 * Runs one encounter's dialogue graph. Nothing about a specific encounter is
 * coded here — the engine only understands nodes, choices, conditions and effects.
 */
export class EncounterRun {
  readonly def: EncounterDef;
  private nodeMap = new Map<string, DialogueNode>();
  private nodeId: string;
  private collected: EffectLine[] = [];
  private hidden = 0;
  private identified: string[] = [];
  private crisis = false;
  finished = false;
  pendingScripture: { choice: ChoiceDef; options: ScriptureDef[] } | null = null;

  constructor(def: EncounterDef) {
    this.def = def;
    for (const n of def.nodes) this.nodeMap.set(n.id, n);
    this.nodeId = def.entry;

    GameState.setFlag('resist_score', 0);
    GameState.setFlag('scripture_fit', false);
    GameState.data.currentEncounter = def.id;

    if (def.primaryMethod) {
      MethodEngine.record(def.primaryMethod, 'neutral');
      bus.emit(EVENTS.METHOD_TRIGGERED, {
        method: def.primaryMethod,
        encounter: def.id,
        difficulty: this.difficulty(),
      });
    }
  }

  /* ------------------------- reading the graph ------------------------- */

  get node(): DialogueNode {
    return this.nodeMap.get(this.nodeId) ?? this.def.nodes[0];
  }

  /** Node text after conditional variants are resolved. */
  textKey(): string {
    const node = this.node;
    const variant = node.variants?.find((v) => evaluate(v.when));
    return variant ? variant.text : node.text;
  }

  /** The phase this node belongs to, for boss banners. */
  currentPhase(): { id: string; method: string; titleKey: string; index: number } | null {
    if (!this.def.phases) return null;
    let found: { id: string; method: string; titleKey: string; index: number } | null = null;
    this.def.phases.forEach((p, index) => {
      const start = this.def.nodes.findIndex((n) => n.id === p.entry);
      const here = this.def.nodes.findIndex((n) => n.id === this.nodeId);
      if (start >= 0 && here >= start) {
        found = { id: p.id, method: p.method, titleKey: p.titleKey, index };
      }
    });
    return found;
  }

  /** The method this beat is testing — phase method if present, else primary. */
  activeMethod(): string | undefined {
    return this.currentPhase()?.method ?? this.def.primaryMethod;
  }

  difficulty(): DifficultyBreakdown | null {
    const key = this.activeMethod();
    return key ? MethodEngine.difficulty(key) : null;
  }

  choices(): PresentedChoice[] {
    const node = this.node;
    if (!node.choices) return [];
    return node.choices
      .filter((c) => !c.requires || evaluate(c.requires))
      .map((c) => ({
        choice: c,
        locked: Boolean(c.requiresVisible) && !evaluate(c.requiresVisible!),
        lockedHint: c.lockedHint,
      }));
  }

  /* ------------------------- driving the graph ------------------------- */

  /** Advances a node without choices. Returns false when the encounter ended. */
  advance(): boolean {
    const node = this.node;
    this.applyNodeEffects(node);
    if (node.end) {
      this.finish();
      return false;
    }
    if (node.choices && node.choices.length > 0) return true;
    if (node.next && this.nodeMap.has(node.next)) {
      this.nodeId = node.next;
      return true;
    }
    this.finish();
    return false;
  }

  choose(choiceId: string): void {
    const presented = this.choices().find((p) => p.choice.id === choiceId);
    if (!presented || presented.locked) return;
    const choice = presented.choice;

    GameState.recordChoice(this.def.id, choice.id);

    if (choice.useScripture) {
      this.pendingScripture = {
        choice,
        options: Scriptures.optionsFor(choice.useScripture),
      };
      return;
    }

    this.resolveChoice(choice);
  }

  /** Completes a `useScripture` choice with the scripture the player recalled. */
  applyScripture(scriptureId: string): void {
    const pending = this.pendingScripture;
    if (!pending) return;
    const scripture = Data.scripture(scriptureId);
    const fits = scripture ? Scriptures.fits(scripture, pending.choice.useScripture ?? {}) : false;
    GameState.setFlag('scripture_fit', fits);
    if (scripture) {
      this.collected.push({
        key: 'ui.scripture_applied',
        params: { ref: `scripture.${scripture.id}.ref` },
        kind: 'scripture',
      });
    }
    if (!fits) {
      applyEffects({ qualities: { faith: 1 } }, `scripture_partial:${this.def.id}`);
    }
    this.pendingScripture = null;
    this.resolveChoice(pending.choice);
  }

  cancelScripture(): void {
    this.pendingScripture = null;
  }

  private resolveChoice(choice: ChoiceDef): void {
    if (typeof choice.resistance === 'number') {
      const current = Number(GameState.data.flags['resist_score'] ?? 0);
      GameState.setFlag('resist_score', current + choice.resistance);
    }

    if (choice.identifyMethod) this.handleIdentify(choice.identifyMethod);

    const report = applyEffects(choice.effects, `choice:${this.def.id}:${choice.id}`);
    this.absorb(report);

    if (choice.next && this.nodeMap.has(choice.next)) {
      this.nodeId = choice.next;
      const next = this.node;
      this.applyNodeEffects(next);
      if (next.end) this.finish();
    } else {
      this.finish();
    }
  }

  private handleIdentify(methodKey: string): void {
    const expected = this.activeMethod();
    const correct = expected ? methodKey === expected : true;
    if (correct) {
      GameState.data.stats.methodsIdentified += 1;
      GameState.methodRecord(methodKey).identified = true;
      const report = applyEffects(
        { discoverMethods: [methodKey], qualities: { wisdom: 2 }, noteKey: 'ui.identify_correct' },
        `identify:${this.def.id}`,
      );
      this.absorb(report);
      this.identified.push(methodKey);
    } else {
      this.collected.push({ key: 'ui.identify_wrong', kind: 'note' });
    }
  }

  private applyNodeEffects(node: DialogueNode): void {
    if (!node.effects) return;
    if (GameState.data.flags[`node_done_${this.def.id}_${node.id}`]) return;
    GameState.setFlag(`node_done_${this.def.id}_${node.id}`, true);
    this.absorb(applyEffects(node.effects, `node:${this.def.id}:${node.id}`));
  }

  private absorb(report: EffectReport): void {
    this.collected.push(...report.lines);
    this.hidden += report.hiddenCount;
    if (report.crisis) this.crisis = true;
  }

  /* ------------------------- finishing ------------------------- */

  private finish(): void {
    if (this.finished) return;
    this.finished = true;

    const s = GameState.data;
    if (!s.completedEncounters.includes(this.def.id)) s.completedEncounters.push(this.def.id);
    s.stats.encountersResolved += 1;
    s.currentEncounter = null;

    this.absorb(applyEffects(this.def.onComplete, `encounter_complete:${this.def.id}`));

    if (this.def.followUp && !s.unlockedEncounters.includes(this.def.followUp)) {
      s.unlockedEncounters.push(this.def.followUp);
    }

    const resistScore = Number(s.flags['resist_score'] ?? 0);
    const method = this.def.primaryMethod;
    if (method) {
      MethodEngine.record(method, resistScore > 0 ? 'resisted' : resistScore < 0 ? 'yielded' : 'neutral');
    }

    Chains.checkBreakConditions();
    Chapters.refresh();
    Save.write('auto');
  }

  result(): EncounterResult {
    const resistScore = Number(GameState.data.flags['resist_score'] ?? 0);
    return {
      encounterId: this.def.id,
      titleKey: this.def.titleKey,
      lines: dedupe(this.collected),
      hiddenCount: this.hidden,
      resistScore,
      outcome: resistScore > 0 ? 'resisted' : resistScore < 0 ? 'yielded' : 'mixed',
      methodsIdentified: this.identified,
      chainBroken: GameState.data.brokenChains.slice(),
      crisis: this.crisis,
    };
  }
}

function dedupe(lines: EffectLine[]): EffectLine[] {
  const seen = new Set<string>();
  const out: EffectLine[] = [];
  for (const line of lines) {
    const id = `${line.kind}|${line.key}|${JSON.stringify(line.params ?? {})}|${line.delta ?? ''}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(line);
  }
  return out;
}

/** Encounter availability + start. */
class EncounterService {
  start(encounterId: string): EncounterRun | null {
    const def = Data.encounter(encounterId);
    if (!def) return null;
    return new EncounterRun(def);
  }

  isAvailable(def: EncounterDef): boolean {
    const s = GameState.data;
    if (!def.repeatable && s.completedEncounters.includes(def.id)) return false;
    if (def.chapter && def.chapter !== s.currentChapter) return false;
    if (def.trigger === 'story' && !s.unlockedEncounters.includes(def.id)) {
      // story encounters must be opened by a chain or another encounter,
      // unless their own condition already qualifies them
      if (!def.requires || !evaluate(def.requires)) return false;
    }
    if (def.requires && !evaluate(def.requires)) return false;
    return true;
  }

  /** Highest-priority available encounter attached to an interactable/NPC. */
  bestFor(candidateIds: string[]): EncounterDef | null {
    const available = candidateIds
      .map((id) => Data.encounter(id))
      .filter((d): d is EncounterDef => Boolean(d) && this.isAvailable(d!));
    if (available.length === 0) return null;
    return available.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0];
  }

  /** Story encounters opened by chains that are waiting to fire at this location. */
  pendingAt(location: string): EncounterDef | null {
    const ids = [...Chains.pendingEncounters(), ...GameState.data.unlockedEncounters];
    for (const id of ids) {
      const def = Data.encounter(id);
      if (!def || def.trigger !== 'story') continue;
      if (def.location !== location && def.location !== 'any') continue;
      if (this.isAvailable(def)) return def;
    }
    return null;
  }
}

export const Encounters = new EncounterService();
