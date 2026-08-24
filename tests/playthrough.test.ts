import { beforeEach, describe, expect, it } from 'vitest';
import { GameState, createInitialState } from '../game/systems/GameState';
import { Data } from '../game/systems/DataRegistry';
import { Encounters, type EncounterRun } from '../game/encounters/EncounterEngine';
import { Chapters } from '../game/systems/ChapterManager';
import { Relationships } from '../game/systems/RelationshipSystem';
import { Chains } from '../game/systems/ChainSystem';
import { Activities } from '../game/systems/ActivitySystem';

/**
 * Drives an encounter to its end, taking the first listed choice id that is
 * offered at each branch. Unknown ids are ignored, so a script can name only
 * the decisions it cares about.
 */
function play(encounterId: string, script: string[]): EncounterRun {
  const run = Encounters.start(encounterId);
  if (!run) throw new Error(`missing encounter ${encounterId}`);
  let guard = 0;
  while (!run.finished && guard < 100) {
    guard += 1;
    if (run.pendingScripture) {
      const pick = run.pendingScripture.options[0];
      if (!pick) throw new Error('scripture picker had no options');
      run.applyScripture(pick.id);
      continue;
    }
    const choices = run.choices().filter((c) => !c.locked);
    if (choices.length === 0) {
      run.advance();
      continue;
    }
    const wanted = choices.find((c) => script.includes(c.choice.id)) ?? choices[0];
    run.choose(wanted.choice.id);
  }
  if (guard >= 100) throw new Error(`encounter ${encounterId} did not terminate`);
  return run;
}

function newGame(): void {
  GameState.hydrate(createInitialState());
  GameState.data.characterId = 'young_person';
  GameState.data.playerName = 'Tester';
  const character = Data.character('young_person')!;
  for (const [id, value] of Object.entries(character.startingQualities)) {
    GameState.setQuality(id as never, value as number);
  }
  Relationships.initialize();
  Chapters.start('chapter_1');
}

describe('vertical slice loop', () => {
  beforeEach(() => newGame());

  it('runs an encounter from data and records completion', () => {
    const run = play('ENC_INVITATION', ['decline', 'id_bad']);
    expect(run.finished).toBe(true);
    expect(GameState.data.completedEncounters).toContain('ENC_INVITATION');
    expect(GameState.data.stats.encountersResolved).toBe(1);
  });

  it('rewards correctly naming the method and does not punish a wrong guess', () => {
    play('ENC_INVITATION', ['decline', 'id_bad']);
    expect(GameState.isMethodDiscovered('bad_associations')).toBe(true);
    expect(GameState.data.stats.methodsIdentified).toBe(1);

    newGame();
    play('ENC_INVITATION', ['decline', 'id_disc']);
    expect(GameState.isMethodDiscovered('discouragement')).toBe(false);
    expect(GameState.data.stats.methodsIdentified).toBe(0);
  });

  it('an early decision changes a later encounter', () => {
    play('ENC_INVITATION', ['go', 'id_bad']);
    expect(GameState.data.flags.went_with_group).toBe(true);
    const after = Encounters.start('ENC_RESULT')!;
    expect(after.textKey()).toBe('enc.result.board_after_gathering');

    newGame();
    play('ENC_INVITATION', ['decline', 'id_bad']);
    const clean = Encounters.start('ENC_RESULT')!;
    expect(clean.textKey()).toBe('enc.result.board');
  });

  it('wisdom changes what a deception encounter looks like and what can be done about it', () => {
    GameState.setQuality('wisdom', 20);
    const naive = Encounters.start('ENC_CLAIM')!;
    expect(naive.textKey()).toBe('enc.claim.easy');
    naive.advance();
    expect(naive.choices().find((c) => c.choice.id === 'check')?.locked).toBe(true);

    newGame();
    GameState.setQuality('wisdom', 60);
    const discerning = Encounters.start('ENC_CLAIM')!;
    expect(discerning.textKey()).toBe('enc.claim.hard');
    discerning.advance();
    expect(discerning.choices().find((c) => c.choice.id === 'check')?.locked).toBe(false);
  });

  it('a poor decision starts a multi-stage chain that later encounters continue', () => {
    play('ENC_INVITATION', ['go', 'id_bad']);
    expect(GameState.data.chains.CHAIN_DRIFT?.active).toBe(true);
    expect(Chains.pendingEncounters()).toContain('ENC_GATHERING');

    play('ENC_GATHERING', ['stay', 'id_ent']);
    expect(GameState.data.chains.CHAIN_DRIFT.stage).toBe(1);
    expect(Chains.pendingEncounters()).toContain('ENC_MORNING_AFTER');

    play('ENC_MORNING_AFTER', ['hide']);
    expect(GameState.data.chains.CHAIN_DRIFT.stage).toBe(2);
    expect(Chains.pendingEncounters()).toContain('ENC_ALONE');
    expect(GameState.data.spiritualStrength).toBeLessThan(70);
  });

  it('the chain can be broken by prayer, and stays broken', () => {
    play('ENC_INVITATION', ['go', 'id_bad']);
    play('ENC_GATHERING', ['stay', 'id_ent']);
    play('ENC_MORNING_AFTER', ['pray']);
    expect(GameState.data.chains.CHAIN_DRIFT.active).toBe(false);
    expect(GameState.data.chains.CHAIN_DRIFT.broken).toBe(true);
    expect(Chains.pendingEncounters()).toEqual([]);
    expect(Chains.start('CHAIN_DRIFT')).toBe(false);
  });

  it('a friend can break the chain instead, if the relationship was built', () => {
    play('ENC_INVITATION', ['go', 'id_bad']);
    GameState.addRelationship('sara', 20);
    play('ENC_GATHERING', ['call', 'id_bad']);
    expect(GameState.data.chains.CHAIN_DRIFT.broken).toBe(true);
    expect(GameState.data.stats.chainsBroken).toBe(1);
  });

  it('using a fitting scripture reads differently from using an unfitting one', () => {
    GameState.unlockScripture('SCR_003');
    play('ENC_INVITATION', ['decline', 'id_bad']);
    const fitting = play('ENC_RESULT', ['scripture', 'id_disc']);
    expect(GameState.data.flags.scripture_fit).toBe(true);
    expect(fitting.result().lines.some((l) => l.kind === 'scripture')).toBe(true);

    newGame();
    GameState.unlockScripture('SCR_001');
    play('ENC_INVITATION', ['decline', 'id_bad']);
    play('ENC_RESULT', ['scripture', 'id_disc']);
    expect(GameState.data.flags.scripture_fit).toBe(false);
  });

  it('choices gated on a relationship only appear once it exists', () => {
    play('ENC_INVITATION', ['decline', 'id_bad']);
    const alone = Encounters.start('ENC_RESULT')!;
    alone.advance();
    alone.advance();
    expect(alone.choices().find((c) => c.choice.id === 'friend')?.locked).toBe(true);

    newGame();
    GameState.addRelationship('sara', 25);
    play('ENC_INVITATION', ['decline', 'id_bad']);
    const supported = Encounters.start('ENC_RESULT')!;
    supported.advance();
    supported.advance();
    expect(supported.choices().find((c) => c.choice.id === 'friend')?.locked).toBe(false);
  });

  it('the boss runs all four phases and resolves by how much was resisted', () => {
    play('ENC_INVITATION', ['decline', 'id_bad']);
    play('ENC_RESULT', ['pray', 'id_disc']);
    GameState.discoverMethod('isolation');
    GameState.addRelationship('sara', 30);

    const boss = Encounters.start('BOSS_ACCUSER')!;
    expect(boss.def.phases).toHaveLength(4);
    const seen: string[] = [];
    let guard = 0;
    while (!boss.finished && guard < 100) {
      guard += 1;
      const phase = boss.currentPhase();
      if (phase && !seen.includes(phase.id)) seen.push(phase.id);
      const choices = boss.choices().filter((c) => !c.locked);
      if (choices.length === 0) {
        boss.advance();
        continue;
      }
      const resisting = choices.find((c) => (c.choice.resistance ?? 0) > 0 && !c.choice.useScripture);
      boss.choose((resisting ?? choices[0]).choice.id);
    }
    expect(seen).toEqual(['p1', 'p2', 'p3', 'p4']);
    const result = boss.result();
    expect(result.resistScore).toBeGreaterThanOrEqual(3);
    expect(result.outcome).toBe('resisted');
    expect(GameState.data.completedEncounters).toContain('BOSS_ACCUSER');
  });

  it('yielding through the boss ends lower but never ends the journey', () => {
    play('ENC_INVITATION', ['decline', 'id_bad']);
    play('ENC_RESULT', ['ignore', 'id_disc']);
    const boss = Encounters.start('BOSS_ACCUSER')!;
    let guard = 0;
    while (!boss.finished && guard < 100) {
      guard += 1;
      const choices = boss.choices().filter((c) => !c.locked);
      if (choices.length === 0) {
        boss.advance();
        continue;
      }
      const yielding = choices.find((c) => (c.choice.resistance ?? 0) < 0);
      boss.choose((yielding ?? choices[0]).choice.id);
    }
    expect(boss.result().outcome).toBe('yielded');
    expect(GameState.data.spiritualStrength).toBeGreaterThanOrEqual(0);
    expect(GameState.data.completedEncounters).toContain('BOSS_ACCUSER');
  });

  it('completes the mini chapter through the full explore-decide-consequence loop', () => {
    // Prologue: the day begins at home.
    Chapters.start('prologue');
    play('ENC_MORNING', ['read']);
    expect(GameState.data.chaptersCompleted).toContain('prologue');
    expect(GameState.data.currentChapter).toBe('chapter_1');

    // Chapter 1: meet the friend, meet the claim, meet the failure.
    play('ENC_INVITATION', ['ask', 'decline2', 'id_bad']);
    play('ENC_CLAIM', ['ask_elias', 'id_dec']);
    play('ENC_ELIAS', ['learn']);
    play('ENC_REYES', ['help']);
    play('ENC_SARA', ['open_up']);
    Activities.perform('prayer');
    play('ENC_RESULT', ['friend', 'id_disc']);

    const objectives = Chapters.objectives();
    expect(objectives.filter((o) => o.done).length).toBeGreaterThanOrEqual(4);

    const boss = play('BOSS_ACCUSER', ['p1_test', 'p2_pray', 'p3_call', 'p4_small_step', 'id_combo']);
    expect(boss.result().outcome).toBe('resisted');

    expect(GameState.data.chaptersCompleted).toContain('chapter_1');
    expect(GameState.data.flags.chapter_1_done).toBe(true);
    expect(GameState.data.achievements).toContain('ach_first_chapter');
    expect(GameState.discoveredMethodCount()).toBeGreaterThanOrEqual(4);
    expect(Chapters.objectives().every((o) => o.done)).toBe(true);
  });

  it('two players reach the same chapter in measurably different condition', () => {
    play('ENC_INVITATION', ['go', 'id_bad']);
    play('ENC_GATHERING', ['stay', 'id_ent']);
    play('ENC_MORNING_AFTER', ['hide']);
    play('ENC_RESULT', ['give_up', 'id_disc']);
    const drifted = {
      strength: GameState.data.spiritualStrength,
      faith: GameState.quality('faith'),
      isolation: GameState.vulnerability('isolation'),
    };

    newGame();
    play('ENC_INVITATION', ['decline', 'id_bad']);
    play('ENC_SARA', ['open_up']);
    Activities.perform('prayer');
    play('ENC_RESULT', ['friend', 'id_disc']);
    const supported = {
      strength: GameState.data.spiritualStrength,
      faith: GameState.quality('faith'),
      isolation: GameState.vulnerability('isolation'),
    };

    expect(supported.strength).toBeGreaterThan(drifted.strength);
    expect(supported.faith).toBeGreaterThan(drifted.faith);
    expect(supported.isolation).toBeLessThan(drifted.isolation);
  });
});
