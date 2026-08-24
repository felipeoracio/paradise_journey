import { Data } from '../systems/DataRegistry';
import { GameState } from '../systems/GameState';
import { Dev } from '../systems/Dev';
import { evaluate } from '../systems/Conditions';
import { applyEffects } from '../systems/Effects';
import { Encounters } from '../encounters/EncounterEngine';
import { Activities } from '../systems/ActivitySystem';
import { Relationships } from '../systems/RelationshipSystem';
import { Chapters } from '../systems/ChapterManager';
import { Save } from '../save/SaveSystem';
import { Audio } from '../audio/AudioSystem';
import { t } from '../systems/Localization';
import { Input } from '../engine/Input';
import { Renderer, type Actor } from '../engine/Renderer';
import { SceneManager, type Scene } from '../engine/SceneManager';
import { Player } from '../characters/Player';
import { Hud } from '../ui/Hud';
import { MenuView } from '../ui/MenuView';
import { buildResultsView } from '../ui/ResultsView';
import { showToast } from '../ui/Toast';
import { uiRoot } from '../ui/dom';
import type { InteractableDef, LocationDef, VisualTheme } from '../systems/types';

const INTERACT_RANGE = 70;

interface Target {
  kind: 'interactable' | 'npc';
  id: string;
  labelKey: string;
  verb: string;
  x: number;
  interactable?: InteractableDef;
}

/** Exploration scene: movement, proximity interaction, HUD, scene triggers. */
export class WorldScene implements Scene {
  readonly id = 'world';
  private renderer: Renderer;
  private player = new Player(120);
  private hud: Hud | null = null;
  private menu: MenuView | null = null;
  private location!: LocationDef;
  private target: Target | null = null;
  private busy = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    window.addEventListener('resize', () => this.renderer.resize());
  }

  enter(): void {
    const chapter = Chapters.current();
    const locationId = GameState.data.currentLocation || chapter?.startLocation || 'home';
    this.setLocation(locationId, GameState.data.playerX || undefined);

    this.hud = new Hud(
      () => this.interact(),
      () => this.openMenu(),
    );
    uiRoot().appendChild(this.hud.root);
    this.hud.setLocation(this.location.nameKey);
    Input.setEnabled(true);
    this.checkStoryEncounter();
  }

  exit(): void {
    this.hud?.destroy();
    this.hud = null;
    this.menu?.destroy();
    this.menu = null;
  }

  update(dt: number): void {
    const input = Input.read();
    if (!this.busy) {
      this.player.update(dt, input, this.location);
      GameState.data.playerX = this.player.x;
      this.updateTarget();
      if (input.interactPressed) this.interact();
      if (input.pausePressed) this.openMenu();
    }
    Input.endFrame();

    this.renderer.draw(
      this.location,
      this.actors(),
      this.player.x,
      GameState.data.spiritualStrength,
      this.locationTheme(),
      dt,
      GameState.data.settings.reduceMotion,
    );
  }

  onBack(): boolean {
    if (this.menu) {
      this.closeMenu();
      return true;
    }
    this.openMenu();
    return true;
  }

  /* --------------------------- world state --------------------------- */

  private setLocation(id: string, x?: number): void {
    const location = Data.location(id);
    if (!location) throw new Error(`Unknown location: ${id}`);
    this.location = location;
    GameState.data.currentLocation = id;
    this.player.x = x ?? location.spawnX;
    GameState.data.playerX = this.player.x;
    this.hud?.setLocation(location.nameKey);
    Audio.setTheme(GameState.data.spiritualStrength < 35 ? 'low_drone' : 'neutral');
  }

  private actors(): Actor[] {
    const npcs = Data.npcsAt(this.location.id).map<Actor>((npc) => ({
      id: npc.id,
      x: npc.x,
      facing: -1,
      moving: false,
      kind: 'npc',
      labelKey: npc.nameKey,
      portrait: npc.portrait,
    }));
    return [
      ...npcs,
      {
        id: 'player',
        x: this.player.x,
        facing: this.player.facing,
        moving: this.player.moving,
        kind: 'player',
      },
    ];
  }

  private locationTheme(): VisualTheme {
    const active = Data.methods.find(
      (m) => GameState.vulnerability(m.key) >= 40 && m.implemented,
    );
    if (active) return active.visualTheme;
    return this.location.ambientTheme ?? 'neutral';
  }

  /* --------------------------- interaction --------------------------- */

  private candidates(): Target[] {
    const list: Target[] = [];
    for (const item of this.location.interactables) {
      if (item.requires && !evaluate(item.requires)) continue;
      if (item.once && GameState.data.flags[`used_${item.id}`]) continue;
      if (item.encounter) {
        const def = Data.encounter(item.encounter);
        if (!def || !Encounters.isAvailable(def)) continue;
      }
      list.push({
        kind: 'interactable',
        id: item.id,
        labelKey: item.labelKey,
        verb: item.verb,
        x: item.x,
        interactable: item,
      });
    }
    for (const npc of Data.npcsAt(this.location.id)) {
      list.push({ kind: 'npc', id: npc.id, labelKey: npc.nameKey, verb: 'verb.talk', x: npc.x });
    }
    return list;
  }

  private updateTarget(): void {
    let nearest: Target | null = null;
    let bestDistance = INTERACT_RANGE;
    for (const candidate of this.candidates()) {
      const distance = Math.abs(candidate.x - this.player.x);
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = candidate;
      }
    }
    this.target = nearest;
    this.hud?.setPrompt(nearest ? nearest.verb : null, nearest?.labelKey);
  }

  private interact(): void {
    if (this.busy || !this.target) return;
    const target = this.target;
    Audio.sfx('select');

    if (target.kind === 'npc') {
      Relationships.noteInteraction(target.id);
      const candidateIds = Data.encountersAt(this.location.id)
        .filter((e) => e.nodes.some((n) => n.speaker === target.id) || e.id.includes(target.id.toUpperCase()))
        .map((e) => e.id);
      const best = Encounters.bestFor(candidateIds);
      if (best) {
        this.startEncounter(best.id);
      } else {
        const npc = Data.npc(target.id);
        showToast(npc?.idleText ?? 'ui.nothing_now');
      }
      return;
    }

    const item = target.interactable!;
    if (item.once) GameState.setFlag(`used_${item.id}`, true);

    if (item.type === 'door' && item.target) {
      this.setLocation(item.target);
      Save.write('auto');
      this.checkStoryEncounter();
      return;
    }

    if (item.encounter) {
      this.startEncounter(item.encounter);
      return;
    }

    if (item.activity) {
      this.runActivity(item.activity);
      return;
    }

    if (item.effects || item.text) {
      const report = applyEffects(item.effects, `interactable:${item.id}`);
      this.showSimpleResult(item.text ?? item.labelKey, report.lines);
    }
  }

  private runActivity(activityId: string): void {
    const availability = Activities.available(activityId);
    if (!availability.ok) {
      showToast(availability.reason ?? 'ui.nothing_now');
      return;
    }
    const def = Data.activity(activityId);
    const report = Activities.perform(activityId);
    if (!report || !def) return;
    Audio.sfx('reward');
    this.showSimpleResult(def.reflectionKey, report.lines);
    Chapters.refresh();
    Save.write('auto');
  }

  private startEncounter(encounterId: string): void {
    this.busy = true;
    Input.setEnabled(false);
    SceneManager.push('encounter', { encounterId, onDone: () => this.onEncounterDone() });
  }

  private onEncounterDone(): void {
    this.busy = false;
    Input.setEnabled(true);
    this.hud?.refresh();
    this.checkStoryEncounter();
  }

  /** Fires chain/story encounters that are waiting at this location. */
  private checkStoryEncounter(): void {
    if (GameState.data.spiritualStrength <= 0) {
      const crisis = Data.encounter('ENC_CRISIS');
      if (crisis) {
        this.startEncounter('ENC_CRISIS');
        return;
      }
    }
    const pending = Encounters.pendingAt(this.location.id);
    if (pending) this.startEncounter(pending.id);
  }

  /* ------------------------------ menus ------------------------------ */

  private openMenu(): void {
    if (this.menu) return;
    this.busy = true;
    Input.setEnabled(false);
    this.menu = new MenuView(
      () => this.closeMenu(),
      Dev.enabled || GameState.data.settings.devMode ? () => this.openDevTools() : undefined,
    );
    uiRoot().appendChild(this.menu.root);
  }

  private closeMenu(): void {
    this.menu?.destroy();
    this.menu = null;
    this.busy = false;
    Input.setEnabled(true);
  }

  private openDevTools(): void {
    this.closeMenu();
    this.busy = true;
    Input.setEnabled(false);
    SceneManager.push('devtools', {
      onDone: () => {
        this.busy = false;
        Input.setEnabled(true);
        this.setLocation(GameState.data.currentLocation);
        this.hud?.refresh();
      },
    });
  }

  private showSimpleResult(titleKey: string, lines: ReturnType<typeof applyEffects>['lines']): void {
    this.busy = true;
    Input.setEnabled(false);
    const view = buildResultsView(
      {
        encounterId: 'activity',
        titleKey,
        lines,
        hiddenCount: 0,
        resistScore: 0,
        outcome: 'mixed',
        methodsIdentified: [],
        chainBroken: [],
        crisis: false,
      },
      () => {
        view.remove();
        this.busy = false;
        Input.setEnabled(true);
        this.hud?.refresh();
        this.checkStoryEncounter();
      },
    );
    // Activities/objects use the neutral heading rather than an encounter outcome.
    const sub = view.querySelector('.result-sub');
    if (sub) sub.textContent = t('ui.result.reflection');
    uiRoot().appendChild(view);
  }
}
