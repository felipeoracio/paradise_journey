import { Data } from '../systems/DataRegistry';
import { t } from '../systems/Localization';
import { Audio } from '../audio/AudioSystem';
import { GameState } from '../systems/GameState';
import { button, clear, el } from './dom';
import type { EncounterRun } from '../encounters/EncounterEngine';
import type { ScriptureDef } from '../systems/types';

const SPEAKER_STYLE: Record<string, string> = {
  narrator: 'narrator',
  inner_voice: 'inner',
};

/**
 * Renders one dialogue beat: portrait, name, text, and either an
 * "continue" tap target or the available choices.
 */
export class DialogueView {
  readonly root: HTMLElement;
  private box: HTMLElement;
  private typingTimer: number | null = null;
  private fullText = '';

  constructor(
    private run: EncounterRun,
    private onAdvance: () => void,
    private onChoice: (id: string) => void,
    private onScripture: (id: string) => void,
  ) {
    this.box = el('div', { class: 'dialogue-box' });
    this.root = el('div', { class: 'overlay' }, [
      el('div', { class: 'phase-banner' }),
      el('div', { class: 'dialogue' }, [this.box]),
    ]);
    this.render();
  }

  render(): void {
    clear(this.box);
    this.renderPhaseBanner();

    const node = this.run.node;
    const speakerId = node.speaker ?? 'narrator';
    const npc = Data.npc(speakerId);
    const nameKey =
      speakerId === 'player'
        ? 'ui.you'
        : speakerId === 'inner_voice'
          ? 'ui.inner_voice'
          : npc?.nameKey ?? `speaker.${speakerId}`;

    if (speakerId !== 'narrator') {
      const initial = t(nameKey).charAt(0).toUpperCase();
      this.box.appendChild(
        el('div', { class: 'speaker-row' }, [
          el('div', { class: `portrait ${SPEAKER_STYLE[speakerId] ?? ''}`.trim(), text: initial }),
          el('div', { class: 'speaker-name', text: t(nameKey) }),
        ]),
      );
    }

    const textNode = el('div', { class: 'dialogue-text' });
    this.box.appendChild(textNode);
    this.fullText = t(this.run.textKey(), { name: GameState.data.playerName });
    this.typeOut(textNode, this.fullText);

    if (this.run.pendingScripture) {
      this.renderScripturePicker();
      return;
    }

    const choices = this.run.choices();
    if (choices.length === 0) {
      this.box.appendChild(el('div', { class: 'dialogue-hint', text: t('ui.tap_continue') }));
      this.box.addEventListener('click', this.handleTap);
      return;
    }

    const list = el('div', { class: 'choices' });
    for (const item of choices) {
      const label = t(item.choice.text);
      const btn = button(label, () => {
        if (item.locked) return;
        Audio.sfx('select');
        this.onChoice(item.choice.id);
      }, { class: `choice ${item.locked ? 'locked' : ''}`.trim(), raw: true });
      if (item.locked && item.lockedHint) {
        btn.appendChild(el('span', { class: 'lock-hint', text: t(item.lockedHint) }));
      }
      list.appendChild(btn);
    }
    this.box.appendChild(list);
  }

  private renderPhaseBanner(): void {
    const banner = this.root.querySelector('.phase-banner') as HTMLElement | null;
    if (!banner) return;
    clear(banner);
    const phase = this.run.currentPhase();
    if (!phase || !this.run.def.phases) {
      banner.style.display = 'none';
      return;
    }
    banner.style.display = 'flex';
    banner.appendChild(el('span', { text: t(phase.titleKey) }));
    const dots = el('div', { class: 'phase-dots' });
    this.run.def.phases.forEach((_, index) => {
      dots.appendChild(el('div', { class: `phase-dot ${index <= phase.index ? 'active' : ''}`.trim() }));
    });
    banner.appendChild(dots);
  }

  private renderScripturePicker(): void {
    const pending = this.run.pendingScripture;
    if (!pending) return;
    const list = el('div', { class: 'choices' });
    list.appendChild(el('div', { class: 'section-title', text: t('ui.which_scripture') }));
    if (pending.options.length === 0) {
      list.appendChild(el('p', { class: 'counter', text: t('ui.no_scriptures_yet') }));
    }
    for (const scripture of pending.options) {
      list.appendChild(this.scriptureButton(scripture));
    }
    this.box.appendChild(list);
  }

  private scriptureButton(scripture: ScriptureDef): HTMLElement {
    const btn = button(
      t(`scripture.${scripture.id}.ref`),
      () => {
        Audio.sfx('confirm');
        this.onScripture(scripture.id);
      },
      { class: 'choice', raw: true },
    );
    btn.appendChild(
      el('span', { class: 'lock-hint', text: t(`scripture.${scripture.id}.text`) }),
    );
    return btn;
  }

  private handleTap = (): void => {
    if (this.typingTimer !== null) {
      this.finishTyping();
      return;
    }
    this.box.removeEventListener('click', this.handleTap);
    this.onAdvance();
  };

  private typeOut(node: HTMLElement, text: string): void {
    const speed = GameState.data.settings.textSpeed;
    if (speed >= 3 || GameState.data.settings.reduceMotion) {
      node.textContent = text;
      return;
    }
    const interval = speed === 1 ? 34 : 18;
    let index = 0;
    node.textContent = '';
    this.typingTimer = window.setInterval(() => {
      index += 1;
      node.textContent = text.slice(0, index);
      if (index >= text.length) this.finishTyping();
    }, interval);
  }

  private finishTyping(): void {
    if (this.typingTimer !== null) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    const node = this.box.querySelector('.dialogue-text');
    if (node) node.textContent = this.fullText;
  }

  destroy(): void {
    this.finishTyping();
    this.root.remove();
  }
}
