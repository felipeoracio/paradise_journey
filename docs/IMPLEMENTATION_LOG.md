# Implementation log

Roadmap Rule 6: every implementation records what was added, which files were
created or modified, how the system works, how to test it, known limitations
and the next dependency.

---

## Milestone 1 — Playable vertical slice (this commit)

Covers roadmap build-order steps 01–24 and Phase 16, in one pass, because the
slice needs all of them to be playable at all.

### What was added

| Roadmap step | Delivered |
| --- | --- |
| 01 Project setup | TypeScript + Vite, mobile-first, Capacitor config for Android/iOS, offline build |
| 02 GameState | One store; every scene reads and writes it, nothing keeps a copy |
| 03 Data architecture | All 69 methods, scriptures, NPCs, encounters, chapters, chains, activities, achievements in JSON |
| 04 Movement | Walk left/right, idle + two-frame walk, collision with location bounds, touch buttons |
| 05 Interaction | One proximity system for NPCs, objects, doors, signs, activities, story triggers, hidden items |
| 06 Dialogue | Data-driven graph: portraits, names, pages, branching, conditional variants, triggered effects |
| 07 Choices | Choices carry conditions, effects, resistance, scripture use and method identification |
| 08 Consequences | `hidden` effects apply now and surface later; a first-scene choice changes a later encounter |
| 09 Qualities | All eight tracked; three active in the slice; they gate choices and shape text |
| 10 Spiritual strength | 0–100 meter; zero opens a crisis encounter rather than a game over |
| 11 Method engine | Encounters carry primary + secondary methods; recognition is a player action |
| 12 Vulnerabilities | Per-method exposure that raises difficulty; two players differ at the same scene |
| 13 Chains | `CHAIN_DRIFT`: bad associations → guilt → isolation, breakable three ways |
| 14 Scriptures | Library, discovery from six sources, in-encounter use with fit vs. partial fit |
| 15 Activities | Bible reading, prayer, association, ministry, family worship, helping someone |
| 16 Relationships | Level/trust/interactions per NPC; Sara and Elias can become companions |
| 17 Save | Versioned localStorage saves, autosave, manual slots, forward migration |
| 18 HUD | Strength, objective, location, walk, contextual action, menu — nothing else |
| 19 Encyclopedia | *n* / 69, undiscovered hidden as `???`, per-method stats and chain links |
| 20 Chapter manager | Prologue → Chapter 1, live objectives, automatic advance; 9 future chapters as data |
| 21 Boss framework | `BOSS_ACCUSER`, four phases of methods delivered through inner dialogue |
| 22 Mini-chapter | Twelve encounters forming one complete day |
| 23 Test and balance | 45 headless tests + two browser drivers + an in-app test scene |
| 24 Encounter editor | `npm run new:encounter` scaffolds a valid encounter and its text keys in both locales |
| Localization | English and Spanish, switchable on the title screen and mid-game |

### Files created

- **Config** — `package.json`, `tsconfig.json`, `vite.config.ts`,
  `vitest.config.ts`, `capacitor.config.ts`, `index.html`, `.gitignore`
- **Systems** — `game/systems/{types,GameState,DataRegistry,Conditions,Effects,MethodEngine,ChainSystem,ScriptureSystem,ActivitySystem,RelationshipSystem,ChapterManager,Achievements,Localization,Dev,EventBus}.ts`
- **Engine** — `game/engine/{Loop,Input,Renderer,SceneManager}.ts`, `game/characters/Player.ts`
- **Scenes** — `game/scenes/{TitleScene,CharacterSelectScene,WorldScene,EncounterScene,DevToolsScene,SystemsTestScene}.ts`, `game/encounters/EncounterEngine.ts`
- **UI** — `game/ui/{dom,Hud,DialogueView,ResultsView,MenuView,Toast}.ts`, `game/ui/styles.css`
- **Presentation** — `game/art/palettes.ts`, `game/audio/AudioSystem.ts`
- **Save** — `game/save/SaveSystem.ts`
- **Content** — `game/methods/methods.json`, `game/scriptures/scriptures.json`,
  `game/npc/npcs.json`, `game/characters/characters.json`,
  `game/worlds/world_northside.json`,
  `game/data/{activities,chains,chapters,achievements}.json`,
  `game/encounters/{prologue,chapter1,people,chain_drift,boss}.json`,
  `game/data/i18n/{en,es}.json`
- **Tools** — `tools/{new-encounter,method-matrix,smoke,flow}.mjs`
- **Tests** — `tests/{setup,content,systems,playthrough}.test.ts`
- **Docs** — `README.md`, `docs/{GDD,METHOD_MATRIX,CONTENT_REVIEW,IMPLEMENTATION_LOG}.md`

### How it works

`main.ts` boots localization, state and the scene stack. `WorldScene` handles
movement and proximity, and hands any encounter to `EncounterScene`, which runs
an `EncounterRun` over the encounter's node graph. Every consequence in the game
— from a dialogue choice, a node, an activity, an interactable, a chapter or a
chain stage — is an `Effects` object applied by `applyEffects()`, which returns
the lines the results screen shows and counts the ones it deliberately hides.
Every gate in the game is a `Condition` evaluated by `evaluate()`. See
`docs/GDD.md` §2–§5.

### How to test it

```bash
npm install
npm test                    # 45 headless tests
npm run dev                 # play it; add ?dev=1 for tools, ?test=1 for the in-app checks
npm run build && npm run preview
npm run smoke               # browser: boot, play, menus, language, save, reload, layouts
npm run flow                # browser: the whole slice, printing every results screen
```

Verified on this commit: typecheck clean, 45/45 tests, 9/9 in-app checks,
15/15 browser checks with zero console errors, 227 KB bundle (62 KB gzipped).

### Known limitations

- **Scripture wording is unreviewed.** Every verse ships `reviewStatus: "draft"`
  in public-domain translations transcribed from memory. See `docs/CONTENT_REVIEW.md`.
- 58 of the 69 methods have definitions but no encounters yet.
- Five of the eight qualities move only through side effects in this slice.
- Time advances and activities cost slots, but no chapter yet makes time scarce
  enough for "too busy" to emerge from the schedule itself.
- `ENC_SARA` and `ENC_ELIAS` are revisitable; their first, largest conversation
  is flag-gated, but small relationship gains can still be repeated.
- Placeholder procedural art and audio; no image or sound assets.
- Save slots exist in code; only autosave + one manual slot are wired to the UI.
- Capacitor platforms are configured but not added to the repo (`npx cap add …`).

### Next dependency

Balance and playtest the slice before expanding (roadmap: "if this isn't fun, do
not build the other 66 methods yet"). Then, in order:

1. Content review of every scripture and every doctrinal line.
2. Chapter 2 (Desire) using only existing systems — the honest test of whether
   the architecture holds.
3. Methods by category, deception first, using `npm run new:encounter` and
   keeping `docs/METHOD_MATRIX.md` regenerated.
4. Unlock the remaining archetypes once a chapter exists that varies by exposure.
