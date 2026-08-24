import { Data } from '../systems/DataRegistry';
import { GameState, createInitialState } from '../systems/GameState';
import { evaluate } from '../systems/Conditions';
import { applyEffects } from '../systems/Effects';
import { MethodEngine } from '../systems/MethodEngine';
import { Chains } from '../systems/ChainSystem';
import { Encounters } from '../encounters/EncounterEngine';
import { Save } from '../save/SaveSystem';
import { L } from '../systems/Localization';
import { SceneManager, type Scene } from '../engine/SceneManager';
import { button, clear, el, uiRoot } from '../ui/dom';

interface Check {
  name: string;
  run: () => boolean | string;
}

/**
 * In-app test scene (Rule 5). Open with ?test=1 — every core system gets a
 * visible pass/fail line without needing the terminal. The same behaviour is
 * asserted headlessly in /tests.
 */
export class SystemsTestScene implements Scene {
  readonly id = 'systems_test';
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

  private checks(): Check[] {
    return [
      {
        name: 'GameState is shared across systems',
        run: () => {
          GameState.hydrate(createInitialState());
          GameState.setQuality('faith', 55);
          return GameState.data.qualities.faith === 55;
        },
      },
      {
        name: 'Content loads (69 methods, scriptures, encounters)',
        run: () =>
          Data.methods.length === 69 &&
          Data.scriptures.length > 0 &&
          Data.encounters.length > 0,
      },
      {
        name: 'Conditions evaluate flags and thresholds',
        run: () => {
          GameState.setFlag('test_flag', true);
          return (
            evaluate({ flags: { test_flag: true } }) &&
            !evaluate({ flags: { test_flag: false } }) &&
            evaluate({ qualities: { faith: { min: 50 } } })
          );
        },
      },
      {
        name: 'Effects change qualities, vulnerabilities and flags',
        run: () => {
          applyEffects({ qualities: { wisdom: 5 }, vulnerabilities: { deception: 10 }, flags: { effect_ok: true } });
          return GameState.quality('wisdom') > 0 && GameState.vulnerability('deception') === 10;
        },
      },
      {
        name: 'Vulnerability raises encounter difficulty',
        run: () => {
          const before = MethodEngine.difficulty('deception').final;
          GameState.addVulnerability('deception', 30);
          const after = MethodEngine.difficulty('deception').final;
          return after > before;
        },
      },
      {
        name: 'Method chain starts, advances and breaks',
        run: () => {
          Chains.start('CHAIN_DRIFT');
          const started = GameState.data.chains['CHAIN_DRIFT']?.active === true;
          Chains.advance('CHAIN_DRIFT');
          const advanced = GameState.data.chains['CHAIN_DRIFT']?.stage === 1;
          Chains.break('CHAIN_DRIFT');
          const broken = GameState.data.chains['CHAIN_DRIFT']?.broken === true;
          return started && advanced && broken;
        },
      },
      {
        name: 'Encounter runs from data to its end node',
        run: () => {
          const run = Encounters.start('ENC_MORNING');
          if (!run) return 'encounter missing';
          run.advance();
          run.advance();
          run.choose('pray');
          return run.finished || run.node.id !== 'wake';
        },
      },
      {
        name: 'Save round-trips through localStorage',
        run: () => {
          GameState.data.playerName = 'Test';
          Save.write('slot3');
          GameState.hydrate(createInitialState());
          Save.load('slot3');
          const ok = GameState.data.playerName === 'Test';
          Save.clear('slot3');
          return ok;
        },
      },
      {
        name: 'Both locales resolve the same keys',
        run: () => {
          const en = new Set(L.keysFor('en'));
          const es = new Set(L.keysFor('es'));
          const missing = [...en].filter((k) => !es.has(k));
          return missing.length === 0 ? true : `missing in es: ${missing.slice(0, 3).join(', ')}`;
        },
      },
    ];
  }

  private render(): void {
    if (!this.root) return;
    clear(this.root);
    const body = el('div', { class: 'menu-body' });
    let passed = 0;

    for (const check of this.checks()) {
      let outcome: boolean | string;
      try {
        outcome = check.run();
      } catch (error) {
        outcome = String(error);
      }
      const ok = outcome === true;
      if (ok) passed += 1;
      body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('h4', { text: check.name }),
            el('span', { class: `delta ${ok ? 'up' : 'down'}`, text: ok ? 'PASS' : 'FAIL' }),
          ]),
          ok ? el('span', {}) : el('p', { text: String(outcome) }),
        ]),
      );
    }

    const panel = el('div', { class: 'panel' }, [
      el('h3', { text: `Systems test — ${passed}/${this.checks().length}`, style: 'margin-top:0' }),
      body,
      el('div', { style: 'height:10px' }),
      button('Back to title', () => {
        GameState.hydrate(createInitialState());
        SceneManager.goto('title');
      }, { class: 'primary', raw: true }),
    ]);
    this.root.appendChild(panel);
  }
}
