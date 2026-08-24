/**
 * Shared content + runtime schemas.
 *
 * RULE: gameplay code may reference these *shapes*, never individual content ids.
 * Every method, encounter, scripture, npc and chapter is loaded from JSON under /game.
 */

/* ------------------------------------------------------------------ *
 * Spiritual qualities
 * ------------------------------------------------------------------ */

export const QUALITY_IDS = [
  'faith',
  'wisdom',
  'courage',
  'self_control',
  'love',
  'humility',
  'endurance',
  'loyalty',
] as const;

export type QualityId = (typeof QUALITY_IDS)[number];
export type QualityMap = Record<QualityId, number>;

/** Qualities active in the current vertical slice (others exist but stay dormant). */
export const SLICE_QUALITIES: QualityId[] = ['faith', 'wisdom', 'courage'];

/* ------------------------------------------------------------------ *
 * Satan's methods
 * ------------------------------------------------------------------ */

export type MethodCategory =
  | 'deception'
  | 'emotional'
  | 'pressure'
  | 'desire'
  | 'distraction'
  | 'false_worship'
  | 'opposition'
  | 'internal';

export type AttackType = 'external' | 'internal' | 'social' | 'environmental';

export type VisualTheme =
  | 'neutral'
  | 'distorted'
  | 'muted'
  | 'empty'
  | 'bright'
  | 'tense'
  | 'busy';

export interface MethodEffect {
  /** Quality changed when the method lands unresisted. */
  quality?: QualityId;
  /** Vulnerability raised when the method lands unresisted. */
  vulnerability?: string;
  delta: number;
}

export interface MethodDef {
  id: string;
  /** 1..69 — stable display number used by the encyclopedia. */
  num: number;
  /** Stable slug used by encounters, chains and vulnerabilities. */
  key: string;
  category: MethodCategory;
  attackType: AttackType;
  primaryCounter: QualityId;
  secondaryCounter: QualityId;
  /** Base difficulty 0-100 before vulnerability / counters are applied. */
  difficulty: number;
  visualTheme: VisualTheme;
  audioTheme: string;
  /** Applied when the player yields. */
  effects: MethodEffect[];
  /** Method keys this one commonly escalates into. */
  chainNext: string[];
  /** Free-form tags an encounter can match against. */
  encounterTags: string[];
  relatedScriptures: string[];
  /** True once at least one encounter in the shipped content uses it. */
  implemented: boolean;
}

/* ------------------------------------------------------------------ *
 * Scriptures
 * ------------------------------------------------------------------ */

export type ScriptureSource =
  | 'bible_reading'
  | 'study'
  | 'conversation'
  | 'meeting'
  | 'exploration'
  | 'helping'
  | 'story';

export interface ScriptureDef {
  id: string;
  /** i18n key suffix for the book name, e.g. `first_corinthians`. */
  book: string;
  chapter: number;
  verse: string;
  topics: string[];
  /** Method keys this scripture is a fitting response to. */
  methods: string[];
  qualities: QualityId[];
  source: ScriptureSource;
  /**
   * Content-review state for the theology/translation layer.
   * `draft` text must be reviewed before release (see docs/CONTENT_REVIEW.md).
   */
  reviewStatus: 'draft' | 'reviewed';
}

/* ------------------------------------------------------------------ *
 * Conditions + effects (the data-driven glue)
 * ------------------------------------------------------------------ */

export interface NumericRange {
  min?: number;
  max?: number;
}

export interface Condition {
  /** All listed flags must equal the given value. */
  flags?: Record<string, boolean | string | number>;
  /** Numeric flag thresholds (e.g. an encounter's accumulated `resist_score`). */
  flagRanges?: Record<string, NumericRange>;
  /** Quality thresholds. */
  qualities?: Partial<Record<QualityId, NumericRange>>;
  spiritualStrength?: NumericRange;
  /** Vulnerability thresholds by method key. */
  vulnerabilities?: Record<string, NumericRange>;
  /** Relationship level thresholds by npc id. */
  relationships?: Record<string, NumericRange>;
  /** Method keys that must already be discovered. */
  methodsDiscovered?: string[];
  /** Scripture ids that must already be unlocked. */
  scripturesUnlocked?: string[];
  /** Encounter ids that must already be completed. */
  encountersCompleted?: string[];
  /** Active chain state. */
  chain?: { id: string; stage?: NumericRange; active?: boolean };
  /** Companion that must be travelling with the player. */
  companion?: string;
  chapter?: string;
  timeOfDay?: string[];
  /** Invert the whole condition. */
  not?: Condition;
  /** At least one sub-condition must pass. */
  any?: Condition[];
}

export interface Effects {
  qualities?: Partial<QualityMap>;
  spiritualStrength?: number;
  vulnerabilities?: Record<string, number>;
  relationships?: Record<string, number>;
  flags?: Record<string, boolean | string | number>;
  discoverMethods?: string[];
  unlockScriptures?: string[];
  /** Randomly unlock N not-yet-found scriptures matching these topics/methods. */
  discoverScriptureFrom?: { topics?: string[]; methods?: string[]; count?: number };
  startChain?: string;
  advanceChain?: string;
  breakChain?: string;
  unlockEncounters?: string[];
  completeActivity?: string;
  advanceTime?: number;
  addCompanion?: string;
  removeCompanion?: string;
  achievements?: string[];
  gotoChapter?: string;
  /**
   * Effect groups hidden from the results screen (delayed consequences).
   * Values: 'qualities' | 'vulnerabilities' | 'relationships' | 'flags' | 'all'
   */
  hidden?: string[];
  /** Extra localized line shown on the results screen. */
  noteKey?: string;
}

/* ------------------------------------------------------------------ *
 * Dialogue + encounters
 * ------------------------------------------------------------------ */

export interface ChoiceDef {
  id: string;
  /** i18n key for the choice label. */
  text: string;
  /** Hidden unless the condition passes. */
  requires?: Condition;
  /** Shown but locked (greyed) unless the condition passes. */
  requiresVisible?: Condition;
  /** i18n key explaining why a locked choice is unavailable. */
  lockedHint?: string;
  effects?: Effects;
  next?: string;
  /** Opens the scripture picker filtered to these method keys / topics. */
  useScripture?: { methods?: string[]; topics?: string[] };
  /** Marks this choice as the "identify the method" action. */
  identifyMethod?: string;
  /** Resistance weight for boss phases: >0 resists, <0 yields. */
  resistance?: number;
}

export interface DialogueNode {
  id: string;
  /** NPC id, `player`, `narrator` or `inner_voice`. */
  speaker?: string;
  portrait?: string;
  /** i18n key of the line. */
  text: string;
  /** Alternate lines chosen by condition — first match wins. */
  variants?: { when: Condition; text: string }[];
  choices?: ChoiceDef[];
  effects?: Effects;
  next?: string;
  /** Ends the encounter when reached. */
  end?: boolean;
  /** Visual/audio override for this beat. */
  visualTheme?: VisualTheme;
  sfx?: string;
}

export interface EncounterPhase {
  id: string;
  method: string;
  /** Entry node inside `nodes` for this phase. */
  entry: string;
  /** i18n key for the phase title shown on the boss banner. */
  titleKey: string;
}

export interface EncounterDef {
  id: string;
  /** i18n key for the encounter title. */
  titleKey: string;
  location: string;
  chapter: string;
  primaryMethod?: string;
  secondaryMethods?: string[];
  /** Encounter fires automatically when the player enters its trigger. */
  trigger?: 'interact' | 'enter' | 'story';
  /** Gate for availability. */
  requires?: Condition;
  /** Only one encounter per npc/zone runs at a time; higher wins. */
  priority?: number;
  repeatable?: boolean;
  entry: string;
  nodes: DialogueNode[];
  /** Present only on boss encounters. */
  phases?: EncounterPhase[];
  /** Follow-up encounter unlocked on completion. */
  followUp?: string;
  onComplete?: Effects;
}

/* ------------------------------------------------------------------ *
 * Chains
 * ------------------------------------------------------------------ */

export interface ChainStage {
  method: string;
  /** Encounter unlocked when the chain reaches this stage. */
  encounter?: string;
  /** Vulnerability pressure added on entry. */
  vulnerabilities?: Record<string, number>;
  spiritualStrength?: number;
}

export interface ChainDef {
  id: string;
  titleKey: string;
  descriptionKey: string;
  stages: ChainStage[];
  /** Any of these breaks the chain when satisfied. */
  breakConditions: Condition[];
  /** Difficulty added to each encounter per stage advanced. */
  escalation: number;
}

/* ------------------------------------------------------------------ *
 * NPCs, companions, characters
 * ------------------------------------------------------------------ */

export type NpcType =
  | 'family'
  | 'christian_friend'
  | 'coworker'
  | 'classmate'
  | 'neighbor'
  | 'opposer'
  | 'bible_student'
  | 'mentor'
  | 'needs_help';

export interface NpcDef {
  id: string;
  nameKey: string;
  type: NpcType;
  portrait: string;
  location: string;
  x: number;
  startingRelationship: number;
  startingTrust: number;
  /** Companion specialty, if this NPC can join the player. */
  companion?: {
    specialty: 'encourager' | 'discernment' | 'courage' | 'wisdom' | 'compassion' | 'endurance';
    /** Vulnerability reductions applied while travelling together. */
    reduces: Record<string, number>;
    /** Quality bonus applied to encounter resistance while present. */
    qualityBonus?: Partial<QualityMap>;
  };
  /** Idle line when no encounter is available. */
  idleText?: string;
}

export interface CharacterDef {
  id: string;
  nameKey: string;
  descriptionKey: string;
  portrait: string;
  startingQualities: Partial<QualityMap>;
  /** Multipliers per method key: >1 = more exposed. */
  exposure: Record<string, number>;
  /** Method keys highlighted on the selection screen. */
  exposureTags: string[];
  available: boolean;
}

/* ------------------------------------------------------------------ *
 * World
 * ------------------------------------------------------------------ */

export interface InteractableDef {
  id: string;
  type: 'npc' | 'object' | 'door' | 'sign' | 'activity' | 'story' | 'hidden' | 'scripture';
  labelKey: string;
  /** Verb shown on the interact button: talk / read / enter / pray ... */
  verb: string;
  x: number;
  width?: number;
  /** Encounter to run, if any. */
  encounter?: string;
  /** Activity to run, if any. */
  activity?: string;
  /** Location to travel to, for doors. */
  target?: string;
  /** Plain text shown for signs/objects. */
  text?: string;
  requires?: Condition;
  effects?: Effects;
  once?: boolean;
  sprite?: string;
}

export interface LocationDef {
  id: string;
  nameKey: string;
  width: number;
  /** Background palette id resolved by the renderer. */
  palette: string;
  spawnX: number;
  interactables: InteractableDef[];
  /** Ambient method pressure applied to the visual layer. */
  ambientTheme?: VisualTheme;
}

export interface WorldDef {
  id: string;
  nameKey: string;
  locations: LocationDef[];
}

/* ------------------------------------------------------------------ *
 * Activities, chapters, achievements
 * ------------------------------------------------------------------ */

export interface ActivityDef {
  id: string;
  nameKey: string;
  descriptionKey: string;
  icon: string;
  /** Time slots consumed (see TimeSystem). */
  timeCost: number;
  effects: Effects;
  requires?: Condition;
  /** i18n key for the reflective line shown while the activity plays out. */
  reflectionKey: string;
  /** Cooldown in time slots before it can be repeated. */
  cooldown?: number;
}

export interface ChapterDef {
  id: string;
  order: number;
  titleKey: string;
  subtitleKey: string;
  world: string;
  startLocation: string;
  /** Objectives displayed in the HUD / journey menu. */
  objectives: { id: string; textKey: string; completedWhen: Condition }[];
  /** Chapter ends when this passes. */
  completeWhen: Condition;
  onStart?: Effects;
  onComplete?: Effects;
  next?: string;
  available: boolean;
}

export interface AchievementDef {
  id: string;
  titleKey: string;
  descriptionKey: string;
  condition: Condition | { stat: string; min: number };
  hidden?: boolean;
}
