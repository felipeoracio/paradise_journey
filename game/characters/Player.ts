import type { InputState } from '../engine/Input';
import type { LocationDef } from '../systems/types';

const SPEED = 210;

/** Player entity: horizontal walking with collision against location bounds. */
export class Player {
  x = 0;
  facing: 1 | -1 = 1;
  moving = false;

  constructor(x: number) {
    this.x = x;
  }

  update(dt: number, input: InputState, location: LocationDef): void {
    let dx = 0;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
    this.moving = dx !== 0;
    if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
    this.x = clamp(this.x + dx * SPEED * dt, 40, Math.max(40, location.width - 40));
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
