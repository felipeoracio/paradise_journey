import { describe, expect, it } from 'vitest';
import en from '../game/data/i18n/en.json';
import es from '../game/data/i18n/es.json';
import { Data } from '../game/systems/DataRegistry';

const dicts: Record<string, Record<string, string>> = {
  en: en as Record<string, string>,
  es: es as Record<string, string>,
};

/** Every text key any content file references must exist in every locale. */
function collectKeys(): string[] {
  const keys = new Set<string>();
  const add = (k?: string) => {
    if (k) keys.add(k);
  };

  for (const m of Data.methods) {
    add(`method.${m.key}.name`);
    add(`method.${m.key}.desc`);
    add(`category.${m.category}`);
  }
  for (const s of Data.scriptures) {
    add(`scripture.${s.id}.ref`);
    add(`scripture.${s.id}.text`);
  }
  for (const n of Data.npcs) {
    add(n.nameKey);
    add(n.idleText);
    add(`npc_type.${n.type}`);
    if (n.companion) add(`specialty.${n.companion.specialty}`);
  }
  for (const c of Data.characters) {
    add(c.nameKey);
    add(c.descriptionKey);
  }
  for (const w of Data.worlds) {
    add(w.nameKey);
    for (const loc of w.locations) {
      add(loc.nameKey);
      for (const item of loc.interactables) {
        add(item.labelKey);
        add(item.verb);
        add(item.text);
      }
    }
  }
  for (const a of Data.activities) {
    add(a.nameKey);
    add(a.descriptionKey);
    add(a.reflectionKey);
  }
  for (const c of Data.chains) {
    add(c.titleKey);
    add(c.descriptionKey);
  }
  for (const c of Data.chapters) {
    add(c.titleKey);
    add(c.subtitleKey);
    for (const o of c.objectives) add(o.textKey);
  }
  for (const a of Data.achievements) {
    add(a.titleKey);
    add(a.descriptionKey);
  }
  for (const e of Data.encounters) {
    add(e.titleKey);
    for (const p of e.phases ?? []) add(p.titleKey);
    for (const node of e.nodes) {
      add(node.text);
      for (const v of node.variants ?? []) add(v.text);
      for (const choice of node.choices ?? []) {
        add(choice.text);
        add(choice.lockedHint);
      }
    }
    add(e.onComplete?.noteKey);
  }
  return [...keys];
}

describe('content integrity', () => {
  it('ships exactly 69 methods with unique ids, keys and numbers', () => {
    expect(Data.methods).toHaveLength(69);
    expect(Data.totalMethods).toBe(69);
    expect(new Set(Data.methods.map((m) => m.id)).size).toBe(69);
    expect(new Set(Data.methods.map((m) => m.key)).size).toBe(69);
    expect(Data.methods.map((m) => m.num)).toEqual(
      Array.from({ length: 69 }, (_, i) => i + 1),
    );
  });

  it('only references methods that exist', () => {
    const keys = new Set(Data.methods.map((m) => m.key));
    for (const method of Data.methods) {
      for (const next of method.chainNext) expect(keys, `${method.key} -> ${next}`).toContain(next);
      for (const id of method.relatedScriptures) expect(Data.scripture(id)).toBeDefined();
    }
    for (const scripture of Data.scriptures) {
      for (const m of scripture.methods) expect(keys, `${scripture.id} -> ${m}`).toContain(m);
    }
    for (const chain of Data.chains) {
      for (const stage of chain.stages) {
        expect(keys).toContain(stage.method);
        if (stage.encounter) expect(Data.encounter(stage.encounter), stage.encounter).toBeDefined();
      }
    }
    for (const encounter of Data.encounters) {
      if (encounter.primaryMethod) expect(keys).toContain(encounter.primaryMethod);
      for (const m of encounter.secondaryMethods ?? []) expect(keys).toContain(m);
      for (const phase of encounter.phases ?? []) expect(keys).toContain(phase.method);
    }
  });

  it('every dialogue link points at a real node', () => {
    for (const encounter of Data.encounters) {
      const ids = new Set(encounter.nodes.map((n) => n.id));
      expect(ids, `${encounter.id} entry`).toContain(encounter.entry);
      for (const phase of encounter.phases ?? []) expect(ids).toContain(phase.entry);
      for (const node of encounter.nodes) {
        if (node.next) expect(ids, `${encounter.id}:${node.id} -> ${node.next}`).toContain(node.next);
        for (const choice of node.choices ?? []) {
          if (choice.next) {
            expect(ids, `${encounter.id}:${node.id}:${choice.id} -> ${choice.next}`).toContain(choice.next);
          }
        }
      }
      // every encounter must be able to end
      expect(encounter.nodes.some((n) => n.end), `${encounter.id} has no end node`).toBe(true);
    }
  });

  it('world interactables reference real targets', () => {
    for (const world of Data.worlds) {
      const locationIds = new Set(world.locations.map((l) => l.id));
      for (const location of world.locations) {
        for (const item of location.interactables) {
          if (item.target) expect(locationIds).toContain(item.target);
          if (item.activity) expect(Data.activity(item.activity), item.activity).toBeDefined();
          if (item.encounter) expect(Data.encounter(item.encounter), item.encounter).toBeDefined();
        }
      }
    }
    for (const npc of Data.npcs) {
      expect(Data.location(npc.location), npc.id).toBeDefined();
    }
  });

  it('chapters form a valid chain of available content', () => {
    for (const chapter of Data.chapters) {
      expect(Data.world(chapter.world)).toBeDefined();
      expect(Data.location(chapter.startLocation)).toBeDefined();
      if (chapter.next) expect(Data.chapter(chapter.next), chapter.next).toBeDefined();
    }
    expect(Data.chapters.filter((c) => c.available).length).toBeGreaterThan(0);
  });

  it('the implemented flag matches actual encounter usage', () => {
    const used = new Set<string>();
    for (const e of Data.encounters) {
      if (e.primaryMethod) used.add(e.primaryMethod);
      for (const m of e.secondaryMethods ?? []) used.add(m);
      for (const p of e.phases ?? []) used.add(p.method);
    }
    for (const method of Data.methods) {
      expect(method.implemented, `${method.key} implemented flag`).toBe(used.has(method.key));
    }
  });

  it('scripture wording is tracked for review', () => {
    for (const scripture of Data.scriptures) {
      expect(['draft', 'reviewed']).toContain(scripture.reviewStatus);
    }
  });
});

describe('localization', () => {
  it('English and Spanish define exactly the same keys', () => {
    const enKeys = Object.keys(dicts.en).sort();
    const esKeys = Object.keys(dicts.es).sort();
    expect(esKeys).toEqual(enKeys);
  });

  it('has no empty strings in either locale', () => {
    for (const [locale, dict] of Object.entries(dicts)) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim().length, `${locale}:${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('defines every key the content references, in both locales', () => {
    const required = collectKeys();
    for (const [locale, dict] of Object.entries(dicts)) {
      const missing = required.filter((k) => !(k in dict));
      expect(missing, `missing in ${locale}`).toEqual([]);
    }
  });

  it('keeps the same interpolation placeholders across locales', () => {
    const placeholders = (value: string) => (value.match(/\{(\w+)\}/g) ?? []).sort();
    for (const key of Object.keys(dicts.en)) {
      expect(placeholders(dicts.es[key]), key).toEqual(placeholders(dicts.en[key]));
    }
  });
});
