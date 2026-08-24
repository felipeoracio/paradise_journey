export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  interactPressed: boolean;
  pausePressed: boolean;
}

/**
 * Mobile-first input: on-screen touch buttons are the primary control;
 * keyboard/gamepad-style keys exist for desktop testing.
 * Touch targets are sized in CSS (minimum 56px) — see game/ui/styles.css.
 */
class InputSystem {
  private state: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    interactPressed: false,
    pausePressed: false,
  };

  private keyMap: Record<string, keyof InputState> = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
  };

  private enabled = true;

  attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseAll);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.releaseAll);
  }

  /** Disabled while dialogue/menus are open so the player can't walk behind them. */
  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) this.releaseAll();
  }

  /** Binds a DOM button to a held direction (pointer events cover touch + mouse). */
  bindHold(el: HTMLElement, key: 'left' | 'right' | 'up' | 'down'): void {
    const down = (e: Event) => {
      e.preventDefault();
      this.state[key] = true;
    };
    const up = (e: Event) => {
      e.preventDefault();
      this.state[key] = false;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  press(key: 'interactPressed' | 'pausePressed'): void {
    this.state[key] = true;
  }

  read(): InputState {
    if (!this.enabled) {
      return { left: false, right: false, up: false, down: false, interactPressed: false, pausePressed: false };
    }
    return { ...this.state };
  }

  /** Clears one-shot presses; called once per frame after reading. */
  endFrame(): void {
    this.state.interactPressed = false;
    this.state.pausePressed = false;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const mapped = this.keyMap[e.code];
    if (mapped) {
      this.state[mapped] = true as never;
      e.preventDefault();
    }
    if (e.code === 'Space' || e.code === 'Enter') this.press('interactPressed');
    if (e.code === 'Escape') this.press('pausePressed');
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const mapped = this.keyMap[e.code];
    if (mapped) this.state[mapped] = false as never;
  };

  private releaseAll = (): void => {
    this.state.left = false;
    this.state.right = false;
    this.state.up = false;
    this.state.down = false;
  };
}

export const Input = new InputSystem();
