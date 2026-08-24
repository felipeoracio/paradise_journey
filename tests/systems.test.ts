import { beforeEach, describe, expect, it } from 'vitest';
import { GameState, createInitialState } from '../game/systems/GameState';
import { Data } from '../game/systems/DataRegistry';
import { evaluate } from '../game/systems/Conditions';
import { applyEffects } from '../game/systems/Effects';
import { MethodEngine } from '../game/systems/MethodEngine';
import { Chains } from '../game/systems/ChainSystem';
import { Chapters } from '../game/systems/ChapterManager';
import { Activities } from '../game/systems/ActivitySystem';
import { Relationships } from '../game/systems/RelationshipSystem';
import { Scriptures } from '../game/systems/ScriptureSystem';
import { Achievements } from '../game/systems/Achievements';
import { Save } from '../game/save/SaveSystem';
import { SAVE_VERSION } from '../game/systems/GameState';

function newGame(characterId = 'young_person'): void {
  GameState.hydrate(createInitialState());
  GameState.data.characterId = characterId;
  GameState.data.playerName = 'Tester';
  const character = Data.character(characterId)!;
  for (const [id, value] of Object.entries(character.startingQualities)) {
    GameState.setQuality(id as never, value as number);
  }
  Relationships.initialize();
  Chapters.start('chapter_1');
}

describe('GameState', () => {
  beforeEach(() => newGame());

  it('is a single shared store, clamped to 0-100', () => {
    GameState.setQuality('faith', 95);
    GameState.addQuality('faith', 20);
    expect(GameState.quality('faith')).toBe(100);
    GameState.addQuality('faith', -200);
    expect(GameState.quality('faith')).toBe(0);
  });

  it('tracks methods, scriptures, flags and relationships independently', () => {
    expect(GameState.discoverMethod('deception')).toBe(true);
    expect(GameState.discoverMethod('deception')).toBe(false);
    expect(GameState.discoveredMethodCount()).toBe(1);
    GameState.unlockScripture('SCR_001');
    expect(GameState.hasScripture('SCR_001')).toBe(true);
    GameState.addRelationship('sara', 10);
    expect(GameState.relationship('sara').level).toBeGreaterThan(10);
  });
});

describe('conditions', () => {
  beforeEach(() => newGame());

  it('evaluates flags, thresholds, negation and any-of', () => {
    GameState.setFlag('helped_friend', true);
    GameState.setQuality('wisdom', 60);
    expect(evaluate({ flags: { helped_friend: true } })).toBe(true);
    expect(evaluate({ flags: { helped_friend: false } })).toBe(false);
    expect(evaluate({ qualities: { wisdom: { min: 55 } } })).toBe(true);
    expect(evaluate({ qualities: { wisdom: { min: 80 } } })).toBe(false);
    expect(evaluate({ not: { flags: { helped_friend: true } } })).toBe(false);
    expect(evaluate({ any: [{ flags: { nope: true } }, { flags: { helped_friend: true } }] })).toBe(true);
  });

  it('evaluates numeric flag ranges used by boss resolution', () => {
    GameState.setFlag('resist_score', 3);
    expect(evaluate({ flagRanges: { resist_score: { min: 3 } } })).toBe(true);
    expect(evaluate({ flagRanges: { resist_score: { min: 4 } } })).toBe(false);
  });

  it('evaluates chain state and companions', () => {
    Chains.start('CHAIN_DRIFT');
    expect(evaluate({ chain: { id: 'CHAIN_DRIFT', active: true } })).toBe(true);
    expect(evaluate({ chain: { id: 'CHAIN_DRIFT', stage: { max: 0 } } })).toBe(true);
    GameState.addCompanion('sara');
    expect(evaluate({ companion: 'sara' })).toBe(true);
    expect(evaluate({ companion: 'elias' })).toBe(false);
  });
});

describe('effects', () => {
  beforeEach(() => newGame());

  it('applies every effect group and reports visible lines', () => {
    const report = applyEffects({
      qualities: { faith: 5 },
      spiritualStrength: -10,
      vulnerabilities: { isolation: 15 },
      relationships: { sara: 5 },
      flags: { talked_to_sara: true },
      discoverMethods: ['isolation'],
      unlockScriptures: ['SCR_006'],
    });
    expect(GameState.quality('faith')).toBe(50);
    expect(GameState.data.spiritualStrength).toBe(60);
    expect(GameState.vulnerability('isolation')).toBe(15);
    expect(GameState.data.flags.talked_to_sara).toBe(true);
    expect(GameState.isMethodDiscovered('isolation')).toBe(true);
    expect(GameState.hasScripture('SCR_006')).toBe(true);
    expect(report.lines.length).toBeGreaterThan(0);
  });

  it('hides delayed consequences from the results screen but still applies them', () => {
    const report = applyEffects({
      vulnerabilities: { bad_associations: 12 },
      hidden: ['vulnerabilities'],
    });
    expect(GameState.vulnerability('bad_associations')).toBe(12);
    expect(report.lines.filter((l) => l.kind === 'vulnerability')).toHaveLength(0);
    expect(report.hiddenCount).toBe(1);
  });

  it('flags a spiritual crisis at zero strength instead of ending the game', () => {
    const report = applyEffects({ spiritualStrength: -100 });
    expect(GameState.data.spiritualStrength).toBe(0);
    expect(report.crisis).toBe(true);
    expect(Data.encounter('ENC_CRISIS')).toBeDefined();
  });
});

describe('method engine', () => {
  beforeEach(() => newGame());

  it('raises difficulty with vulnerability and lowers it with the counter quality', () => {
    const base = MethodEngine.difficulty('deception').final;
    GameState.addVulnerability('deception', 30);
    const vulnerable = MethodEngine.difficulty('deception').final;
    expect(vulnerable).toBeGreaterThan(base);

    GameState.setQuality('wisdom', 90);
    const wise = MethodEngine.difficulty('deception').final;
    expect(wise).toBeLessThan(vulnerable);
  });

  it('gives two players different difficulty at the same encounter', () => {
    newGame();
    GameState.addVulnerability('discouragement', 40);
    GameState.addStrength(-20);
    const strugglingPlayer = MethodEngine.difficulty('discouragement').final;

    newGame();
    GameState.setQuality('faith', 80);
    GameState.addCompanion('sara');
    const supportedPlayer = MethodEngine.difficulty('discouragement').final;

    expect(strugglingPlayer).toBeGreaterThan(supportedPlayer);
  });

  it('applies archetype exposure', () => {
    newGame('young_person');
    const young = MethodEngine.difficulty('peer_pressure');
    expect(young.exposure).toBeGreaterThan(0);
  });

  it('companions reduce the pressure they specialize in', () => {
    newGame();
    const alone = MethodEngine.difficulty('isolation').final;
    GameState.addCompanion('sara');
    expect(MethodEngine.difficulty('isolation').final).toBeLessThan(alone);
  });
});

describe('method chains', () => {
  beforeEach(() => newGame());

  it('starts, escalates, unlocks stage encounters and can be broken', () => {
    expect(Chains.start('CHAIN_DRIFT')).toBe(true);
    expect(GameState.data.unlockedEncounters).toContain('ENC_GATHERING');
    const stage0 = GameState.vulnerability('peer_pressure');
    expect(stage0).toBeGreaterThan(0);

    expect(Chains.advance('CHAIN_DRIFT')).toBe(true);
    expect(GameState.data.chains.CHAIN_DRIFT.stage).toBe(1);
    expect(GameState.data.unlockedEncounters).toContain('ENC_MORNING_AFTER');
    expect(Chains.escalationFor('guilt')).toBeGreaterThan(0);

    expect(Chains.break('CHAIN_DRIFT')).toBe(true);
    expect(GameState.data.chains.CHAIN_DRIFT.active).toBe(false);
    expect(GameState.data.stats.chainsBroken).toBe(1);
  });

  it('breaks automatically when a break condition becomes true', () => {
    Chains.start('CHAIN_DRIFT');
    GameState.setFlag('chain_broken_by_prayer', true);
    expect(Chains.checkBreakConditions()).toContain('CHAIN_DRIFT');
    expect(GameState.data.chains.CHAIN_DRIFT.broken).toBe(true);
  });

  it('reports the methods a chain would move to next', () => {
    Chains.start('CHAIN_DRIFT');
    expect(Chains.potentialNext('CHAIN_DRIFT')).toContain('guilt');
  });
});

describe('activities, scriptures and achievements', () => {
  beforeEach(() => newGame());

  it('prayer restores strength and lowers discouragement, with a cooldown', () => {
    GameState.addStrength(-30);
    const before = GameState.data.spiritualStrength;
    expect(Activities.perform('prayer')).not.toBeNull();
    expect(GameState.data.spiritualStrength).toBeGreaterThan(before);
    expect(Activities.available('prayer').ok).toBe(false);
  });

  it('bible reading can reveal a scripture', () => {
    Activities.perform('bible_reading');
    expect(Scriptures.progress().found).toBeGreaterThan(0);
  });

  it('ranks fitting scriptures first without hiding the others', () => {
    Data.scriptures.forEach((s) => GameState.unlockScripture(s.id));
    const options = Scriptures.optionsFor({ methods: ['discouragement'] });
    expect(options.length).toBe(Data.scriptures.length);
    expect(options[0].methods).toContain('discouragement');
    expect(Scriptures.fits(options[0], { methods: ['discouragement'] })).toBe(true);
  });

  it('grants achievements from live state', () => {
    GameState.discoverMethod('deception');
    Achievements.check();
    expect(GameState.data.achievements).toContain('ach_first_method');
  });
});

describe('save system', () => {
  beforeEach(() => newGame());

  it('round-trips the whole journey and stamps a version', () => {
    GameState.setQuality('faith', 77);
    GameState.discoverMethod('bad_associations');
    Chains.start('CHAIN_DRIFT');
    expect(Save.write('slot1')).toBe(true);

    GameState.hydrate(createInitialState());
    expect(Save.load('slot1')).toBe(true);
    expect(GameState.quality('faith')).toBe(77);
    expect(GameState.isMethodDiscovered('bad_associations')).toBe(true);
    expect(GameState.data.chains.CHAIN_DRIFT.active).toBe(true);
    expect(GameState.data.saveVersion).toBe(SAVE_VERSION);
  });

  it('migrates a save written by an older build without losing data', () => {
    const old = {
      saveVersion: 0,
      playerName: 'Old Save',
      characterId: 'young_person',
      qualities: { faith: 61 },
      scripturesUnlocked: ['SCR_001'],
    };
    localStorage.setItem('paradise_journey.save.slot2', JSON.stringify(old));
    expect(Save.load('slot2')).toBe(true);
    expect(GameState.data.playerName).toBe('Old Save');
    expect(GameState.quality('faith')).toBe(61);
    expect(GameState.quality('wisdom')).toBe(40);
    expect(GameState.data.settings.music).toBe(true);
    expect(GameState.data.saveVersion).toBe(SAVE_VERSION);
  });
});
