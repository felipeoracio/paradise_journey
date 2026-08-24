# Paradise Journey

A 2D, story-driven mobile adventure. You choose a character, walk through an
ordinary life, and meet the methods used against you — deception, pressure,
discouragement, distraction, opposition — as situations rather than quiz
questions. The loop is:

```
explore → meet a method → recognize it → decide → live with the consequence
→ use a spiritual resource → grow or weaken → change a later encounter
→ break or continue a method chain → move the story on
```

This repository contains the **first playable vertical slice** (roadmap Phase 16)
built on architecture sized for the full game: 69 methods, many chapters,
hundreds of encounters, multiple playable characters.

**Available in English and Spanish**, switchable on the title screen and in
Settings at any time.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173  — open on a phone on the same network
npm run build      # production bundle in dist/ (offline-capable)
npm run preview      # serve the build
npm test             # 45 headless tests: content, systems, full playthrough
npm run build:single # one self-contained HTML file in dist/ — runs offline, no server
```

`npm run build:single` produces `dist/paradise-journey.html`: the whole game in
one file with nothing external to fetch. Open it directly from a phone or a USB
stick, or drop it on any static host. Add `--fragment` to emit body content only,
for hosts that supply their own document skeleton.

Useful URLs:

| URL | What it does |
| --- | --- |
| `/` | The game |
| `/?dev=1` | Enables the developer tools (method debugger, cheats, encounter launcher) |
| `/?test=1` | In-app systems test scene — every core system with a visible pass/fail |

Controls: on-screen ◀ ▶ to walk, a contextual action button to interact, Menu
for everything else. Arrow keys / A / D, Space and Escape work for desktop
testing.

## Android and iOS

The game is a self-contained offline web build wrapped with Capacitor:

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android && npx cap add ios
npm run android      # or: npm run ios
```

`capacitor.config.ts` is already configured to publish `dist/`.

## Layout

```
game/
  characters/   playable archetypes (data) + the player entity
  worlds/       locations, interactables (data)
  encounters/   encounter data + the engine that runs any of them
  methods/      the 69-method registry (data)
  scriptures/   the scripture library (data)
  npc/          NPCs, companions (data)
  data/         chapters, chains, activities, achievements, i18n
  systems/      GameState, conditions, effects, method engine, chains, save…
  engine/       loop, input, renderer, scene manager
  scenes/       title, character select, world, encounter, dev tools, tests
  ui/           HUD, dialogue, results, menus, styles
  art/ audio/   procedural placeholder visuals and sound
  save/         versioned save system
docs/           GDD, method matrix, content review, implementation log
tools/          encounter scaffolder, matrix generator, browser smoke tests
tests/          headless test suite
```

## Adding content without touching code

```bash
npm run new:encounter -- --id ENC_JOB_OFFER --file chapter2 \
  --location street --chapter chapter_2 --method false_promises \
  --secondary urgency,greed --npc daniel --choices yield,ask,refuse
```

That writes a complete valid encounter plus placeholder text keys in both
locales. Replace the `TODO` strings, run `npm test`, and it is in the game.

Adding a method, scripture, NPC, activity, chapter or achievement is the same
idea: add a row to the relevant JSON file and its text keys to
`game/data/i18n/en.json` and `es.json`. `npm test` fails if a link is broken or
a locale is missing a key.

## Religious content

All scripture wording, dialogue and explanations live in
`game/data/i18n/*.json` — never in source code — so they can be reviewed and
corrected without rebuilding gameplay. See **[docs/CONTENT_REVIEW.md](docs/CONTENT_REVIEW.md)**;
every verse currently ships as `reviewStatus: "draft"`.
