import { Data } from '../systems/DataRegistry';
import { GameState } from '../systems/GameState';
import { Chapters } from '../systems/ChapterManager';
import { MethodEngine } from '../systems/MethodEngine';
import { Scriptures } from '../systems/ScriptureSystem';
import { Achievements } from '../systems/Achievements';
import { Chains } from '../systems/ChainSystem';
import { Save } from '../save/SaveSystem';
import { L, LOCALES, t } from '../systems/Localization';
import { Audio } from '../audio/AudioSystem';
import { QUALITY_IDS } from '../systems/types';
import { button, clear, el, meter } from './dom';
import { showToast } from './Toast';

type TabId =
  | 'journey'
  | 'qualities'
  | 'scriptures'
  | 'methods'
  | 'relationships'
  | 'objectives'
  | 'achievements'
  | 'settings';

const TABS: { id: TabId; key: string }[] = [
  { id: 'journey', key: 'menu.journey' },
  { id: 'qualities', key: 'menu.qualities' },
  { id: 'scriptures', key: 'menu.scriptures' },
  { id: 'methods', key: 'menu.methods' },
  { id: 'relationships', key: 'menu.relationships' },
  { id: 'objectives', key: 'menu.objectives' },
  { id: 'achievements', key: 'menu.achievements' },
  { id: 'settings', key: 'menu.settings' },
];

/** The player menu: journey, qualities, scriptures, methods, people, settings. */
export class MenuView {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private tabsRow: HTMLElement;
  private tab: TabId = 'journey';

  constructor(private onClose: () => void, private onDevTools?: () => void) {
    this.body = el('div', { class: 'menu-body' });
    this.tabsRow = el('div', { class: 'menu-tabs' });
    const panel = el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [
        el('h3', { text: t('ui.player_menu'), style: 'margin:0' }),
        button('ui.close', () => this.onClose(), { class: 'small ghost' }),
      ]),
      this.tabsRow,
      this.body,
    ]);
    this.root = el('div', { class: 'overlay center' }, [panel]);
    this.buildTabs();
    this.renderTab();
  }

  private buildTabs(): void {
    clear(this.tabsRow);
    for (const tab of TABS) {
      const btn = button(tab.key, () => {
        this.tab = tab.id;
        Audio.sfx('select');
        this.buildTabs();
        this.renderTab();
      }, { class: this.tab === tab.id ? 'active' : '' });
      this.tabsRow.appendChild(btn);
    }
  }

  private renderTab(): void {
    clear(this.body);
    switch (this.tab) {
      case 'journey': return this.renderJourney();
      case 'qualities': return this.renderQualities();
      case 'scriptures': return this.renderScriptures();
      case 'methods': return this.renderMethods();
      case 'relationships': return this.renderRelationships();
      case 'objectives': return this.renderObjectives();
      case 'achievements': return this.renderAchievements();
      case 'settings': return this.renderSettings();
    }
  }

  /* ------------------------------ tabs ------------------------------ */

  private renderJourney(): void {
    const s = GameState.data;
    const chapter = Chapters.current();
    const character = Data.character(s.characterId);
    this.body.appendChild(
      el('div', { class: 'card' }, [
        el('h4', { text: s.playerName || t('ui.traveller') }),
        el('p', { text: character ? t(character.nameKey) : '' }),
        el('p', { text: chapter ? `${t(chapter.titleKey)} — ${t(chapter.subtitleKey)}` : '' }),
        el('p', { text: t('ui.day_time', { day: s.day, time: t(`ui.time.${s.timeSlot}`) }) }),
      ]),
    );

    const strength = el('div', { class: 'card' }, [
      el('h4', { text: t('ui.spiritual_strength') }),
      meter(s.spiritualStrength, 100, s.spiritualStrength < 35 ? 'low' : ''),
      el('p', { text: t(`ui.strength_state.${strengthBand(s.spiritualStrength)}`) }),
    ]);
    this.body.appendChild(strength);

    for (const chainState of Chains.activeChains()) {
      const def = Data.chain(chainState.chainId);
      if (!def) continue;
      const stage = def.stages[chainState.stage];
      this.body.appendChild(
        el('div', { class: 'card' }, [
          el('span', { class: 'tag', text: t('ui.active_chain') }),
          el('h4', { text: t(def.titleKey) }),
          el('p', { text: t('ui.chain_stage', { stage: chainState.stage + 1, total: def.stages.length, method: t(`method.${stage.method}.name`) }) }),
          el('p', { text: t('ui.chain_next', { methods: Chains.potentialNext(def.id).map((m) => t(`method.${m}.name`)).join(', ') }) }),
        ]),
      );
    }

    for (const chapter2 of Chapters.all()) {
      const done = GameState.data.chaptersCompleted.includes(chapter2.id);
      const current = chapter2.id === GameState.data.currentChapter;
      this.body.appendChild(
        el('div', { class: `card ${chapter2.available ? '' : 'locked'}`.trim() }, [
          el('span', { class: 'tag', text: done ? t('ui.completed') : current ? t('ui.current') : chapter2.available ? t('ui.available') : t('ui.later') }),
          el('h4', { text: chapter2.available || done ? t(chapter2.titleKey) : '???' }),
          el('p', { text: chapter2.available || done ? t(chapter2.subtitleKey) : t('ui.not_yet_written') }),
        ]),
      );
    }
  }

  private renderQualities(): void {
    this.body.appendChild(el('p', { class: 'counter', text: t('ui.qualities_intro') }));
    for (const id of QUALITY_IDS) {
      const value = GameState.quality(id);
      this.body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('h4', { text: t(`quality.${id}.name`) }),
            el('span', { class: 'counter', text: String(value) }),
          ]),
          meter(value),
          el('p', { text: t(`quality.${id}.protects`) }),
        ]),
      );
    }

    const vulns = Object.entries(GameState.data.vulnerabilities).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    if (vulns.length) {
      this.body.appendChild(el('div', { class: 'section-title', text: t('ui.vulnerabilities') }));
      for (const [key, value] of vulns.slice(0, 8)) {
        this.body.appendChild(
          el('div', { class: 'card' }, [
            el('div', { class: 'row' }, [
              el('h4', { text: t(`method.${key}.name`) }),
              el('span', { class: 'counter', text: String(value) }),
            ]),
            meter(value, 100, 'small low'),
          ]),
        );
      }
    }
  }

  private renderScriptures(): void {
    const progress = Scriptures.progress();
    this.body.appendChild(el('p', { class: 'counter', text: t('ui.scriptures_found', { found: progress.found, total: progress.total }) }));
    for (const scripture of Data.scriptures) {
      const found = GameState.hasScripture(scripture.id);
      this.body.appendChild(
        el('div', { class: `card ${found ? '' : 'locked'}`.trim() }, [
          el('h4', { text: found ? t(`scripture.${scripture.id}.ref`) : '???' }),
          el('p', { class: 'scripture-text', text: found ? t(`scripture.${scripture.id}.text`) : t('ui.scripture_undiscovered') }),
          found
            ? el('p', { class: 'counter', text: t('ui.helps_against', { methods: scripture.methods.map((m) => t(`method.${m}.name`)).join(', ') }) })
            : el('span', {}),
        ]),
      );
    }
  }

  private renderMethods(): void {
    const progress = MethodEngine.progress();
    this.body.appendChild(
      el('p', { class: 'counter', text: t('ui.methods_discovered', { found: progress.found, total: progress.total }) }),
    );
    const discovered = Data.methods.filter((m) => GameState.isMethodDiscovered(m.key));
    const undiscovered = Data.methods.filter((m) => !GameState.isMethodDiscovered(m.key));

    if (discovered.length > 0) {
      this.body.appendChild(el('div', { class: 'section-title', text: t('ui.recognized') }));
    }
    for (const method of discovered) {
      const record = GameState.methodRecord(method.key);
      const scriptureInfo = Scriptures.forMethod(method.key);
      this.body.appendChild(
        el('div', { class: 'card' }, [
          el('span', { class: 'tag', text: t(`category.${method.category}`) }),
          el('h4', { text: `${method.num}. ${t(`method.${method.key}.name`)}` }),
          el('p', { text: t(`method.${method.key}.desc`) }),
          el('p', { class: 'counter', text: t('ui.counters', { qualities: `${t(`quality.${method.primaryCounter}.name`)}, ${t(`quality.${method.secondaryCounter}.name`)}` }) }),
          el('p', { class: 'counter', text: t('ui.encountered_times', { count: record.encounters }) }),
          el('p', { class: 'counter', text: t('ui.scriptures_for_method', { found: scriptureInfo.found.length, total: scriptureInfo.total }) }),
          el('p', { class: 'counter', text: t('ui.leads_to', { methods: method.chainNext.map((m) => t(`method.${m}.name`)).join(', ') }) }),
        ]),
      );
    }

    if (undiscovered.length > 0) {
      this.body.appendChild(el('div', { class: 'section-title', text: t('ui.not_yet_recognized') }));
    }
    for (const method of undiscovered) {
      this.body.appendChild(
        el('div', { class: 'card locked' }, [
          el('h4', { text: `${method.num}. ???` }),
          el('p', { text: t('ui.method_undiscovered') }),
        ]),
      );
    }
  }

  private renderRelationships(): void {
    for (const npc of Data.npcs) {
      const rel = GameState.relationship(npc.id);
      const isCompanion = GameState.hasCompanion(npc.id);
      this.body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('h4', { text: t(npc.nameKey) }),
            el('span', { class: 'counter', text: t(`npc_type.${npc.type}`) }),
          ]),
          meter(Math.max(0, rel.level)),
          el('p', { text: t('ui.trust_level', { trust: rel.trust, interactions: rel.interactions }) }),
          isCompanion && npc.companion
            ? el('p', { class: 'tag', text: t('ui.companion_specialty', { specialty: t(`specialty.${npc.companion.specialty}`) }) })
            : el('span', {}),
        ]),
      );
    }
  }

  private renderObjectives(): void {
    const objectives = Chapters.objectives();
    if (objectives.length === 0) {
      this.body.appendChild(el('p', { class: 'counter', text: t('ui.objective_none') }));
    }
    for (const objective of objectives) {
      this.body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('h4', { text: t(objective.textKey) }),
            el('span', { class: 'counter', text: objective.done ? '✓' : '·' }),
          ]),
        ]),
      );
    }
  }

  private renderAchievements(): void {
    const progress = Achievements.progress();
    this.body.appendChild(el('p', { class: 'counter', text: t('ui.achievements_earned', { earned: progress.earned, total: progress.total }) }));
    for (const achievement of Data.achievements) {
      const earned = GameState.data.achievements.includes(achievement.id);
      if (!earned && achievement.hidden) continue;
      this.body.appendChild(
        el('div', { class: `card ${earned ? '' : 'locked'}`.trim() }, [
          el('h4', { text: t(achievement.titleKey) }),
          el('p', { text: t(achievement.descriptionKey) }),
        ]),
      );
    }
  }

  private renderSettings(): void {
    const settings = GameState.data.settings;

    const langRow = el('div', { class: 'lang-row' });
    for (const locale of LOCALES) {
      langRow.appendChild(
        button(locale.label, () => {
          L.setLocale(locale.id);
          GameState.data.locale = locale.id;
          Save.write('auto');
          this.buildTabs();
          this.renderTab();
        }, { class: L.current === locale.id ? 'active small' : 'small', raw: true }),
      );
    }
    this.body.appendChild(el('div', { class: 'card' }, [el('h4', { text: t('ui.language') }), langRow]));

    this.body.appendChild(this.toggleCard('ui.music', settings.music, (value) => {
      settings.music = value;
      Audio.setMusicEnabled(value);
    }));
    this.body.appendChild(this.toggleCard('ui.sfx', settings.sfx, (value) => { settings.sfx = value; }));
    this.body.appendChild(this.toggleCard('ui.reduce_motion', settings.reduceMotion, (value) => { settings.reduceMotion = value; }));

    const speedCard = el('div', { class: 'card' }, [el('h4', { text: t('ui.text_speed') })]);
    const speedRow = el('div', { class: 'lang-row' });
    ([1, 2, 3] as const).forEach((speed) => {
      speedRow.appendChild(
        button(`ui.text_speed.${speed}`, () => {
          settings.textSpeed = speed;
          this.renderTab();
        }, { class: settings.textSpeed === speed ? 'active small' : 'small' }),
      );
    });
    speedCard.appendChild(speedRow);
    this.body.appendChild(speedCard);

    const saveCard = el('div', { class: 'card' }, [el('h4', { text: t('ui.save_game') })]);
    const saveRow = el('div', { class: 'lang-row' });
    saveRow.appendChild(button('ui.save_now', () => {
      Save.write('slot1');
      showToast('ui.saved');
    }, { class: 'small' }));
    saveRow.appendChild(button('ui.load_save', () => {
      if (Save.load('slot1')) {
        showToast('ui.loaded');
        this.onClose();
      } else {
        showToast('ui.no_save');
      }
    }, { class: 'small' }));
    saveCard.appendChild(saveRow);
    saveCard.appendChild(el('p', { class: 'counter', text: t('ui.autosave_note') }));
    this.body.appendChild(saveCard);

    if (this.onDevTools) {
      this.body.appendChild(
        el('div', { class: 'card' }, [
          el('h4', { text: t('ui.dev_tools') }),
          button('ui.open_dev_tools', () => this.onDevTools?.(), { class: 'small' }),
        ]),
      );
    }
  }

  private toggleCard(labelKey: string, value: boolean, onChange: (value: boolean) => void): HTMLElement {
    const card = el('div', { class: 'card' });
    const row = el('div', { class: 'row' }, [el('h4', { text: t(labelKey) })]);
    const btn = button(value ? 'ui.on' : 'ui.off', () => {
      const next = !value;
      onChange(next);
      this.renderTab();
    }, { class: 'small' });
    row.appendChild(btn);
    card.appendChild(row);
    return card;
  }

  destroy(): void {
    this.root.remove();
  }
}

function strengthBand(value: number): 'high' | 'mid' | 'low' {
  if (value >= 65) return 'high';
  if (value >= 35) return 'mid';
  return 'low';
}
