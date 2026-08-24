import { L } from './systems/Localization';
import { Dev } from './systems/Dev';
import { GameState } from './systems/GameState';
import { Relationships } from './systems/RelationshipSystem';
import { Save } from './save/SaveSystem';
import { Audio } from './audio/AudioSystem';
import { Input } from './engine/Input';
import { Loop } from './engine/Loop';
import { SceneManager } from './engine/SceneManager';
import { TitleScene } from './scenes/TitleScene';
import { CharacterSelectScene } from './scenes/CharacterSelectScene';
import { WorldScene } from './scenes/WorldScene';
import { EncounterScene } from './scenes/EncounterScene';
import { DevToolsScene } from './scenes/DevToolsScene';
import { SystemsTestScene } from './scenes/SystemsTestScene';
import { initToasts } from './ui/Toast';

function boot(): void {
  const canvas = document.getElementById('world-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('#world-canvas missing');

  L.init();
  document.documentElement.lang = L.current;
  GameState.data.locale = L.current;
  Relationships.initialize();
  initToasts();

  const params = new URLSearchParams(window.location.search);
  Dev.enableFromUrl(window.location.search);
  if (Dev.enabled) GameState.data.settings.devMode = true;

  SceneManager.register(new TitleScene());
  SceneManager.register(new CharacterSelectScene());
  SceneManager.register(new WorldScene(canvas));
  SceneManager.register(new EncounterScene());
  SceneManager.register(new DevToolsScene());
  SceneManager.register(new SystemsTestScene());

  Input.attach();

  const loop = new Loop((dt) => {
    SceneManager.update(dt);
    GameState.data.stats.playTimeSeconds += dt;
  });

  // App interruption (call, backgrounding): stop rendering and persist immediately.
  loop.attachVisibilityHandling(() => {
    if (GameState.data.characterId) Save.write('auto');
  });
  window.addEventListener('pagehide', () => {
    if (GameState.data.characterId) Save.write('auto');
  });

  // First gesture unlocks WebAudio on mobile.
  const unlock = () => {
    Audio.unlock();
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock);

  window.addEventListener('popstate', () => SceneManager.back());

  SceneManager.goto(params.get('test') === '1' ? 'systems_test' : 'title');
  loop.start();
}

boot();
