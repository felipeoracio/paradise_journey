type Handler = (payload?: unknown) => void;

/** Minimal pub/sub so systems and UI never import each other directly. */
class Bus {
  private handlers = new Map<string, Set<Handler>>();

  on(event: string, fn: Handler): () => void {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(fn);
    return () => this.off(event, fn);
  }

  off(event: string, fn: Handler): void {
    this.handlers.get(event)?.delete(fn);
  }

  emit(event: string, payload?: unknown): void {
    this.handlers.get(event)?.forEach((fn) => fn(payload));
  }

  clear(): void {
    this.handlers.clear();
  }
}

export const bus = new Bus();

export const EVENTS = {
  STATE_CHANGED: 'state:changed',
  QUALITY_CHANGED: 'state:quality',
  STRENGTH_CHANGED: 'state:strength',
  METHOD_DISCOVERED: 'method:discovered',
  METHOD_TRIGGERED: 'method:triggered',
  SCRIPTURE_UNLOCKED: 'scripture:unlocked',
  CHAIN_STARTED: 'chain:started',
  CHAIN_ADVANCED: 'chain:advanced',
  CHAIN_BROKEN: 'chain:broken',
  ACHIEVEMENT_UNLOCKED: 'achievement:unlocked',
  OBJECTIVE_CHANGED: 'objective:changed',
  CHAPTER_STARTED: 'chapter:started',
  CHAPTER_COMPLETED: 'chapter:completed',
  LOCALE_CHANGED: 'locale:changed',
  SCENE_CHANGED: 'scene:changed',
  CRISIS_TRIGGERED: 'crisis:triggered',
  TIME_ADVANCED: 'time:advanced',
  SAVED: 'save:written',
  TOAST: 'ui:toast',
} as const;
