import type { PluginApi } from '@arkadia/plugin-types';
import type { OdmianaForms } from './send.ts';

export const ODM_CASE_NAMES = ['Mianownik', 'Dopelniacz', 'Celownik', 'Biernik', 'Narzednik', 'Miejscownik'] as const;

export interface OdmianaEntry {
  cases: Record<string, string>;
  keywords: string[];
}

export const normalizeOdmianaKey = (key: string): string => key.trim().toLowerCase();

// Format odpowiedzi serwera na komende odmien (ta sama kolejnosc co w pasywnym skrypcie klienta).
const HEADER_RE = /^(.+) odmienia(?:ja)? sie nastepujaco:$/;
const CASE_RE = /^\s*(Mianownik|Dopelniacz|Celownik|Biernik|Narzednik|Miejscownik): (.+?)[,.]$/;
const KEYWORDS_RE = /^\s*Rozpoznawane nazwy:\s+(.+)$/;

export const ODMIEN_TRIGGER_PATTERN =
  /(?:^.+ odmienia(?:ja)? sie nastepujaco:$|^\s*(?:Mianownik|Dopelniacz|Celownik|Biernik|Narzednik|Miejscownik): |Rozpoznawane nazwy:|^Odmien\b)/;

export function createOdmianaCache(capacity = 100) {
  const limit = Number.isInteger(capacity) && capacity > 0 ? capacity : 100;
  const map = new Map<string, OdmianaEntry>();
  return {
    get size(): number { return map.size; },
    get(key: string): OdmianaEntry | undefined {
      const k = normalizeOdmianaKey(key);
      const hit = map.get(k);
      if (hit === undefined) return undefined;
      map.delete(k);
      map.set(k, hit);
      return hit;
    },
    has(key: string): boolean {
      return map.has(normalizeOdmianaKey(key));
    },
    set(key: string, value: OdmianaEntry): void {
      const k = normalizeOdmianaKey(key);
      if (!k) return;
      if (map.has(k)) map.delete(k);
      map.set(k, value);
      while (map.size > limit) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
    },
    clear(): void {
      map.clear();
    },
  };
}

export type OdmianaCache = ReturnType<typeof createOdmianaCache>;

export interface OdmianaReaderDeps {
  cache: OdmianaCache;
}

function parseKeywords(raw: string): string[] {
  const clean = raw.trim().replace(/\.+\s*$/, '');
  return clean.split(/,\s*|\s+i\s+/).map(s => s.trim()).filter(s => s.length > 0);
}

interface PendingBlock {
  headerKey: string;
  cases: Record<string, string>;
  expectedIdx: number;
}

/**
 * Wylacznie pasywny czytnik: nigdy nie wysyla odmien i nigdy nie ukrywa linii.
 * Zapamietuje w RAM tylko kompletne bloki 6 przypadkow w scislej kolejnosci.
 */
export function createOdmianaReader(deps: OdmianaReaderDeps) {
  const cache = deps.cache;
  let pending: PendingBlock | null = null;
  let lastEntry: OdmianaEntry | null = null;
  let committedKeys: string[] = [];
  let canAttachKeywords = false;
  let destroyed = false;

  const clearTransient = (): void => {
    pending = null;
    lastEntry = null;
    committedKeys = [];
    canAttachKeywords = false;
  };

  return {
    handleLine(rawText: string): void {
      if (destroyed || typeof rawText !== 'string') return;
      const clean = rawText.replace(/\r$/, '');
      if (clean.trim() === '') return;

      const hm = HEADER_RE.exec(clean);
      if (hm) {
        clearTransient();
        pending = { headerKey: normalizeOdmianaKey(hm[1]), cases: {}, expectedIdx: 0 };
        return;
      }

      const km = KEYWORDS_RE.exec(clean);
      if (km) {
        if (canAttachKeywords && lastEntry) {
          const next: OdmianaEntry = { cases: { ...lastEntry.cases }, keywords: parseKeywords(km[1]) };
          const keys = new Set<string>(committedKeys);
          for (const kw of next.keywords) {
            const nk = normalizeOdmianaKey(kw);
            if (nk) keys.add(nk);
          }
          lastEntry = next;
          committedKeys = [...keys];
          for (const k of committedKeys) cache.set(k, lastEntry);
        }
        clearTransient();
        return;
      }

      const cm = CASE_RE.exec(clean);
      if (cm) {
        canAttachKeywords = false;
        lastEntry = null;
        committedKeys = [];
        if (pending) {
          if (cm[1] === ODM_CASE_NAMES[pending.expectedIdx]) {
            pending.cases[cm[1]] = cm[2].trim();
            pending.expectedIdx++;
            if (pending.expectedIdx === ODM_CASE_NAMES.length) {
              lastEntry = { cases: { ...pending.cases }, keywords: [] };
              const keys = new Set<string>();
              if (pending.headerKey) keys.add(pending.headerKey);
              const mian = normalizeOdmianaKey(lastEntry.cases.Mianownik || '');
              if (mian) keys.add(mian);
              committedKeys = [...keys];
              for (const k of committedKeys) cache.set(k, lastEntry);
              pending = null;
              canAttachKeywords = true;
            }
          } else {
            pending = null;
          }
        }
        return;
      }

      // Dowolna inna niepusta linia porzuca niedokonczony blok, nie ruszajac zapisanego cache.
      clearTransient();
    },

    getOdmianaForms(descLower: string): OdmianaEntry | undefined {
      if (typeof descLower !== 'string') return undefined;
      return cache.get(normalizeOdmianaKey(descLower));
    },

    resetForCharacterSwitch(): void {
      clearTransient();
      cache.clear();
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      clearTransient();
      cache.clear();
    },
  };
}

export type OdmianaReader = ReturnType<typeof createOdmianaReader>;

export function registerOdmienPassiveTrigger(api: Pick<PluginApi, 'triggers'>, reader: OdmianaReader) {
  const cb = ((line: { readonly text: string }) => {
    reader.handleLine(line.text);
    return line;
  }) as unknown as Parameters<PluginApi['triggers']['register']>[1];
  return api.triggers.register(ODMIEN_TRIGGER_PATTERN, cb, 'arksylab');
}
