import { Data } from './DataRegistry';
import { bus, EVENTS } from './EventBus';
import { GameState } from './GameState';
import { evaluate } from './Conditions';
import { applyEffects } from './Effects';
import type { ChapterDef } from './types';

/** Chapters are pure data — adding one never touches gameplay code. */
class ChapterManager {
  current(): ChapterDef | undefined {
    return Data.chapter(GameState.data.currentChapter);
  }

  start(chapterId: string): boolean {
    const def = Data.chapter(chapterId);
    if (!def) return false;
    GameState.data.currentChapter = def.id;
    GameState.data.currentWorld = def.world;
    if (!GameState.data.currentLocation) GameState.data.currentLocation = def.startLocation;
    applyEffects(def.onStart, `chapter_start:${def.id}`);
    bus.emit(EVENTS.CHAPTER_STARTED, def.id);
    GameState.touch();
    return true;
  }

  /** Objectives with their live completion state. */
  objectives(): { id: string; textKey: string; done: boolean }[] {
    const def = this.current();
    if (!def) return [];
    return def.objectives.map((o) => ({
      id: o.id,
      textKey: o.textKey,
      done: evaluate(o.completedWhen),
    }));
  }

  activeObjective(): { id: string; textKey: string } | null {
    return this.objectives().find((o) => !o.done) ?? null;
  }

  /** Called after every encounter/activity; advances the chapter when complete. */
  refresh(): { completed?: string; started?: string } {
    const def = this.current();
    if (!def) return {};

    for (const o of def.objectives) {
      if (evaluate(o.completedWhen) && !GameState.data.objectivesCompleted.includes(o.id)) {
        GameState.data.objectivesCompleted.push(o.id);
        bus.emit(EVENTS.OBJECTIVE_CHANGED, o.id);
      }
    }

    if (!evaluate(def.completeWhen)) return {};
    if (GameState.data.chaptersCompleted.includes(def.id)) return {};

    GameState.data.chaptersCompleted.push(def.id);
    applyEffects(def.onComplete, `chapter_complete:${def.id}`);
    bus.emit(EVENTS.CHAPTER_COMPLETED, def.id);

    const next = def.next ? Data.chapter(def.next) : undefined;
    if (next?.available) {
      this.start(next.id);
      GameState.data.currentLocation = next.startLocation;
      return { completed: def.id, started: next.id };
    }
    return { completed: def.id };
  }

  playable(): ChapterDef[] {
    return Data.chapters.filter((c) => c.available).sort((a, b) => a.order - b.order);
  }

  all(): ChapterDef[] {
    return [...Data.chapters].sort((a, b) => a.order - b.order);
  }
}

export const Chapters = new ChapterManager();
