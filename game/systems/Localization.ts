import { bus, EVENTS } from './EventBus';
import en from '../data/i18n/en.json';
import es from '../data/i18n/es.json';

export type LocaleId = 'en' | 'es';

export const LOCALES: { id: LocaleId; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
];

type Dict = Record<string, string>;

const DICTS: Record<LocaleId, Dict> = { en: en as Dict, es: es as Dict };

const STORAGE_KEY = 'paradise_journey.locale';

/**
 * All player-facing text — UI, dialogue, scripture, method explanations —
 * lives in /game/data/i18n/<locale>.json and is looked up by key.
 * No religious wording is embedded in gameplay code (see docs/CONTENT_REVIEW.md).
 */
class Localization {
  private locale: LocaleId = 'en';
  private missing = new Set<string>();

  init(): void {
    const stored = safeGet(STORAGE_KEY) as LocaleId | null;
    if (stored && stored in DICTS) {
      this.locale = stored;
    } else {
      const nav = typeof navigator !== 'undefined' ? navigator.language ?? '' : '';
      this.locale = nav.toLowerCase().startsWith('es') ? 'es' : 'en';
    }
  }

  get current(): LocaleId {
    return this.locale;
  }

  setLocale(locale: LocaleId): void {
    if (!(locale in DICTS) || locale === this.locale) return;
    this.locale = locale;
    safeSet(STORAGE_KEY, locale);
    if (typeof document !== 'undefined') document.documentElement.lang = locale;
    bus.emit(EVENTS.LOCALE_CHANGED, locale);
  }

  /** Translate `key`, interpolating `{name}` style params. */
  t(key: string, params?: Record<string, string | number>): string {
    if (!key) return '';
    const dict = DICTS[this.locale];
    let value = dict[key];
    if (value === undefined) {
      value = DICTS.en[key];
      if (value === undefined) {
        this.missing.add(key);
        return key;
      }
    }
    if (params) {
      value = value.replace(/\{(\w+)\}/g, (m, p) =>
        params[p] !== undefined ? String(params[p]) : m,
      );
    }
    return value;
  }

  has(key: string): boolean {
    return DICTS[this.locale][key] !== undefined || DICTS.en[key] !== undefined;
  }

  /** Dev helper: keys requested at runtime that no locale defines. */
  missingKeys(): string[] {
    return [...this.missing].sort();
  }

  keysFor(locale: LocaleId): string[] {
    return Object.keys(DICTS[locale]);
  }
}

function safeGet(k: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(k);
  } catch {
    return null;
  }
}

function safeSet(k: string, v: string): void {
  try {
    localStorage?.setItem(k, v);
  } catch {
    /* private mode — locale simply won't persist */
  }
}

export const L = new Localization();
export const t = (key: string, params?: Record<string, string | number>): string =>
  L.t(key, params);
