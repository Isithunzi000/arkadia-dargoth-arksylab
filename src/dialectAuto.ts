import { engine, profile as defaultProfile, type ArkadiaProfile } from './engine.ts';
import type { GmcpBridge } from './gmcpBridge.ts';
import type { CharacterState } from './state.ts';
import type { PluginApi } from '@arkadia/plugin-types';

interface ClockLike {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface DialectAutoDeps {
  api: Pick<PluginApi, 'events' | 'output' | 'gmcp'>;
  state: Pick<CharacterState, 'dialectMode' | 'dialectId' | 'dialectName' | 'race' | 'dialectKey' | 'setDialectRace' | 'setDialectModeAuto'>;
  bridge: GmcpBridge;
  profile?: ArkadiaProfile;
  clock?: ClockLike;
  timeoutMs?: number;
  getMirrorRace?: () => unknown;
}

const DEFAULT_TIMEOUT_MS = 3000;
const GMCP_INFO_EVENT = 'gmcp.char.info';

function defaultClock(): ClockLike {
  return {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown,
    clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof globalThis.setTimeout>),
  };
}

export function createDialectAutoController(deps: DialectAutoDeps) {
  const profile = deps.profile ?? defaultProfile;
  const clock = deps.clock ?? defaultClock();
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const state = deps.state;

  const getMirrorRace = deps.getMirrorRace ?? (() => {
    try {
      const mirror = deps.api.gmcp.get() as { char?: { info?: { race?: unknown } } } | undefined;
      return mirror?.char?.info?.race;
    } catch {
      return undefined;
    }
  });

  type ListenerType = Parameters<typeof deps.api.events.on>[1];
  let timer: unknown = null;
  let started = false;
  let destroyed = false;
  const ac = new AbortController();

  const clearTimer = (): void => {
    if (timer !== null) {
      clock.clearTimeout(timer);
      timer = null;
    }
  };

  const isKnownRace = (race: unknown): race is string =>
    typeof race === 'string' && Object.hasOwn(profile.raceToDialectKey, race);

  const printSetDialect = (dialectName: string): void => {
    if (destroyed) return;
    const msg = engine.translate('dialect.set', { dialect: dialectName }, profile.locale);
    if (msg) deps.api.output.print(msg);
  };

  const warnFallback = (): void => {
    if (destroyed) return;
    const fbName = profile.dialectNames[profile.fallbackDialectKey] ?? 'czlowiek';
    const msg = engine.translate('dialect.fallback', { dialect: fbName }, profile.locale);
    if (msg) deps.api.output.print(msg);
  };

  const applyFallback = (): void => {
    state.setDialectRace(null);
    warnFallback();
  };

  const beginRequest = (): void => {
    clearTimer();
    if (destroyed) return;
    if (profile.charInfoSource?.type !== 'gmcp') {
      applyFallback();
      return;
    }
    deps.bridge.request(profile.charInfoSource.request || 'char.info');
    timer = clock.setTimeout(() => {
      timer = null;
      if (destroyed || state.dialectMode !== 'auto') return;
      applyFallback();
    }, timeoutMs);
  };

  const onCharInfo = (payload: unknown): void => {
    if (destroyed) return;
    if (state.dialectMode !== 'auto') return;
    const race = payload && typeof payload === 'object' ? (payload as { race?: unknown }).race : undefined;
    if (isKnownRace(race)) {
      const hadTimer = timer !== null;
      const prevId = state.dialectId;
      const resolved = state.setDialectRace(race);
      clearTimer();
      if (hadTimer || resolved.dialectId !== prevId) {
        printSetDialect(resolved.dialectName);
      }
      return;
    }
    if (timer !== null) {
      clearTimer();
      applyFallback();
    }
  };

  const api = {
    start(): void {
      if (started || destroyed) return;
      started = true;
      deps.api.events.on(GMCP_INFO_EVENT, onCharInfo as unknown as ListenerType, { signal: ac.signal });
      if (state.dialectMode !== 'auto') {
        printSetDialect(state.dialectName);
        return;
      }
      const mr = getMirrorRace();
      if (isKnownRace(mr)) {
        const resolved = state.setDialectRace(mr);
        printSetDialect(resolved.dialectName);
        return;
      }
      beginRequest();
    },
    requestAuto(): { dialectId: number; dialectName: string } {
      const info = state.setDialectModeAuto();
      if (destroyed) return info;
      const mr = getMirrorRace();
      if (isKnownRace(mr)) {
        clearTimer();
        const resolved = state.setDialectRace(mr);
        printSetDialect(resolved.dialectName);
        return { dialectId: resolved.dialectId, dialectName: resolved.dialectName };
      }
      beginRequest();
      return info;
    },
    cancelPending(): void {
      clearTimer();
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      clearTimer();
      try { deps.api.events.off(GMCP_INFO_EVENT, onCharInfo as unknown as ListenerType); } catch { /* ignore */ }
      try { ac.abort(); } catch { /* ignore */ }
    },
  };
  return api;
}

export type DialectAutoController = ReturnType<typeof createDialectAutoController>;
