import { bus, EVENTS } from '../systems/EventBus';
import { GameState, SAVE_VERSION, createInitialState, type GameStateData } from '../systems/GameState';

const PREFIX = 'paradise_journey.save';
export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'] as const;
export type SlotId = (typeof SLOTS)[number];

export interface SaveMeta {
  slot: SlotId;
  exists: boolean;
  playerName?: string;
  chapter?: string;
  updatedAt?: number;
  saveVersion?: number;
}

/**
 * Versioned save/load. Migrations run oldest → newest so an update never
 * destroys an existing journey.
 */
class SaveSystem {
  private migrations: Record<number, (data: GameStateData) => GameStateData> = {
    // Example shape for future versions:
    // 1: (data) => ({ ...data, newField: default, saveVersion: 2 }),
  };

  write(slot: SlotId = 'auto'): boolean {
    try {
      const data = GameState.data;
      data.saveVersion = SAVE_VERSION;
      data.stats.updatedAt = Date.now();
      localStorage.setItem(`${PREFIX}.${slot}`, JSON.stringify(data));
      bus.emit(EVENTS.SAVED, slot);
      return true;
    } catch {
      return false;
    }
  }

  read(slot: SlotId = 'auto'): GameStateData | null {
    try {
      const raw = localStorage.getItem(`${PREFIX}.${slot}`);
      if (!raw) return null;
      return this.migrate(JSON.parse(raw) as GameStateData);
    } catch {
      return null;
    }
  }

  load(slot: SlotId = 'auto'): boolean {
    const data = this.read(slot);
    if (!data) return false;
    GameState.hydrate(data);
    return true;
  }

  exists(slot: SlotId = 'auto'): boolean {
    try {
      return localStorage.getItem(`${PREFIX}.${slot}`) !== null;
    } catch {
      return false;
    }
  }

  clear(slot: SlotId = 'auto'): void {
    try {
      localStorage.removeItem(`${PREFIX}.${slot}`);
    } catch {
      /* ignore */
    }
  }

  meta(): SaveMeta[] {
    return SLOTS.map((slot) => {
      const data = this.read(slot);
      return data
        ? {
            slot,
            exists: true,
            playerName: data.playerName,
            chapter: data.currentChapter,
            updatedAt: data.stats?.updatedAt,
            saveVersion: data.saveVersion,
          }
        : { slot, exists: false };
    });
  }

  /** Brings an older save forward, filling in fields added since it was written. */
  migrate(data: GameStateData): GameStateData {
    let current = data;
    let version = current.saveVersion ?? 0;
    while (version < SAVE_VERSION && this.migrations[version]) {
      current = this.migrations[version](current);
      version = current.saveVersion ?? version + 1;
    }
    // Backfill anything a newer build expects but an older save never had.
    const merged = { ...createInitialState(), ...current };
    merged.qualities = { ...createInitialState().qualities, ...(current.qualities ?? {}) };
    merged.settings = { ...createInitialState().settings, ...(current.settings ?? {}) };
    merged.stats = { ...createInitialState().stats, ...(current.stats ?? {}) };
    merged.saveVersion = SAVE_VERSION;
    return merged;
  }
}

export const Save = new SaveSystem();
