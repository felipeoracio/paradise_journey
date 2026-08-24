import { Data } from './DataRegistry';
import { bus, EVENTS } from './EventBus';
import { GameState, type ChainState } from './GameState';
import { evaluate } from './Conditions';

/**
 * Satan's Method Chains — one poor decision opens a sequence of linked methods.
 * Each stage raises pressure and unlocks its own encounter; any break condition
 * (prayer, a friend, Christian association …) ends the chain.
 */
class ChainSystem {
  start(chainId: string): boolean {
    const def = Data.chain(chainId);
    if (!def) return false;
    const existing = GameState.data.chains[chainId];
    if (existing?.active) return false;
    if (existing?.broken) return false;

    const state: ChainState = {
      chainId,
      stage: 0,
      active: true,
      broken: false,
      escalation: 0,
      startedAt: Date.now(),
    };
    GameState.data.chains[chainId] = state;
    this.applyStage(chainId, 0);
    bus.emit(EVENTS.CHAIN_STARTED, chainId);
    GameState.touch();
    return true;
  }

  advance(chainId: string): boolean {
    const def = Data.chain(chainId);
    const state = GameState.data.chains[chainId];
    if (!def || !state?.active) return false;
    if (state.stage >= def.stages.length - 1) return false;
    state.stage += 1;
    state.escalation += def.escalation;
    this.applyStage(chainId, state.stage);
    bus.emit(EVENTS.CHAIN_ADVANCED, { chainId, stage: state.stage });
    GameState.touch();
    return true;
  }

  break(chainId: string): boolean {
    const state = GameState.data.chains[chainId];
    if (!state?.active) return false;
    state.active = false;
    state.broken = true;
    if (!GameState.data.brokenChains.includes(chainId)) {
      GameState.data.brokenChains.push(chainId);
    }
    GameState.data.stats.chainsBroken += 1;
    bus.emit(EVENTS.CHAIN_BROKEN, chainId);
    GameState.touch();
    return true;
  }

  /** Re-checks every active chain's break conditions (called after each encounter). */
  checkBreakConditions(): string[] {
    const broken: string[] = [];
    for (const chainId of Object.keys(GameState.data.chains)) {
      const state = GameState.data.chains[chainId];
      const def = Data.chain(chainId);
      if (!state?.active || !def) continue;
      if (def.breakConditions.some((c) => evaluate(c))) {
        this.break(chainId);
        broken.push(chainId);
      }
    }
    return broken;
  }

  activeChains(): ChainState[] {
    return Object.values(GameState.data.chains).filter((c) => c.active);
  }

  /** Extra difficulty contributed by active chains that involve this method. */
  escalationFor(methodKey: string): number {
    let total = 0;
    for (const state of this.activeChains()) {
      const def = Data.chain(state.chainId);
      if (!def) continue;
      const involved = def.stages.some((s) => s.method === methodKey);
      if (involved) total += state.escalation;
    }
    return total;
  }

  /** Encounter ids the chain has opened and the player has not resolved yet. */
  pendingEncounters(): string[] {
    const out: string[] = [];
    for (const state of this.activeChains()) {
      const def = Data.chain(state.chainId);
      const stage = def?.stages[state.stage];
      if (stage?.encounter && !GameState.data.completedEncounters.includes(stage.encounter)) {
        out.push(stage.encounter);
      }
    }
    return out;
  }

  /** Methods the current chains would move to next — used by the debugger + UI. */
  potentialNext(chainId: string): string[] {
    const def = Data.chain(chainId);
    const state = GameState.data.chains[chainId];
    if (!def || !state) return [];
    const next = def.stages[state.stage + 1];
    if (next) return [next.method];
    const last = def.stages[def.stages.length - 1];
    return Data.method(last.method)?.chainNext ?? [];
  }

  private applyStage(chainId: string, stageIndex: number): void {
    const def = Data.chain(chainId);
    const stage = def?.stages[stageIndex];
    if (!stage) return;
    for (const [key, delta] of Object.entries(stage.vulnerabilities ?? {})) {
      GameState.addVulnerability(key, delta);
    }
    if (stage.spiritualStrength) GameState.addStrength(stage.spiritualStrength);
    if (stage.encounter && !GameState.data.unlockedEncounters.includes(stage.encounter)) {
      GameState.data.unlockedEncounters.push(stage.encounter);
    }
  }
}

export const Chains = new ChainSystem();
