import type { PluginApi } from '@arkadia/plugin-types';
import type { OdmianaForms } from './send.ts';

export const ODM_CASE_NAMES = ['Mianownik', 'Dopelniacz', 'Celownik', 'Biernik', 'Narzednik', 'Miejscownik'] as const;

export interface OdmianaEntry {
  cases: Record<string, string>;
  keywords: string[];
}

export const normalizeOdmianaKey = (key: string): string => key.trim().toLowerCase();

// Exact header and case regexes match the client's own passive scripts/odmiana.ts.
const HEADER_RE = /^.+ odmienia(?:ja)? sie nastepujaco:$/;
const CASE_RE = /^\s*(Mianownik|Dopelniacz|Celownik|Biernik|Narzednik|Miejscownik): (.+?)[,.]$/;
const KEYWORDS_RE = /^\s*Rozpoznawane nazwy:\s+(.+)$/;
const ERROR_RE = /^Odmien\b/;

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

interface ClockLike {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface OdmianaLearnerDeps {
  api: { command: { send(command: string, echo?: boolean, options?: { preserveCase?: boolean }): Promise<unknown> | unknown } };
  cache: OdmianaCache;
  clock?: ClockLike;
  timeoutMs?: number;
}

interface ActiveBlock {
  key: string;
  phase: number; // -1 header, 0..5 case index, 6 optional keywords tail (entry already cached)
  cases: Record<string, string>;
}

function defaultClock(): ClockLike {
  return {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown,
    clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof globalThis.setTimeout>),
  };
}

function parseKeywords(raw: string): string[] {
  const clean = raw.trim().replace(/\.+\s*$/, '');
  return clean.split(/,\s*|\s+i\s+/).map(s => s.trim()).filter(s => s.length > 0);
}

export function createOdmianaLearner(deps: OdmianaLearnerDeps) {
  const cache = deps.cache;
  const clock = deps.clock ?? defaultClock();
  const timeoutMs = deps.timeoutMs ?? 3000;

  const queue: { key: string; desc: string }[] = [];
  const queuedKeys = new Set<string>();
  const attemptedKeys = new Set<string>();
  let active: ActiveBlock | null = null;
  let timer: unknown = null;
  let destroyed = false;

  const clearTimer = (): void => {
    if (timer !== null) {
      clock.clearTimeout(timer);
      timer = null;
    }
  };

  const armTimer = (): void => {
    clearTimer();
    timer = clock.setTimeout(() => {
      timer = null;
      if (destroyed || !active) return;
      const key = active.key;
      active = null;
      attemptedKeys.add(key);
      queuedKeys.delete(key);
      pump();
    }, timeoutMs);
  };

  const closeActiveWithoutCommit = (markAttempted: boolean): void => {
    clearTimer();
    if (active) {
      const key = active.key;
      active = null;
      queuedKeys.delete(key);
      if (markAttempted) attemptedKeys.add(key);
    }
  };

  function pump(): void {
    if (destroyed || active !== null) return;
    while (queue.length > 0) {
      const next = queue.shift()!;
      queuedKeys.delete(next.key);
      if (cache.has(next.key) || attemptedKeys.has(next.key)) continue;
      attemptedKeys.add(next.key);
      active = { key: next.key, phase: -1, cases: {} };
      try {
        void Promise.resolve(deps.api.command.send(`odmien ${next.desc}`, false, { preserveCase: true })).catch(() => {});
      } catch {
        active = null;
        continue;
      }
      armTimer();
      return;
    }
  }

  return {
    get activeCount(): number { return queue.length + (active ? 1 : 0); },
    enqueueDescriptions(descs: string[]): void {
      if (destroyed || !Array.isArray(descs)) return;
      for (const raw of descs) {
        if (typeof raw !== 'string') continue;
        const desc = raw.trim();
        const key = normalizeOdmianaKey(desc);
        if (!desc || queue.length >= 30) continue;
        if (cache.has(key) || queuedKeys.has(key) || attemptedKeys.has(key)) continue;
        queue.push({ key, desc });
        queuedKeys.add(key);
      }
      pump();
    },
    handleLine<T extends { readonly text: string }>(line: T): T | null {
      if (destroyed || active === null) return line;
      const text = typeof line.text === 'string' ? line.text.replace(/\r$/, '') : '';

      if (active.phase === -1) {
        if (HEADER_RE.test(text)) {
          active.phase = 0;
          armTimer();
          return null;
        }
        if (ERROR_RE.test(text)) {
          closeActiveWithoutCommit(true);
          pump();
          return null;
        }
        closeActiveWithoutCommit(true);
        pump();
        return line;
      }

      if (active.phase >= 0 && active.phase < 6) {
        const m = CASE_RE.exec(text);
        if (m && m[1] === ODM_CASE_NAMES[active.phase]) {
          active.cases[m[1]] = m[2].trim();
          active.phase++;
          if (active.phase === 6) {
            cache.set(active.key, { cases: { ...active.cases }, keywords: [] });
          }
          armTimer();
          return null;
        }
        closeActiveWithoutCommit(true);
        pump();
        return line;
      }

      // active.phase === 6: optional keywords line right after our 6 cases
      const km = KEYWORDS_RE.exec(text);
      if (km) {
        const existing = cache.get(active.key);
        if (existing) cache.set(active.key, { cases: { ...existing.cases }, keywords: parseKeywords(km[1]) });
        closeActiveWithoutCommit(false);
        pump();
        return null;
      }
      closeActiveWithoutCommit(false);
      pump();
      return line;
    },
    getOdmianaForms(descLower: string): OdmianaForms | undefined {
      return cache.get(descLower) as OdmianaForms | undefined;
    },
    resetForCharacterSwitch(): void {
      clearTimer();
      active = null;
      queue.length = 0;
      queuedKeys.clear();
      attemptedKeys.clear();
      cache.clear();
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      clearTimer();
      active = null;
      queue.length = 0;
      queuedKeys.clear();
      cache.clear();
    },
  };
}

export type OdmianaLearner = ReturnType<typeof createOdmianaLearner>;

export function registerOdmienGagTrigger(api: Pick<PluginApi, 'triggers'>, learner: OdmianaLearner) {
  const cb = ((line: { readonly text: string }) => learner.handleLine(line)) as unknown as Parameters<PluginApi['triggers']['register']>[1];
  return api.triggers.register(ODMIEN_TRIGGER_PATTERN, cb, 'arksylab');
}
