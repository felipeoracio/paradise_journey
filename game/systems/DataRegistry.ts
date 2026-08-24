import methodsFile from '../methods/methods.json';
import scripturesFile from '../scriptures/scriptures.json';
import npcsFile from '../npc/npcs.json';
import charactersFile from '../characters/characters.json';
import worldNorthside from '../worlds/world_northside.json';
import activitiesFile from '../data/activities.json';
import chainsFile from '../data/chains.json';
import chaptersFile from '../data/chapters.json';
import achievementsFile from '../data/achievements.json';
import encPrologue from '../encounters/prologue.json';
import encChapter1 from '../encounters/chapter1.json';
import encPeople from '../encounters/people.json';
import encChain from '../encounters/chain_drift.json';
import encBoss from '../encounters/boss.json';

import type {
  AchievementDef,
  ActivityDef,
  ChainDef,
  ChapterDef,
  CharacterDef,
  EncounterDef,
  LocationDef,
  MethodDef,
  NpcDef,
  ScriptureDef,
  WorldDef,
} from './types';

function index<T extends { id: string }>(rows: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) map.set(row.id, row);
  return map;
}

/**
 * Loads every content file once and exposes lookups.
 * Adding content = adding a row to a JSON file (+ its text keys). No code edits.
 */
class Registry {
  readonly methods: MethodDef[] = (methodsFile.methods as unknown as MethodDef[]).slice();
  readonly totalMethods: number = methodsFile.totalMethods as number;
  readonly scriptures: ScriptureDef[] = (scripturesFile.scriptures as unknown as ScriptureDef[]).slice();
  readonly npcs: NpcDef[] = (npcsFile.npcs as unknown as NpcDef[]).slice();
  readonly characters: CharacterDef[] = (charactersFile.characters as unknown as CharacterDef[]).slice();
  readonly worlds: WorldDef[] = [worldNorthside as WorldDef];
  readonly activities: ActivityDef[] = (activitiesFile.activities as unknown as ActivityDef[]).slice();
  readonly chains: ChainDef[] = (chainsFile.chains as unknown as ChainDef[]).slice();
  readonly chapters: ChapterDef[] = (chaptersFile.chapters as unknown as ChapterDef[]).slice();
  readonly achievements: AchievementDef[] = (achievementsFile.achievements as unknown as AchievementDef[]).slice();
  readonly encounters: EncounterDef[] = [
    ...(encPrologue.encounters as unknown as EncounterDef[]),
    ...(encChapter1.encounters as unknown as EncounterDef[]),
    ...(encPeople.encounters as unknown as EncounterDef[]),
    ...(encChain.encounters as unknown as EncounterDef[]),
    ...(encBoss.encounters as unknown as EncounterDef[]),
  ];

  private methodByKey = new Map<string, MethodDef>();
  private methodById = index(this.methods);
  private scriptureById = index(this.scriptures);
  private npcById = index(this.npcs);
  private characterById = index(this.characters);
  private activityById = index(this.activities);
  private chainById = index(this.chains);
  private chapterById = index(this.chapters);
  private encounterById = index(this.encounters);
  private locationById = new Map<string, LocationDef>();

  constructor() {
    for (const m of this.methods) this.methodByKey.set(m.key, m);
    for (const w of this.worlds) for (const loc of w.locations) this.locationById.set(loc.id, loc);
  }

  method(key: string): MethodDef | undefined {
    return this.methodByKey.get(key) ?? this.methodById.get(key);
  }
  methodByNumber(num: number): MethodDef | undefined {
    return this.methods.find((m) => m.num === num);
  }
  scripture(id: string): ScriptureDef | undefined {
    return this.scriptureById.get(id);
  }
  npc(id: string): NpcDef | undefined {
    return this.npcById.get(id);
  }
  npcsAt(location: string): NpcDef[] {
    return this.npcs.filter((n) => n.location === location);
  }
  character(id: string): CharacterDef | undefined {
    return this.characterById.get(id);
  }
  world(id: string): WorldDef | undefined {
    return this.worlds.find((w) => w.id === id);
  }
  location(id: string): LocationDef | undefined {
    return this.locationById.get(id);
  }
  activity(id: string): ActivityDef | undefined {
    return this.activityById.get(id);
  }
  chain(id: string): ChainDef | undefined {
    return this.chainById.get(id);
  }
  chapter(id: string): ChapterDef | undefined {
    return this.chapterById.get(id);
  }
  encounter(id: string): EncounterDef | undefined {
    return this.encounterById.get(id);
  }
  /** All encounters attached to an NPC/zone at a location. */
  encountersAt(location: string): EncounterDef[] {
    return this.encounters.filter((e) => e.location === location);
  }
  scripturesFor(filter: { methods?: string[]; topics?: string[] }): ScriptureDef[] {
    return this.scriptures.filter((s) => {
      const byMethod = filter.methods?.some((m) => s.methods.includes(m)) ?? false;
      const byTopic = filter.topics?.some((t) => s.topics.includes(t)) ?? false;
      if (!filter.methods && !filter.topics) return true;
      return byMethod || byTopic;
    });
  }
}

export const Data = new Registry();
