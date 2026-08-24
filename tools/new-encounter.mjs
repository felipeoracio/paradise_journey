#!/usr/bin/env node
/**
 * Encounter scaffolder (roadmap Step 32).
 *
 * Creates a complete, valid encounter — nodes, choices, effects, recognition
 * beat — plus every text key it needs in both locales, without touching a line
 * of gameplay code.
 *
 *   node tools/new-encounter.mjs --id ENC_JOB_OFFER \
 *        --file chapter2 --location street --chapter chapter_2 \
 *        --method false_promises --secondary urgency,greed \
 *        --npc daniel --choices yield,ask,refuse
 *
 * Then edit game/data/i18n/en.json + es.json to replace the TODO text.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = new Map();
process.argv.slice(2).forEach((arg, i, all) => {
  if (arg.startsWith('--')) args.set(arg.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1]);
});

const id = args.get('id');
if (!id) {
  console.error('Required: --id ENC_SOMETHING  (see the header of this file for a full example)');
  process.exit(1);
}

const root = process.cwd();
const file = args.get('file') ?? 'custom';
const location = args.get('location') ?? 'street';
const chapter = args.get('chapter') ?? 'chapter_1';
const method = args.get('method') ?? '';
const secondary = String(args.get('secondary') ?? '').split(',').filter(Boolean);
const npc = args.get('npc') ?? 'narrator';
const choiceIds = String(args.get('choices') ?? 'yield,resist,ask').split(',').filter(Boolean);
const slug = id.replace(/^ENC_/, '').toLowerCase();

const methods = JSON.parse(fs.readFileSync(path.join(root, 'game/methods/methods.json'), 'utf8')).methods;
const known = new Set(methods.map((m) => m.key));
for (const key of [method, ...secondary].filter(Boolean)) {
  if (!known.has(key)) {
    console.error(`Unknown method key: ${key}\nValid keys: ${[...known].join(', ')}`);
    process.exit(1);
  }
}

const wrongGuesses = methods
  .filter((m) => m.key !== method && m.implemented)
  .slice(0, 2)
  .map((m) => m.key);

const textKeys = [];
const k = (suffix) => {
  const key = `enc.${slug}.${suffix}`;
  textKeys.push(key);
  return key;
};

const encounter = {
  id,
  titleKey: k('title'),
  location,
  chapter,
  ...(method ? { primaryMethod: method } : {}),
  ...(secondary.length ? { secondaryMethods: secondary } : {}),
  trigger: 'interact',
  entry: 'start',
  nodes: [
    { id: 'start', speaker: npc, ...(npc !== 'narrator' ? { portrait: npc } : {}), text: k('start'), next: 'decide' },
    {
      id: 'decide',
      speaker: 'narrator',
      text: k('decide'),
      choices: choiceIds.map((choiceId) => ({
        id: choiceId,
        text: k(`c.${choiceId}`),
        resistance: choiceId.includes('yield') ? -1 : choiceId.includes('resist') ? 1 : 0,
        effects: {
          qualities: {},
          vulnerabilities: {},
          flags: { [`${slug}_${choiceId}`]: true },
          hidden: ['vulnerabilities'],
        },
        next: `${choiceId}_out`,
      })),
    },
    ...choiceIds.map((choiceId) => ({
      id: `${choiceId}_out`,
      speaker: 'narrator',
      text: k(`${choiceId}_out`),
      next: method ? 'recognize' : 'close',
    })),
    ...(method
      ? [{
          id: 'recognize',
          speaker: 'narrator',
          text: 'enc.recognize.prompt',
          choices: [
            { id: 'id_right', text: `method.${method}.name`, identifyMethod: method, next: 'close' },
            ...wrongGuesses.map((key, i) => ({
              id: `id_wrong_${i + 1}`,
              text: `method.${key}.name`,
              identifyMethod: key,
              next: 'close',
            })),
          ],
        }]
      : []),
    { id: 'close', speaker: 'narrator', text: k('close'), end: true },
  ],
};

const target = path.join(root, 'game/encounters', `${file}.json`);
const doc = fs.existsSync(target)
  ? JSON.parse(fs.readFileSync(target, 'utf8'))
  : { $comment: `Encounters authored with tools/new-encounter.mjs`, encounters: [] };
if (doc.encounters.some((e) => e.id === id)) {
  console.error(`${id} already exists in ${file}.json`);
  process.exit(1);
}
doc.encounters.push(encounter);
fs.writeFileSync(target, JSON.stringify(doc, null, 2) + '\n');

for (const locale of ['en', 'es']) {
  const p = path.join(root, 'game/data/i18n', `${locale}.json`);
  const dict = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const key of textKeys) {
    if (!(key in dict)) dict[key] = `TODO(${locale}): ${key}`;
  }
  const sorted = {};
  for (const key of Object.keys(dict).sort()) sorted[key] = dict[key];
  fs.writeFileSync(p, JSON.stringify(sorted, null, 2) + '\n');
}

const registered = fs.readFileSync(path.join(root, 'game/systems/DataRegistry.ts'), 'utf8').includes(`encounters/${file}.json`);

console.log(`Created ${id} in game/encounters/${file}.json`);
console.log(`Added ${textKeys.length} placeholder text keys to en.json and es.json`);
if (!registered) {
  console.log(`\nNEXT: register the new file once in game/systems/DataRegistry.ts:`);
  console.log(`  import enc${file} from '../encounters/${file}.json';   // then spread it into the encounters array`);
}
console.log(`\nThen: replace the TODO strings, and run  npm test  to validate links and locale coverage.`);
