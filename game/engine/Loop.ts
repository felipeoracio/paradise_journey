/** Fixed-timestep-ish game loop that pauses when the app is backgrounded. */
export class Loop {
  private raf = 0;
  private last = 0;
  private running = false;

  constructor(private update: (dt: number) => void) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Battery friendliness: no frames while the app is in the background. */
  attachVisibilityHandling(onHide?: () => void): void {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stop();
        onHide?.();
      } else {
        this.start();
      }
    });
  }
}
