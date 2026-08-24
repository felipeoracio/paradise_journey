import { Data } from '../systems/DataRegistry';
import { GameState } from '../systems/GameState';
import { Relationships } from '../systems/RelationshipSystem';
import { Chapters } from '../systems/ChapterManager';
import { Save } from '../save/SaveSystem';
import { t } from '../systems/Localization';
import { SceneManager, type Scene } from '../engine/SceneManager';
import { button, clear, el, uiRoot } from '../ui/dom';
import { QUALITY_IDS, type QualityId } from '../systems/types';

/** Character selection — archetypes share every system; exposure differs. */
export class CharacterSelectScene implements Scene {
  readonly id = 'character_select';
  private root: HTMLElement | null = null;
  private selected = '';
  private nameInput: HTMLInputElement | null = null;

  enter(): void {
    this.selected = Data.characters.find((c) => c.available)?.id ?? '';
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

    this.nameInput = el('input', {
      type: 'text',
      maxlength: 18,
      placeholder: t('ui.name_placeholder'),
      value: this.nameInput?.value ?? '',
    });

    const panel = el('div', { class: 'panel' }, [
      el('h3', { text: t('ui.choose_character'), style: 'margin-top:0' }),
      el('div', { class: 'field' }, [el('label', { text: t('ui.your_name') }), this.nameInput]),
      el('div', { style: 'height:10px' }),
    ]);

    for (const character of Data.characters) {
      const card = el('div', { class: `card ${character.available ? '' : 'locked'}`.trim() }, [
        el('div', { class: 'row' }, [
          el('h4', { text: t(character.nameKey) }),
          el('span', { class: 'counter', text: character.available ? '' : t('ui.later') }),
        ]),
        el('p', { text: t(character.descriptionKey) }),
        el('p', { class: 'counter', text: t('ui.more_exposed_to', { methods: character.exposureTags.map((m) => t(`method.${m}.name`)).join(', ') }) }),
      ]);
      if (character.available) {
        card.appendChild(
          button(this.selected === character.id ? 'ui.selected' : 'ui.select', () => {
            this.selected = character.id;
            this.render();
          }, { class: this.selected === character.id ? 'small active' : 'small' }),
        );
      }
      panel.appendChild(card);
    }

    panel.appendChild(el('div', { style: 'height:10px' }));
    panel.appendChild(button('ui.begin_journey', () => this.begin(), { class: 'primary' }));
    this.root.appendChild(panel);
  }

  private begin(): void {
    const character = Data.character(this.selected);
    if (!character) return;
    const name = (this.nameInput?.value ?? '').trim();
    GameState.data.playerName = name || t('ui.traveller');
    GameState.data.characterId = character.id;
    for (const id of QUALITY_IDS) {
      const value = character.startingQualities[id as QualityId];
      if (typeof value === 'number') GameState.setQuality(id, value);
    }
    Relationships.initialize();
    const first = Chapters.playable()[0];
    if (first) {
      GameState.data.currentLocation = first.startLocation;
      Chapters.start(first.id);
    }
    Save.write('auto');
    SceneManager.goto('world');
  }
}
