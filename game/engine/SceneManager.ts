import { bus, EVENTS } from '../systems/EventBus';

export interface Scene {
  readonly id: string;
  enter(params?: Record<string, unknown>): void;
  exit(): void;
  update?(dt: number): void;
  /** Return true if the scene handled the back/pause request. */
  onBack?(): boolean;
}

/** Scene stack with a simple fade transition handled by CSS. */
class SceneManagerImpl {
  private scenes = new Map<string, Scene>();
  private stack: Scene[] = [];

  register(scene: Scene): void {
    this.scenes.set(scene.id, scene);
  }

  get current(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  /** Replaces the whole stack. */
  goto(id: string, params?: Record<string, unknown>): void {
    while (this.stack.length) this.stack.pop()?.exit();
    this.push(id, params);
  }

  /** Keeps the scene below alive (used for menus over the world). */
  push(id: string, params?: Record<string, unknown>): void {
    const scene = this.scenes.get(id);
    if (!scene) throw new Error(`Unknown scene: ${id}`);
    this.stack.push(scene);
    scene.enter(params);
    bus.emit(EVENTS.SCENE_CHANGED, scene.id);
  }

  pop(): void {
    const scene = this.stack.pop();
    scene?.exit();
    bus.emit(EVENTS.SCENE_CHANGED, this.current?.id ?? '');
  }

  update(dt: number): void {
    this.current?.update?.(dt);
  }

  back(): void {
    if (this.current?.onBack?.()) return;
    if (this.stack.length > 1) this.pop();
  }

  has(id: string): boolean {
    return this.scenes.has(id);
  }
}

export const SceneManager = new SceneManagerImpl();
