import { bus, EVENTS } from '../systems/EventBus';
import { GameState } from '../systems/GameState';
import { Chapters } from '../systems/ChapterManager';
import { L, t } from '../systems/Localization';
import { Input } from '../engine/Input';
import { button, clear, el } from './dom';

/**
 * Exploration HUD — deliberately minimal: spiritual strength, the current
 * objective, movement, interact and menu. Detailed stats live in the menu.
 */
export class Hud {
  readonly root: HTMLElement;
  private strengthFill: HTMLElement;
  private strengthMeter: HTMLElement;
  private objectiveText: HTMLElement;
  private locationLabel: HTMLElement;
  private interactBtn: HTMLButtonElement;
  private unsubscribe: (() => void)[] = [];

  constructor(onInteract: () => void, onMenu: () => void) {
    this.strengthFill = el('div', { class: 'meter-fill' });
    this.strengthMeter = el('div', { class: 'meter' }, [this.strengthFill]);
    this.objectiveText = el('b', { text: '' });
    this.locationLabel = el('div', { class: 'location-name' });

    const left = el('button', { class: 'btn', type: 'button', 'aria-label': 'left' }, ['◀']);
    const right = el('button', { class: 'btn', type: 'button', 'aria-label': 'right' }, ['▶']);
    Input.bindHold(left, 'left');
    Input.bindHold(right, 'right');

    this.interactBtn = button('verb.interact', onInteract, { class: 'primary interact-btn' });
    this.interactBtn.hidden = true;

    this.root = el('div', { class: 'hud' }, [
      el('div', { class: 'hud-top' }, [
        el('div', { class: 'strength-box' }, [
          el('div', { class: 'strength-label', text: t('ui.spiritual_strength') }),
          this.strengthMeter,
        ]),
        el('div', { class: 'objective' }, [
          el('span', { text: t('ui.objective') }),
          this.objectiveText,
        ]),
        button('ui.menu', onMenu, { class: 'small ghost' }),
      ]),
      this.locationLabel,
      el('div', { class: 'hud-controls' }, [
        el('div', { class: 'dpad' }, [left, right]),
        el('div', { class: 'action-stack' }, [this.interactBtn]),
      ]),
    ]);

    this.unsubscribe.push(
      bus.on(EVENTS.STRENGTH_CHANGED, () => this.refresh()),
      bus.on(EVENTS.OBJECTIVE_CHANGED, () => this.refresh()),
      bus.on(EVENTS.LOCALE_CHANGED, () => this.rebuildLabels()),
    );
    this.refresh();
  }

  /** Shows/hides the contextual interact button. */
  setPrompt(labelKey: string | null, targetKey?: string): void {
    if (!labelKey) {
      this.interactBtn.hidden = true;
      return;
    }
    this.interactBtn.hidden = false;
    this.interactBtn.textContent = targetKey
      ? `${t(labelKey)} · ${t(targetKey)}`
      : t(labelKey);
  }

  setLocation(nameKey: string): void {
    this.locationLabel.textContent = t(nameKey);
  }

  refresh(): void {
    const strength = GameState.data.spiritualStrength;
    this.strengthFill.style.width = `${Math.max(0, Math.min(100, strength))}%`;
    this.strengthMeter.className = strength < 35 ? 'meter low' : 'meter';
    const objective = Chapters.activeObjective();
    this.objectiveText.textContent = objective ? t(objective.textKey) : t('ui.objective_none');
  }

  private rebuildLabels(): void {
    const box = this.root.querySelector('.strength-label');
    if (box) box.textContent = t('ui.spiritual_strength');
    const label = this.root.querySelector('.objective span');
    if (label) label.textContent = t('ui.objective');
    this.refresh();
    document.documentElement.lang = L.current;
  }

  destroy(): void {
    for (const off of this.unsubscribe) off();
    clear(this.root);
    this.root.remove();
  }
}
