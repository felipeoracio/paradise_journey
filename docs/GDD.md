# Paradise Journey — Technical Game Design Document

Version 0.1 · Vertical slice implemented · Target: Android + iOS (2D, portrait,
offline, English + Spanish)

This document describes what the code in this repository actually does. Where a
section says *planned*, the architecture supports it but no content ships yet.

---

## 1. Design pillars

1. **Recognition over quizzing.** The player meets a situation, not a question.
   Naming the method is a deliberate action with a reward, and guessing wrong
   costs nothing but the bonus.
2. **Consequences outlive the scene.** Effects can be hidden from the results
   screen and surface an hour later as a harder encounter.
3. **Qualities are not power scores.** Faith, wisdom and courage change *which
   options exist* and *how a scene reads*, not damage numbers.
4. **Nobody is a monster.** Bosses are combinations of methods delivered through
   the player's own inner voice. People outside the player's faith are people.
5. **Content is data.** Adding a method, encounter, chapter or language never
   requires touching gameplay code.

---

## 2. Runtime architecture

```
main.ts
 ├── Localization ──── game/data/i18n/{en,es}.json      (all player-facing text)
 ├── GameState ─────── the single source of truth for the journey
 ├── DataRegistry ──── loads and indexes every JSON content file
 ├── Loop ──────────── rAF loop, pauses when backgrounded
 ├── Input ─────────── touch buttons + keyboard, disabled during dialogue
 └── SceneManager ──── stack of scenes
      ├── TitleScene            language, continue, new journey
      ├── CharacterSelectScene  archetype + name
      ├── WorldScene            movement, proximity interaction, HUD, triggers
      │    ├── Renderer         canvas: sky, parallax, props, actors, filters
      │    ├── Hud              strength, objective, walk, interact, menu
      │    └── MenuView         8 tabs (see §7)
      ├── EncounterScene        runs one EncounterRun, then the results screen
      ├── DevToolsScene         method debugger, cheats, encounter launcher
      └── SystemsTestScene      in-app pass/fail for every core system
```

Systems never import scenes. Scenes and UI never write player data directly —
they go through `GameState` or `applyEffects`. Cross-system notifications use
the `bus` (`game/systems/EventBus.ts`).

### 2.1 Folder map

| Folder | Contents |
| --- | --- |
| `game/systems` | GameState, DataRegistry, Conditions, Effects, MethodEngine, ChainSystem, ScriptureSystem, ActivitySystem, RelationshipSystem, ChapterManager, Achievements, Localization, Dev, EventBus, types |
| `game/encounters` | Encounter data (`*.json`) + `EncounterEngine.ts` |
| `game/methods` | `methods.json` — all 69 |
| `game/scriptures` | `scriptures.json` |
| `game/npc`, `game/characters`, `game/worlds` | NPC, archetype and location data |
| `game/data` | chapters, chains, activities, achievements, `i18n/` |
| `game/engine` | Loop, Input, Renderer, SceneManager |
| `game/scenes`, `game/ui`, `game/art`, `game/audio` | presentation |
| `game/save` | versioned save/load |

---

## 3. Player state

`GameState` (`game/systems/GameState.ts`) is the only place player data lives.
Scenes read and mutate it; nothing keeps a private copy.

```ts
GameStateData {
  saveVersion, playerName, characterId, locale
  qualities: { faith, wisdom, courage, self_control, love, humility, endurance, loyalty }  // 0–100
  spiritualStrength: 0–100
  currentChapter, currentWorld, currentLocation, currentEncounter, playerX
  timeSlot: 0|1|2 (morning/afternoon/evening), day
  methods:   { [key]: { discovered, encounters, resisted, yielded, identified } }
  scripturesUnlocked: string[]
  relationships: { [npcId]: { level, trust, interactions } }
  companions: string[]
  vulnerabilities: { [methodKey]: 0–100 }
  flags, choicesMade, completedActivities, completedEncounters, unlockedEncounters
  objectivesCompleted, chaptersCompleted, achievements
  chains: { [chainId]: { stage, active, broken, escalation } }
  brokenChains, settings, stats
}
```

### 3.1 Spiritual qualities

| Quality | Protects against |
| --- | --- |
| Faith | Doubt, discouragement |
| Wisdom | Deception, misinformation |
| Courage | Fear, intimidation |
| Self-control | Temptation, excess |
| Love | Division, jealousy |
| Humility | Pride, superiority |
| Endurance | Hardship, persecution |
| Loyalty | False worship, compromise |

All eight exist and are saved. The slice actively moves **faith, wisdom,
courage** (plus a few others through side effects); the rest are dormant until
later chapters add content for them.

Qualities influence: which dialogue choices appear (`requires` /
`requiresVisible`), which variant of a scene's text is shown, and encounter
difficulty (§5).

### 3.2 Spiritual strength

A 0–100 condition meter, shown in the HUD. High = clarity and faster recovery.
Low = the scene visually mutes, the HUD meter turns warm, and difficulty rises.

**Zero is not death.** It sets the `in_crisis` flag and fires `ENC_CRISIS`, a
repeatable encounter offering prayer, a friend, or genuine rest, each of which
restores a meaningful amount.

---

## 4. Content schemas

Full TypeScript definitions live in `game/systems/types.ts`. Summary:

### 4.1 Method (`game/methods/methods.json`)

```jsonc
{
  "id": "METHOD_014", "num": 14, "key": "discouragement",
  "category": "emotional",              // 8 categories, see §6
  "attackType": "internal",             // external | internal | social | environmental
  "primaryCounter": "faith", "secondaryCounter": "endurance",
  "difficulty": 50,                     // base, before player state
  "visualTheme": "muted", "audioTheme": "low_drone",
  "effects": [ { "quality": "faith", "delta": -5 },
               { "vulnerability": "isolation", "delta": 10 } ],
  "chainNext": ["isolation", "doubt", "spiritual_apathy"],
  "encounterTags": ["failure", "rejection", "loss"],
  "relatedScriptures": ["SCR_003", "SCR_004", "SCR_008"],
  "implemented": true                   // true iff a shipped encounter uses it
}
```

Names and descriptions are `method.<key>.name` / `.desc` in the locale files.

### 4.2 Condition — the universal gate

Used by choices, encounters, objectives, chapter completion, achievements,
activities, interactables and chain-break rules.

```jsonc
{
  "flags":            { "helped_friend": true },
  "flagRanges":       { "resist_score": { "min": 3 } },
  "qualities":        { "wisdom": { "min": 40 } },
  "spiritualStrength":{ "max": 30 },
  "vulnerabilities":  { "isolation": { "min": 40 } },
  "relationships":    { "sara": { "min": 20 } },
  "methodsDiscovered": ["isolation"],
  "scripturesUnlocked": ["SCR_003"],
  "encountersCompleted": ["ENC_RESULT"],
  "chain":  { "id": "CHAIN_DRIFT", "active": true, "stage": { "min": 1 } },
  "companion": "sara", "chapter": "chapter_1", "timeOfDay": ["2"],
  "not": { … }, "any": [ { … }, { … } ]
}
```

Everything listed must pass (AND); `any` is OR; `not` inverts. Omitted = passes.

### 4.3 Effects — the universal consequence

```jsonc
{
  "qualities": { "courage": 3, "loyalty": 2 },
  "spiritualStrength": -8,
  "vulnerabilities": { "bad_associations": 12 },
  "relationships": { "daniel": 8 },
  "flags": { "went_with_group": true },
  "discoverMethods": ["bad_associations"],
  "unlockScriptures": ["SCR_001"],
  "discoverScriptureFrom": { "topics": ["comfort"], "count": 1 },
  "startChain": "CHAIN_DRIFT", "advanceChain": "…", "breakChain": "…",
  "unlockEncounters": ["ENC_GATHERING"],
  "completeActivity": "prayer", "advanceTime": 1,
  "addCompanion": "sara", "removeCompanion": "…",
  "achievements": ["ach_not_alone"], "gotoChapter": "chapter_2",
  "hidden": ["vulnerabilities"],        // applied, but not shown on the results screen
  "noteKey": "ui.identify_correct"
}
```

`applyEffects()` is the only writer of these changes and returns an
`EffectReport` — the visible lines plus a count of hidden ones, which is what
produces "Not everything from this shows up today."

### 4.4 Encounter (`game/encounters/*.json`)

```jsonc
{
  "id": "ENC_INVITATION", "titleKey": "enc.invitation.title",
  "location": "street", "chapter": "chapter_1",
  "primaryMethod": "bad_associations",
  "secondaryMethods": ["peer_pressure", "entertainment_excess"],
  "trigger": "interact",         // interact | enter | story (opened by a chain)
  "requires": { … }, "priority": 10, "repeatable": false,
  "entry": "greet",
  "phases": [ { "id": "p1", "method": "deception", "entry": "p1_open", "titleKey": "…" } ],
  "nodes": [
    { "id": "greet", "speaker": "daniel", "portrait": "daniel",
      "text": "enc.invitation.greet", "next": "offer" },
    { "id": "offer", "speaker": "daniel", "text": "enc.invitation.offer",
      "variants": [ { "when": { … }, "text": "…" } ],
      "choices": [
        { "id": "go", "text": "enc.invitation.c.go",
          "requires": { … },            // hidden entirely unless it passes
          "requiresVisible": { … },     // shown greyed, with lockedHint
          "lockedHint": "enc.invitation.locked.suggest",
          "resistance": -1,             // accumulates into the resist_score flag
          "useScripture": { "methods": ["discouragement"] },  // opens the picker
          "identifyMethod": "bad_associations",
          "effects": { … }, "next": "go_out" }
      ] },
    { "id": "close", "text": "enc.invitation.close", "end": true }
  ],
  "followUp": "ENC_X", "onComplete": { … }
}
```

`EncounterRun` walks this graph. It knows nothing about any specific encounter;
`npm test` verifies every `next`/`entry` target exists and every encounter can
reach an `end` node.

### 4.5 Others

- **Scripture** — `id`, `book`, `chapter`, `verse`, `topics[]`, `methods[]`,
  `qualities[]`, `source`, `reviewStatus`. Wording lives in the locale files.
- **NPC** — type, location, x, starting relationship/trust, optional
  `companion { specialty, reduces{}, qualityBonus{} }`, idle line.
- **Character** — starting qualities and an `exposure` multiplier per method.
- **Location** — width, palette, spawn, `interactables[]`
  (`npc|object|door|sign|activity|story|hidden|scripture`, each with a verb,
  optional `requires`, `effects`, `encounter`, `activity`, `target`, `once`).
- **Activity** — time cost, cooldown, `requires`, `effects`, reflection line.
- **Chain** — ordered `stages[] { method, encounter, vulnerabilities, spiritualStrength }`,
  `breakConditions: Condition[]`, `escalation`.
- **Chapter** — world, start location, `objectives[] { completedWhen }`,
  `completeWhen`, `onStart`/`onComplete`, `next`, `available`.
- **Achievement** — `Condition` or `{ stat, min }`.

---

## 5. Encounter difficulty

Contextual, never "more enemy HP" (roadmap Step 36):

```
final = base difficulty
      + vulnerability to this method
      + archetype exposure
      + active chain escalation
      − primary counter quality  × 0.60
      − secondary counter quality × 0.25
      − (spiritual strength − 50) × 0.20
      − companion relief
    → clamped 0–100 → easy (<25) | medium (<50) | hard (<75) | severe
```

Difficulty is expressed in *what the scene offers*, not in numbers on screen:

- Choices gate on qualities, relationships, discovered methods and companions.
- Node `variants` swap the text. `ENC_CLAIM` is the reference case: below 40
  wisdom the deception is an obvious non-sequitur; 40–54 it is mostly true with
  one buried assumption; 55+ every fact is accurate and only the *arrangement*
  misleads — and only there does "check the source" unlock.

`MethodEngine.difficulty()` returns the full breakdown, which the in-game
method debugger prints line by line.

---

## 6. The 69 methods

Numbered 1–69 and grouped by category, expandable one JSON row at a time.

| # | Category | Count | Examples |
| --- | --- | --- | --- |
| 1–10 | Deception | 10 | deception, half-truths, counterfeit light, rationalization |
| 11–20 | Emotional attack | 10 | fear, guilt, **discouragement (14)**, shame, hopelessness |
| 21–30 | Pressure | 10 | peer pressure, **bad associations (22)**, ridicule, compromise |
| 31–40 | Desire | 10 | temptation, materialism, greed, seductive imagery, envy |
| 41–48 | Distraction | 8 | excessive entertainment, too busy, digital overload, escapism |
| 49–56 | False worship | 8 | idolatry, spiritism, divination, empty ritual, self-worship |
| 57–63 | Opposition | 7 | persecution, slander, betrayal, apostate influence, division |
| 64–69 | Inner weakness | 6 | pride, unforgiveness, spiritual apathy, isolation, doubt |

The full generated matrix — counters, chains, scriptures, encounters, and what
is still to author — is in **[METHOD_MATRIX.md](METHOD_MATRIX.md)**
(`npm run matrix`). 11 methods are used by shipped encounters; the other 58 are
defined, visible as `???` in the encyclopedia, and ready for content.

### 6.1 Method chains

```
CHAIN_DRIFT — "The slow drift"
  stage 0  bad associations   → ENC_GATHERING       (+peer pressure, +entertainment, −5 strength)
  stage 1  guilt              → ENC_MORNING_AFTER   (+isolation, +discouragement, −8 strength)
  stage 2  isolation          → ENC_ALONE           (+spiritual apathy, +doubt, −10 strength)
                              ↳ would continue into spiritual apathy
break when: prayer · a friend · Christian association while accompanied
```

`ChainSystem` starts, advances and breaks chains, applies each stage's pressure,
unlocks that stage's encounter, contributes escalation to difficulty, and
re-checks break conditions after every encounter. A broken chain cannot restart.

---

## 7. Screens and menus

| Screen | Contents |
| --- | --- |
| **Title** | Language (English / Español), Continue journey, New journey, content note |
| **Character select** | Name field, four archetypes (one playable), what each is more exposed to |
| **World / HUD** | Spiritual strength meter, current objective, location name, ◀ ▶, contextual action button, Menu |
| **Dialogue** | Speaker + portrait initial, typed text, choices (locked ones greyed with a reason), phase banner and dots during a boss |
| **Scripture picker** | Unlocked scriptures, fitting ones first, reference + text |
| **Results** | Outcome sentence, effect lines with signed deltas, "not everything shows up today" note |
| **Menu → Journey** | Player, chapter, day/time, strength, active chains and what they could lead to, all chapters |
| **Menu → Qualities** | All eight with meters and what each protects against; top vulnerabilities |
| **Menu → Scriptures** | Found / total, reference + text, which methods each helps against |
| **Menu → Methods** | *n* / 69, undiscovered shown as `???`, entries show category, description, counters, times met, scriptures found, what it leads to |
| **Menu → People** | Relationship + trust per NPC, companion specialty |
| **Menu → Objectives** | Chapter objectives with completion |
| **Menu → Achievements** | Earned / total, hidden ones stay hidden |
| **Menu → Settings** | Language, music, sound, reduce motion, text speed, manual save/load, dev tools |
| **Dev tools** (`?dev=1`) | Method debugger (full difficulty breakdown, chain controls), cheats, encounter launcher, content status |
| **Systems test** (`?test=1`) | Nine core-system checks with visible pass/fail |

---

## 8. Save format

`localStorage`, slots `auto` / `slot1` / `slot2` / `slot3`, key
`paradise_journey.save.<slot>`. The stored object is `GameStateData` verbatim
plus `saveVersion` (currently **1**).

Autosave fires after every encounter, activity, door and on backgrounding /
`pagehide`. `SaveSystem.migrate()` runs registered migrations oldest → newest,
then backfills any field a newer build expects, so an old save never breaks.
A test loads a hand-written version-0 save and asserts nothing is lost.

---

## 9. Presentation

**Placeholder art is procedural** (roadmap Rule 2): gradient sky, parallax
bands, flat props and two-frame walk cycles drawn from per-location palettes.
No binary assets, so nothing blocks on artwork.

**Spiritual condition drives the scene** subtly — saturation, brightness,
vignette, drift and emptiness are blended from the strength meter and the
current method's `visualTheme`:

| Theme | Used by | Look |
| --- | --- | --- |
| `distorted` | deception | drift and contradiction |
| `muted` | discouragement, guilt | desaturated, heavier vignette |
| `empty` | isolation | fewer elements, more space |
| `bright` | materialism, temptation | oversaturated and attractive |
| `tense` | fear, ridicule | tight vignette |
| `busy` | distraction, bad associations | movement and clutter |

**Audio is procedural WebAudio** — a small chord bed per `audioTheme` and short
UI blips, unlocked on first touch per mobile autoplay rules. Both are toggleable,
and `reduce motion` stops animation for accessibility.

---

## 10. The vertical slice

One character (young person), one world (Northside: home, street, school, park,
hall), three primary methods, twelve encounters, four NPCs, ten scriptures, six
activities, one three-stage chain, one four-phase boss, one prologue and one
chapter.

```
Prologue: ENC_MORNING — read / pray / rush out  (sets the first vulnerabilities)
   ↓
ENC_INVITATION — Bad associations. Go · ask what's planned · decline · suggest something else
   ↓ (going starts CHAIN_DRIFT)                     (asking first improves the later choices)
ENC_CLAIM — Deception, in three subtleties depending on wisdom
   ↓
ENC_RESULT — Discouragement. The earlier evening changes the scene's text and its weight
   ↓         Give up · ignore · remember a scripture · pray · find Sara (needs the relationship)
Chain, if it was started: ENC_GATHERING → ENC_MORNING_AFTER → ENC_ALONE
   ↓         each stage breakable by prayer, a friend, or the congregation
Side content: ENC_SARA (companion) · ENC_ELIAS (discernment) · ENC_REYES (helping)
              ENC_RIDICULE · ENC_DANIEL_LATER (only if you offered him an alternative)
   ↓
BOSS_ACCUSER — four phases: a reasonable lie → the verdict → alone is safer →
               let it slide. Resolution text depends on how much was resisted.
   ↓
Chapter 1 complete.
```

Two players finishing the same chapter arrive in measurably different condition;
`tests/playthrough.test.ts` asserts exactly that.

---

## 11. Testing

```bash
npm test          # 45 tests
npm run validate  # content + localization integrity only
npm run smoke     # real browser: boot → play → menus → save → reload   (needs npm run preview)
npm run flow      # real browser: drives the whole slice, prints every result screen
```

- **content.test.ts** — 69 unique methods; every method/scripture/chain/encounter
  cross-reference resolves; every dialogue link points at a real node; every
  encounter can end; world doors and activities exist; the `implemented` flag
  matches actual usage; both locales define the same keys with the same
  placeholders and no empty strings.
- **systems.test.ts** — state clamping, conditions, effects (including hidden
  ones), difficulty maths, chains, activities, achievements, save round-trip and
  version-0 migration.
- **playthrough.test.ts** — the full loop: an early choice changing a later
  encounter, wisdom changing a deception, a chain starting and being broken two
  different ways, scripture fit, gated choices, the four-phase boss both
  resisted and yielded, and chapter completion.

---

## 12. What is not built yet

Everything below is supported by the architecture and needs content, not code:

- Chapters 2–8, the final chapter, and Paradise (rows exist, `available: false`).
- The other three archetypes (data exists, `available: false`).
- 58 of the 69 methods (defined, no encounters yet).
- Time-of-day as a *scarce* resource — the clock advances and activities cost
  slots, but no chapter forces a trade-off yet.
- Real art and audio assets; multiple save profiles in the UI; a visual
  drag-and-drop encounter editor (the CLI scaffolder covers the same need).
