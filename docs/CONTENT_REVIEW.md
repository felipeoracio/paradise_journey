# Content review guide

The engine and the religious content are deliberately separated (roadmap
Phase 23). A reviewer never needs to read or edit TypeScript.

## Where the content lives

| What | File | Notes |
| --- | --- | --- |
| Every player-facing string, in English | `game/data/i18n/en.json` | 616 keys |
| Every player-facing string, in Spanish | `game/data/i18n/es.json` | same 616 keys |
| Scripture records (book, chapter, verse, topics, review status) | `game/scriptures/scriptures.json` | wording itself is in the locale files |
| Method definitions (category, counters, chains) | `game/methods/methods.json` | names/descriptions in the locale files |
| Encounter structure (who says what, in what order) | `game/encounters/*.json` | text referenced by key only |

A key such as `scripture.SCR_001.text` appears in both locale files. Change the
value, save, reload — nothing needs to be rebuilt in development, and only
`npm run build` is needed for a release.

## Verse wording — read this first

Every scripture currently carries `"reviewStatus": "draft"` and **must be
reviewed before release.**

The drafts use public-domain translations so the project carries no licensing
risk out of the box:

- English: World English Bible (public domain)
- Spanish: Reina-Valera 1909, lightly modernized (public domain)

They were transcribed from memory during development and have **not** been
checked against a printed text. Before release, someone must:

1. Compare every verse against an authoritative copy of the chosen translation.
2. Confirm the translation the project intends to ship, and its licence.
3. Change `reviewStatus` to `"reviewed"` in `game/scriptures/scriptures.json`.

`npm test` checks that the field is present and valid; it cannot check wording.

## Reviewing the doctrinal framing

Beyond the verses, these are the places where interpretation is expressed:

- `method.<key>.desc` — what each of the 69 methods is said to do.
- `enc.*` — dialogue, inner voices, and the outcome of each decision.
- `activity.*.reflection` — what reading, prayer, association and ministry do.
- `chain.drift.*` — how one decision is said to lead to the next.
- `achievement.*` — what the game rewards.

Two deliberate design rules, worth preserving in review:

- **Nobody outside the player's faith is written as an enemy.** Daniel is a
  friend under influence and can be helped; Mrs. Reyes is simply a neighbor.
- **Ordinary life is not punished.** Work, rest and recreation carry no penalty
  by themselves. Only accumulated priorities move vulnerabilities.

## Translation

Both locale files must define exactly the same keys, with the same `{placeholders}`.
`npm test` enforces both. To add a language:

1. Copy `en.json` to `game/data/i18n/<code>.json` and translate the values.
2. Add the locale to `LOCALES` and `DICTS` in `game/systems/Localization.ts`.
3. Add the code to the parity test in `tests/content.test.ts`.
