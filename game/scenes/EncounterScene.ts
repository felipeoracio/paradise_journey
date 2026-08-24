import { Data } from '../systems/DataRegistry';
import { GameState } from '../systems/GameState';
import { Encounters, type EncounterRun } from '../encounters/EncounterEngine';
import { Chapters } from '../systems/ChapterManager';
import { Audio } from '../audio/AudioSystem';
import { SceneManager, type Scene } from '../engine/SceneManager';
import { Input } from '../engine/Input';
import { DialogueView } from '../ui/DialogueView';
import { buildResultsView } from '../ui/ResultsView';
import { uiRoot } from '../ui/dom';

/**
 * Plays one encounter to its end, then shows the results screen.
 * Nothing encounter-specific lives here — the data drives every beat.
 */
export class EncounterScene implements Scene {
  readonly id = 'encounter';
  private run: EncounterRun | null = null;
  private view: DialogueView | null = null;
  private results: HTMLElement | null = null;
  private onDone: (() => void) | null = null;

  enter(params?: Record<string, unknown>): void {
    // Movement stays disabled for the whole encounter, whoever started it.
    Input.setEnabled(false);
    const encounterId = String(params?.encounterId ?? '');
    this.onDone = (params?.onDone as (() => void) | undefined) ?? null;

    const run = Encounters.start(encounterId);
    if (!run) {
      this.finish();
      return;
    }
    this.run = run;

    const method = run.activeMethod();
    const audioTheme = method ? Data.method(method)?.audioTheme : undefined;
    Audio.setTheme(audioTheme ?? 'neutral');

    this.view = new DialogueView(
      run,
      () => this.advance(),
      (choiceId) => this.choose(choiceId),
      (scriptureId) => this.applyScripture(scriptureId),
    );
    uiRoot().appendChild(this.view.root);
  }

  exit(): void {
    Input.setEnabled(true);
    this.view?.destroy();
    this.view = null;
    this.results?.remove();
    this.results = null;
  }

  private advance(): void {
    if (!this.run) return;
    const alive = this.run.advance();
    if (!alive || this.run.finished) {
      this.showResults();
      return;
    }
    this.rebuild();
  }

  private choose(choiceId: string): void {
    if (!this.run) return;
    this.run.choose(choiceId);
    if (this.run.finished) {
      this.showResults();
      return;
    }
    this.rebuild();
  }

  private applyScripture(scriptureId: string): void {
    if (!this.run) return;
    this.run.applyScripture(scriptureId);
    if (this.run.finished) {
      this.showResults();
      return;
    }
    this.rebuild();
  }

  private rebuild(): void {
    if (!this.run) return;
    this.view?.destroy();
    this.view = new DialogueView(
      this.run,
      () => this.advance(),
      (choiceId) => this.choose(choiceId),
      (scriptureId) => this.applyScripture(scriptureId),
    );
    uiRoot().appendChild(this.view.root);
  }

  private showResults(): void {
    if (!this.run) return;
    const result = this.run.result();
    this.view?.destroy();
    this.view = null;
    Audio.sfx(result.outcome === 'resisted' ? 'reward' : 'confirm');
    Audio.setTheme('neutral');
    this.results = buildResultsView(result, () => this.finish());
    uiRoot().appendChild(this.results);
    Chapters.refresh();
  }

  private finish(): void {
    const callback = this.onDone;
    this.onDone = null;
    GameState.data.currentEncounter = null;
    SceneManager.pop();
    callback?.();
  }
}
