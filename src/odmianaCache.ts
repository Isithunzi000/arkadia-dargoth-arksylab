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
  minSendIntervalMs?: number;
  maxAttempts?: number;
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
  const minSendIntervalMs =
    typeof deps.minSendIntervalMs === 'number' && Number.isFinite(deps.minSendIntervalMs) && deps.minSendIntervalMs >= 0
      ? deps.minSendIntervalMs
      : 1100;
  const maxAttempts =
    Number.isInteger(deps.maxAttempts) && (deps.maxAttempts as number) >= 1
      ? (deps.maxAttempts as number)
      : 2;

  const queue: { key: string }[] = [];
  const queuedKeys = new Set<string>();
  const attempts = new Map<string, number>();
  let active: ActiveBlock | null = null;
  let timer: unknown = null;
  let paceTimer: unknown = null;
  let destroyed = false;

  const clearTimer = (): void => {
    if (timer !== null) {
      clock.clearTimeout(timer);
      timer = null;
    }
  };

  const clearPaceTimer = (): void => {
    if (paceTimer !== null) {
      clock.clearTimeout(paceTimer);
      paceTimer = null;
    }
  };

  const armTimer = (): void => {
    clearTimer();
    timer = clock.setTimeout(() => {
      timer = null;
      if (destroyed || !active) return;
      failActive(true);
    }, timeoutMs);
  };

  function failActive(requeueOnFailure: boolean): void {
    if (!active) return;
    const key = active.key;
    active = null;
    clearTimer();
    queuedKeys.delete(key);
    if (
      requeueOnFailure &&
      !destroyed &&
      !cache.has(key) &&
      (attempts.get(key) ?? 0) < maxAttempts &&
      !queuedKeys.has(key)
    ) {
      queue.push({ key });
      queuedKeys.add(key);
    }
    pump();
  }

  function pump(): void {
    if (destroyed || active !== null || paceTimer !== null) return;
    while (queue.length > 0) {
      const next = queue.shift()!;
      queuedKeys.delete(next.key);
      const done = attempts.get(next.key) ?? 0;
      if (cache.has(next.key) || done >= maxAttempts) continue;
      attempts.set(next.key, done + 1);
      active = { key: next.key, phase: -1, cases: {} };
      // One pace gate from send to send: next item can only be sent after interval.
      paceTimer = clock.setTimeout(() => {
        paceTimer = null;
        pump();
      }, minSendIntervalMs);
      try {
        void Promise.resolve(deps.api.command.send(`odmien ${next.key}`, false, { preserveCase: true })).catch(() => {});
        armTimer();
        return;
      } catch {
        active = null;
        return;
      }
    }
  }

  return {
    get activeCount(): number { return queue.length + (active ? 1 : 0); },
    enqueueDescriptions(descs: string[]): void {
      if (destroyed || !Array.isArray(descs)) return;
      for (const raw of descs) {
        if (typeof raw !== 'string') continue;
        const key = normalizeOdmianaKey(raw);
        if (!key || queue.length >= 30) continue;
        if (cache.has(key) || queuedKeys.has(key) || (attempts.get(key) ?? 0) >= maxAttempts) continue;
        queue.push({ key });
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
          failActive(true);
          return null;
        }
        // Foreign line (e.g. user's own command output): pass through and stop gating
        // immediately, then requeue a bounded retry after pacing instead of a session ban.
        failActive(true);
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
        if (ERROR_RE.test(text)) {
          failActive(true);
          return null;
        }
        failActive(true);
        return line;
      }

      // active.phase === 6: optional keywords line right after our 6 cases.
      const km = KEYWORDS_RE.exec(text);
      if (km) {
        const key = active.key;
        const existing = cache.get(key);
        if (existing) cache.set(key, { cases: { ...existing.cases }, keywords: parseKeywords(km[1]) });
        clearTimer();
        active = null;
        pump();
        return null;
      }
      // 6 cases are already committed; keep them and pass next line through.
      clearTimer();
      active = null;
      pump();
      return line;
    },
    getOdmianaForms(descLower: string): OdmianaForms | undefined {
      return cache.get(descLower) as OdmianaForms | undefined;
    },
    resetForCharacterSwitch(): void {
      clearTimer();
      clearPaceTimer();
      active = null;
      queue.length = 0;
      queuedKeys.clear();
      attempts.clear();
      cache.clear();
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      clearTimer();
      clearPaceTimer();
      active = null;
      queue.length = 0;
      queuedKeys.clear();
      attempts.clear();
      cache.clear();
    },
  };
}

export type OdmianaLearner = ReturnType<typeof createOdmianaLearner>;

export function registerOdmienGagTrigger(api: Pick<PluginApi, 'triggers'>, learner: OdmianaLearner) {
  const cb = ((line: { readonly text: string }) => learner.handleLine(line)) as unknown as Parameters<PluginApi['triggers']['register']>[1];
  return api.triggers.register(ODMIEN_TRIGGER_PATTERN, cb, 'arksylab');
}
