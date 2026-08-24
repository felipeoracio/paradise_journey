import { bus, EVENTS } from './EventBus';
import { QUALITY_IDS, type QualityId, type QualityMap } from './types';

export const SAVE_VERSION = 1;

export interface ChainState {
  chainId: string;
  stage: number;
  active: boolean;
  broken: boolean;
  escalation: number;
  startedAt: number;
}

export interface RelationshipState {
  level: number;
  trust: number;
  interactions: number;
}

export interface MethodRecord {
  discovered: boolean;
  encounters: number;
  resisted: number;
  yielded: number;
  identified: boolean;
}

export interface GameStateData {
  saveVersion: number;
  playerName: string;
  characterId: string;
  locale: string;

  qualities: QualityMap;
  spiritualStrength: number;

  currentChapter: string;
  currentWorld: string;
  currentLocation: string;
  currentEncounter: string | null;
  playerX: number;
  timeSlot: number;
  day: number;

  methods: Record<string, MethodRecord>;
  scripturesUnlocked: string[];
  relationships: Record<string, RelationshipState>;
  companions: string[];
  vulnerabilities: Record<string, number>;
  flags: Record<string, boolean | string | number>;
  choicesMade: Record<string, string>;
  completedActivities: Record<string, number>;
  completedEncounters: string[];
  unlockedEncounters: string[];
  objectivesCompleted: string[];
  chaptersCompleted: string[];
  achievements: string[];
  chains: Record<string, ChainState>;
  brokenChains: string[];

  settings: {
    music: boolean;
    sfx: boolean;
    textSpeed: number;
    reduceMotion: boolean;
    devMode: boolean;
  };

  stats: {
    playTimeSeconds: number;
    encountersResolved: number;
    methodsIdentified: number;
    peopleHelped: number;
    chainsBroken: number;
    createdAt: number;
    updatedAt: number;
  };
}

export const MAX_QUALITY = 100;
export const MIN_QUALITY = 0;

function baseQualities(): QualityMap {
  const q = {} as QualityMap;
  for (const id of QUALITY_IDS) q[id] = 40;
  return q;
}

export function createInitialState(): GameStateData {
  const now = Date.now();
  return {
    saveVersion: SAVE_VERSION,
    playerName: '',
    characterId: '',
    locale: 'en',
    qualities: baseQualities(),
    spiritualStrength: 70,
    currentChapter: '',
    currentWorld: '',
    currentLocation: '',
    currentEncounter: null,
    playerX: 0,
    timeSlot: 0,
    day: 1,
    methods: {},
    scripturesUnlocked: [],
    relationships: {},
    companions: [],
    vulnerabilities: {},
    flags: {},
    choicesMade: {},
    completedActivities: {},
    completedEncounters: [],
    unlockedEncounters: [],
    objectivesCompleted: [],
    chaptersCompleted: [],
    achievements: [],
    chains: {},
    brokenChains: [],
    settings: {
      music: true,
      sfx: true,
      textSpeed: 2,
      reduceMotion: false,
      devMode: false,
    },
    stats: {
      playTimeSeconds: 0,
      encountersResolved: 0,
      methodsIdentified: 0,
      peopleHelped: 0,
      chainsBroken: 0,
      createdAt: now,
      updatedAt: now,
    },
  };
}

/**
 * The single source of truth for the whole journey.
 * Scenes never keep their own copies of player data — they read and mutate this.
 */
class GameStateStore {
  private state: GameStateData = createInitialState();

  get data(): GameStateData {
    return this.state;
  }

  reset(): void {
    this.state = createInitialState();
    bus.emit(EVENTS.STATE_CHANGED, this.state);
  }

  /** Replace the whole state (used by load + dev tools). */
  hydrate(next: GameStateData): void {
    this.state = next;
    bus.emit(EVENTS.STATE_CHANGED, this.state);
  }

  touch(): void {
    this.state.stats.updatedAt = Date.now();
    bus.emit(EVENTS.STATE_CHANGED, this.state);
  }

  /* -------------------- qualities + strength -------------------- */

  quality(id: QualityId): number {
    return this.state.qualities[id] ?? 0;
  }

  addQuality(id: QualityId, delta: number): number {
    const before = this.state.qualities[id] ?? 0;
    const after = clamp(before + delta, MIN_QUALITY, MAX_QUALITY);
    this.state.qualities[id] = after;
    if (after !== before) {
      bus.emit(EVENTS.QUALITY_CHANGED, { id, before, after, delta: after - before });
      this.touch();
    }
    return after - before;
  }

  setQuality(id: QualityId, value: number): void {
    this.state.qualities[id] = clamp(value, MIN_QUALITY, MAX_QUALITY);
    bus.emit(EVENTS.QUALITY_CHANGED, { id, after: this.state.qualities[id] });
    this.touch();
  }

  addStrength(delta: number): number {
    const before = this.state.spiritualStrength;
    const after = clamp(before + delta, 0, 100);
    this.state.spiritualStrength = after;
    if (after !== before) {
      bus.emit(EVENTS.STRENGTH_CHANGED, { before, after, delta: after - before });
      this.touch();
    }
    return after - before;
  }

  /* -------------------- vulnerabilities -------------------- */

  vulnerability(methodKey: string): number {
    return this.state.vulnerabilities[methodKey] ?? 0;
  }

  addVulnerability(methodKey: string, delta: number): number {
    const before = this.vulnerability(methodKey);
    const after = clamp(before + delta, 0, 100);
    this.state.vulnerabilities[methodKey] = after;
    this.touch();
    return after - before;
  }

  /* -------------------- methods -------------------- */

  methodRecord(key: string): MethodRecord {
    if (!this.state.methods[key]) {
      this.state.methods[key] = {
        discovered: false,
        encounters: 0,
        resisted: 0,
        yielded: 0,
        identified: false,
      };
    }
    return this.state.methods[key];
  }

  isMethodDiscovered(key: string): boolean {
    return this.state.methods[key]?.discovered ?? false;
  }

  discoverMethod(key: string): boolean {
    const rec = this.methodRecord(key);
    if (rec.discovered) return false;
    rec.discovered = true;
    bus.emit(EVENTS.METHOD_DISCOVERED, key);
    this.touch();
    return true;
  }

  discoveredMethodCount(): number {
    return Object.values(this.state.methods).filter((m) => m.discovered).length;
  }

  /* -------------------- scriptures -------------------- */

  hasScripture(id: string): boolean {
    return this.state.scripturesUnlocked.includes(id);
  }

  unlockScripture(id: string): boolean {
    if (this.hasScripture(id)) return false;
    this.state.scripturesUnlocked.push(id);
    bus.emit(EVENTS.SCRIPTURE_UNLOCKED, id);
    this.touch();
    return true;
  }

  /* -------------------- relationships -------------------- */

  relationship(npcId: string): RelationshipState {
    if (!this.state.relationships[npcId]) {
      this.state.relationships[npcId] = { level: 0, trust: 0, interactions: 0 };
    }
    return this.state.relationships[npcId];
  }

  addRelationship(npcId: string, delta: number): void {
    const rel = this.relationship(npcId);
    rel.level = clamp(rel.level + delta, -100, 100);
    rel.trust = clamp(rel.trust + Math.round(delta * 0.6), -100, 100);
    this.touch();
  }

  /* -------------------- flags + choices -------------------- */

  flag(name: string): boolean | string | number | undefined {
    return this.state.flags[name];
  }

  setFlag(name: string, value: boolean | string | number): void {
    this.state.flags[name] = value;
    this.touch();
  }

  recordChoice(encounterId: string, choiceId: string): void {
    this.state.choicesMade[encounterId] = choiceId;
    this.touch();
  }

  /* -------------------- companions -------------------- */

  hasCompanion(id: string): boolean {
    return this.state.companions.includes(id);
  }

  addCompanion(id: string): void {
    if (!this.hasCompanion(id)) {
      this.state.companions.push(id);
      this.touch();
    }
  }

  removeCompanion(id: string): void {
    this.state.companions = this.state.companions.filter((c) => c !== id);
    this.touch();
  }

  /* -------------------- achievements -------------------- */

  unlockAchievement(id: string): boolean {
    if (this.state.achievements.includes(id)) return false;
    this.state.achievements.push(id);
    bus.emit(EVENTS.ACHIEVEMENT_UNLOCKED, id);
    this.touch();
    return true;
  }
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export const GameState = new GameStateStore();
