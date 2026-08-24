/**
 * Development mode flag. Set from `?dev=1` at boot, so it survives starting a
 * new journey or loading a save (which would otherwise reset the settings).
 * Release builds simply never pass the flag.
 */
class DevMode {
  private forced = false;

  enableFromUrl(search: string): void {
    this.forced = new URLSearchParams(search).get('dev') === '1';
  }

  get enabled(): boolean {
    return this.forced;
  }

  set(value: boolean) {
    this.forced = value;
  }
}

export const Dev = new DevMode();
