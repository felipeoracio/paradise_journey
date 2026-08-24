import { Data } from '../systems/DataRegistry';
import { GameState, createInitialState } from '../systems/GameState';
import { MethodEngine } from '../systems/MethodEngine';
import { Chains } from '../systems/ChainSystem';
import { Chapters } from '../systems/ChapterManager';
import { Relationships } from '../systems/RelationshipSystem';
import { Save } from '../save/SaveSystem';
import { L, t } from '../systems/Localization';
import { SceneManager, type Scene } from '../engine/SceneManager';
import { button, clear, el, uiRoot } from '../ui/dom';
import { showToast } from '../ui/Toast';
import { QUALITY_IDS } from '../systems/types';

type DevTab = 'debugger' | 'cheats' | 'encounters' | 'content';

/**
 * Development-only screen (Steps 32-34): method debugger, cheats and an
 * encounter browser that can launch any encounter without replaying the story.
 * Enabled with ?dev=1 or the settings toggle; never shown in a release build.
 */
export class DevToolsScene implements Scene {
  readonly id = 'devtools';
  private root: HTMLElement | null = null;
  private tab: DevTab = 'debugger';
  private method = 'discouragement';
  private onDone: (() => void) | null = null;

  enter(params?: Record<string, unknown>): void {
    this.onDone = (params?.onDone as (() => void) | undefined) ?? null;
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
    const body = el('div', { class: 'menu-body' });
    const tabs = el('div', { class: 'menu-tabs' });
    for (const id of ['debugger', 'cheats', 'encounters', 'content'] as DevTab[]) {
      tabs.appendChild(
        button(`dev.tab.${id}`, () => {
          this.tab = id;
          this.render();
        }, { class: this.tab === id ? 'active' : '' }),
      );
    }

    const panel = el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [
        el('h3', { text: t('ui.dev_tools'), style: 'margin:0' }),
        button('ui.close', () => this.close(), { class: 'small ghost' }),
      ]),
      tabs,
      body,
    ]);
    this.root.appendChild(panel);

    if (this.tab === 'debugger') this.renderDebugger(body);
    if (this.tab === 'cheats') this.renderCheats(body);
    if (this.tab === 'encounters') this.renderEncounters(body);
    if (this.tab === 'content') this.renderContent(body);
  }

  private renderDebugger(body: HTMLElement): void {
    const picker = el('div', { class: 'menu-tabs' });
    for (const method of Data.methods.filter((m) => m.implemented)) {
      picker.appendChild(
        button(t(`method.${method.key}.name`), () => {
          this.method = method.key;
          this.render();
        }, { class: this.method === method.key ? 'active' : '', raw: true }),
      );
    }
    body.appendChild(picker);

    const breakdown = MethodEngine.difficulty(this.method);
    const lines: [string, string | number][] = [
      ['method', this.method],
      ['base difficulty', breakdown.base],
      ['+ vulnerability', breakdown.vulnerability],
      ['+ archetype exposure', breakdown.exposure],
      ['+ chain escalation', breakdown.chainEscalation],
      [`- ${breakdown.primaryCounter.id} (${breakdown.primaryCounter.value})`, -breakdown.primaryCounter.applied],
      [`- ${breakdown.secondaryCounter.id} (${breakdown.secondaryCounter.value})`, -breakdown.secondaryCounter.applied],
      ['- strength margin', -breakdown.strengthBonus],
      ['- companion relief', -breakdown.companionRelief],
      ['= final difficulty', `${breakdown.final} (${breakdown.band})`],
      ['potential next', breakdown.potentialNext.join(', ')],
    ];
    const card = el('div', { class: 'card' });
    for (const [label, value] of lines) {
      card.appendChild(el('div', { class: 'dev-line' }, [el('b', { text: `${label}: ` }), String(value)]));
    }
    body.appendChild(card);

    const vulnRow = el('div', { class: 'lang-row' });
    for (const delta of [-20, -10, 10, 20]) {
      vulnRow.appendChild(
        button(`vuln ${delta > 0 ? '+' : ''}${delta}`, () => {
          GameState.addVulnerability(this.method, delta);
          this.render();
        }, { class: 'small', raw: true }),
      );
    }
    body.appendChild(el('div', { class: 'card' }, [el('h4', { text: 'Set vulnerability' }), vulnRow]));

    for (const chain of Data.chains) {
      const state = GameState.data.chains[chain.id];
      body.appendChild(
        el('div', { class: 'card' }, [
          el('h4', { text: chain.id }),
          el('div', { class: 'dev-line', text: state ? `stage ${state.stage} · active=${state.active} · broken=${state.broken} · escalation=${state.escalation}` : 'not started' }),
          el('div', { class: 'lang-row' }, [
            button('start', () => { Chains.start(chain.id); this.render(); }, { class: 'small', raw: true }),
            button('advance', () => { Chains.advance(chain.id); this.render(); }, { class: 'small', raw: true }),
            button('break', () => { Chains.break(chain.id); this.render(); }, { class: 'small', raw: true }),
          ]),
        ]),
      );
    }
  }

  private renderCheats(body: HTMLElement): void {
    const actions: [string, () => void][] = [
      ['Unlock all scriptures', () => Data.scriptures.forEach((s) => GameState.unlockScripture(s.id))],
      ['Unlock all methods', () => Data.methods.forEach((m) => GameState.discoverMethod(m.key))],
      ['Qualities +10', () => QUALITY_IDS.forEach((q) => GameState.addQuality(q, 10))],
      ['Qualities -10', () => QUALITY_IDS.forEach((q) => GameState.addQuality(q, -10))],
      ['Strength +25', () => GameState.addStrength(25)],
      ['Strength -25', () => GameState.addStrength(-25)],
      ['Strength = 0 (crisis)', () => GameState.addStrength(-100)],
      ['Reset story flags', () => { GameState.data.flags = {}; GameState.data.completedEncounters = []; }],
      ['Max relationships', () => Data.npcs.forEach((n) => GameState.addRelationship(n.id, 100))],
      ['Add Sara as companion', () => GameState.addCompanion('sara')],
      ['Wipe save + restart', () => {
        Save.clear('auto');
        GameState.hydrate(createInitialState());
        SceneManager.goto('title');
      }],
    ];
    for (const [label, action] of actions) {
      body.appendChild(
        button(label, () => {
          action();
          showToast('ui.dev_applied');
          this.render();
        }, { class: 'small', raw: true }),
      );
    }

    body.appendChild(el('div', { class: 'section-title', text: 'Jump chapter' }));
    const chapterRow = el('div', { class: 'lang-row' });
    for (const chapter of Chapters.all()) {
      chapterRow.appendChild(
        button(chapter.id, () => {
          Chapters.start(chapter.id);
          GameState.data.currentLocation = chapter.startLocation;
          showToast('ui.dev_applied');
        }, { class: 'small', raw: true }),
      );
    }
    body.appendChild(chapterRow);
  }

  private renderEncounters(body: HTMLElement): void {
    body.appendChild(el('p', { class: 'counter', text: `${Data.encounters.length} encounters loaded` }));
    for (const def of Data.encounters) {
      body.appendChild(
        el('div', { class: 'card' }, [
          el('h4', { text: `${def.id} — ${t(def.titleKey)}` }),
          el('div', { class: 'dev-line', text: `${def.location} · ${def.chapter} · ${def.primaryMethod ?? 'no method'} · ${def.nodes.length} nodes${def.phases ? ` · ${def.phases.length} phases` : ''}` }),
          button('Trigger', () => {
            this.close();
            SceneManager.push('encounter', { encounterId: def.id, onDone: () => undefined });
          }, { class: 'small', raw: true }),
        ]),
      );
    }
  }

  private renderContent(body: HTMLElement): void {
    const missing = L.missingKeys();
    body.appendChild(
      el('div', { class: 'card' }, [
        el('h4', { text: 'Content status' }),
        el('div', { class: 'dev-line', text: `locale: ${L.current}` }),
        el('div', { class: 'dev-line', text: `methods: ${Data.methods.length} (implemented: ${Data.methods.filter((m) => m.implemented).length})` }),
        el('div', { class: 'dev-line', text: `scriptures: ${Data.scriptures.length} (draft: ${Data.scriptures.filter((s) => s.reviewStatus === 'draft').length})` }),
        el('div', { class: 'dev-line', text: `npcs: ${Data.npcs.length} · activities: ${Data.activities.length} · chapters: ${Data.chapters.length}` }),
        el('div', { class: 'dev-line', text: `missing text keys this session: ${missing.length}` }),
      ]),
    );
    if (missing.length) {
      body.appendChild(el('div', { class: 'card' }, missing.slice(0, 40).map((key) => el('div', { class: 'dev-line', text: key }))));
    }
    body.appendChild(
      el('div', { class: 'card' }, [
        el('h4', { text: 'Relationships' }),
        ...Data.npcs.map((npc) => {
          const rel = GameState.relationship(npc.id);
          return el('div', { class: 'dev-line', text: `${npc.id}: level ${rel.level} · trust ${rel.trust} · support ${Relationships.supportAvailable(npc.id)}` });
        }),
      ]),
    );
  }

  private close(): void {
    const callback = this.onDone;
    this.onDone = null;
    SceneManager.pop();
    callback?.();
  }
}
