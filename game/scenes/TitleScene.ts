import { GameState, createInitialState } from '../systems/GameState';
import { Save } from '../save/SaveSystem';
import { L, LOCALES, t } from '../systems/Localization';
import { Audio } from '../audio/AudioSystem';
import { SceneManager, type Scene } from '../engine/SceneManager';
import { button, clear, el, uiRoot } from '../ui/dom';

/** Title screen: language choice up front, continue or begin a new journey. */
export class TitleScene implements Scene {
  readonly id = 'title';
  private root: HTMLElement | null = null;

  enter(): void {
    this.root = el('div', { class: 'overlay center' });
    uiRoot().appendChild(this.root);
    this.render();
  }

  exit(): void {
    this.root?.remove();
    this.root = null;
  }

  private render(): void {
    if (!this.root) return;
    clear(this.root);

    const langRow = el('div', { class: 'lang-row' });
    for (const locale of LOCALES) {
      langRow.appendChild(
        button(locale.label, () => {
          L.setLocale(locale.id);
          GameState.data.locale = locale.id;
          Audio.unlock();
          this.render();
        }, { class: L.current === locale.id ? 'active' : '', raw: true }),
      );
    }

    const panel = el('div', { class: 'panel title-screen' }, [
      el('h1', { text: t('game.title') }),
      el('p', { text: t('game.tagline') }),
      langRow,
    ]);

    if (Save.exists('auto')) {
      panel.appendChild(
        button('ui.continue_journey', () => {
          Audio.unlock();
          if (Save.load('auto')) {
            L.setLocale((GameState.data.locale as 'en' | 'es') ?? L.current);
            SceneManager.goto('world');
          }
        }, { class: 'primary' }),
      );
    }

    panel.appendChild(
      button('ui.new_journey', () => {
        Audio.unlock();
        GameState.hydrate({ ...createInitialState(), locale: L.current });
        SceneManager.goto('character_select');
      }, { class: Save.exists('auto') ? '' : 'primary' }),
    );

    panel.appendChild(el('p', { class: 'counter', text: t('game.content_note') }));
    this.root.appendChild(panel);
  }
}
