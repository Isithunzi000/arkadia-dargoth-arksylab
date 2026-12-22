import { engine, profile as defaultProfile, type ArkadiaProfile, type WidthState, type WidthEvent, type WidthEffect } from './engine.ts';
import { STORAGE_KEYS } from './state.ts';
import type { GmcpBridge } from './gmcpBridge.ts';
import type { PluginApi } from '@arkadia/plugin-types';

export interface ClockLike {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface WidthControllerDeps {
  api: Pick<PluginApi, 'storage' | 'command' | 'output' | 'events'>;
  profile?: ArkadiaProfile;
  bridge: GmcpBridge;
  clock?: ClockLike;
  readTimeoutMs?: number;
  setTimeoutMs?: number;
}

const DEFAULT_READ_TIMEOUT_MS = 2000;
const DEFAULT_SET_TIMEOUT_MS = 2000;

function defaultClock(): ClockLike {
  return {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown,
    clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof globalThis.setTimeout>),
  };
}

export function createWidthController(deps: WidthControllerDeps) {
  const profile = deps.profile ?? defaultProfile;
  const clock = deps.clock ?? defaultClock();
  const readMs = deps.readTimeoutMs ?? DEFAULT_READ_TIMEOUT_MS;
  const setMs = deps.setTimeoutMs ?? DEFAULT_SET_TIMEOUT_MS;
  const store = deps.api.storage.character;
  const gmcpEvent = 'gmcp.char.options';

  const stored = store.get<{ mode?: string; originalWidth?: number | null } | undefined>(STORAGE_KEYS.width, undefined);
  let state: WidthState = engine.createWidthState(profile, stored ?? {});
  let readTimer: unknown = null;
  let setTimer: unknown = null;
  let started = false;
  let destroyed = false;
  const ac = new AbortController();

  type ListenerType = Parameters<typeof deps.api.events.on>[1];

  function clearTimers(): void {
    if (readTimer !== null) {
      clock.clearTimeout(readTimer);
      readTimer = null;
    }
    if (setTimer !== null) {
      clock.clearTimeout(setTimer);
      setTimer = null;
    }
  }

  function syncTimers(): void {
    if (destroyed) {
      clearTimers();
      return;
    }
    if (state.pendingRead) {
      if (readTimer === null) {
        readTimer = clock.setTimeout(() => {
          readTimer = null;
          if (!destroyed && state.pendingRead) applyEvent({ type: 'read-timeout' });
        }, readMs);
      }
    } else if (readTimer !== null) {
      clock.clearTimeout(readTimer);
      readTimer = null;
    }

    if (state.pendingInternal !== null) {
      if (setTimer === null) {
        setTimer = clock.setTimeout(() => {
          setTimer = null;
          if (!destroyed && state.pendingInternal !== null) applyEvent({ type: 'set-timeout' });
        }, setMs);
      }
    } else if (setTimer !== null) {
      clock.clearTimeout(setTimer);
      setTimer = null;
    }
  }

  function executeEffect(effect: WidthEffect): void {
    if (effect.type === 'persist') {
      store.set(STORAGE_KEYS.width, { mode: effect.mode ?? 'auto', originalWidth: effect.originalWidth ?? null });
      return;
    }
    if (effect.type === 'send-command') {
      if (typeof effect.command === 'string' && effect.command) {
        void Promise.resolve(deps.api.command.send(effect.command, false, { preserveCase: true })).catch(() => {});
      }
      return;
    }
    if (effect.type === 'gmcp-request') {
      deps.bridge.request(effect.package ?? profile.widthControl?.request ?? 'char.options');
      return;
    }
    if (effect.type === 'notify') {
      const text = engine.renderWidthNotice(effect);
      if (typeof text === 'string' && text) {
        for (const line of text.split('\n')) deps.api.output.print(line);
      }
    }
  }

  function applyEvent(event: WidthEvent): void {
    if (destroyed) return;
    const out = engine.reduceWidth(state, event);
    state = out.state;
    for (const effect of out.effects) executeEffect(effect);
    syncTimers();
  }

  const onGmcpOptions = (payload: unknown): void => {
    if (destroyed) return;
    applyEvent({
      type: 'gmcp',
      package: profile.widthControl?.gmcpPackage ?? 'char.options',
      payload,
    });
  };

  const api = {
    start(): void {
      if (started || destroyed) return;
      started = true;
      deps.api.events.on(gmcpEvent, onGmcpOptions as unknown as ListenerType, { signal: ac.signal });
      applyEvent({ type: 'start' });
    },
    command(action: 'status' | 'auto' | 'reset'): void {
      if (destroyed) return;
      applyEvent({ type: 'command', action });
    },
    getState(): WidthState {
      return state;
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      clearTimers();
      try { deps.api.events.off(gmcpEvent, onGmcpOptions as unknown as ListenerType); } catch { /* ignore */ }
      try { ac.abort(); } catch { /* ignore */ }
    },
  };
  return api;
}

export type WidthController = ReturnType<typeof createWidthController>;
