import { engine, profile as defaultProfile, tables as defaultTables, type ArkadiaProfile, type SyllableTables } from './engine.ts';
import type { PluginApi } from '@arkadia/plugin-types';

export const STORAGE_KEYS = Object.freeze({
  passphrase: 'passphrase',
  colors: 'colors',
  dialect: 'dialect',
  width: 'width',
  echo: 'echo',
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export const VALID_HEX_COLOR = HEX_COLOR_RE;

type ColorPair = { open: string; keyed: string };

export interface DialectInfo {
  dialectId: number;
  dialectKey: string;
  dialectName: string;
  fallback: boolean;
}

export interface CharacterStateDeps {
  api: Pick<PluginApi, 'storage' | 'character'>;
  profile?: ArkadiaProfile;
  tables?: SyllableTables;
  deriveKeyFn?: (passphrase: string) => Uint8Array;
}

export function createCharacterState(deps: CharacterStateDeps) {
  const profile = deps.profile ?? defaultProfile;
  const tables = deps.tables ?? defaultTables;
  const deriveKeyFn = deps.deriveKeyFn ?? ((pass: string) => engine.deriveKey(pass));
  const store = deps.api.storage.character;

  let passphrase = '';
  let keyCache: Uint8Array | null = null;
  let colors: ColorPair = { ...profile.defaultColors };
  let echoEnabled = false;
  let dialectMode: 'auto' | 'manual' = 'auto';
  let manualRace: string | null = null;
  let learnedRace: string | null = null;
  let disposed = false;

  function wipeKey(): void {
    if (keyCache) keyCache.fill(0);
    keyCache = null;
  }

  function validColor(v: unknown): v is string {
    return typeof v === 'string' && HEX_COLOR_RE.test(v);
  }

  function dialectTableForRace(race: string | null) {
    if (race !== null && Object.hasOwn(profile.raceToDialectKey, race)) {
      const key = profile.raceToDialectKey[race];
      const tab = tables.byKey.get(key);
      if (tab) return { tab, fallback: false };
    }
    const fbKey = profile.fallbackDialectKey;
    const fb = tables.byKey.get(fbKey);
    if (!fb) throw new Error(`fallback dialect missing: ${fbKey}`);
    return { tab: fb, fallback: true };
  }

  function currentDialectInfo(): DialectInfo {
    const { tab, fallback } = dialectMode === 'manual'
      ? dialectTableForRace(manualRace)
      : dialectTableForRace(learnedRace);
    return {
      dialectId: tab.id,
      dialectKey: tab.key,
      dialectName: profile.dialectNames[tab.key] ?? tab.key,
      fallback: dialectMode === 'auto' && fallback,
    };
  }

  function loadFromStorage(): void {
    wipeKey();
    echoEnabled = store.get<boolean>(STORAGE_KEYS.echo, false) === true;
    const p = store.get(STORAGE_KEYS.passphrase, '');
    passphrase = typeof p === 'string' ? p : '';

    const storedColors = store.get<ColorPair | null>(STORAGE_KEYS.colors, null);
    colors = {
      open: validColor(storedColors?.open) ? storedColors.open.toLowerCase() : profile.defaultColors.open,
      keyed: validColor(storedColors?.keyed) ? storedColors.keyed.toLowerCase() : profile.defaultColors.keyed,
    };

    const storedDialect = store.get<{ mode?: string; race?: string } | null>(STORAGE_KEYS.dialect, null);
    learnedRace = null;
    if (storedDialect && storedDialect.mode === 'manual' && typeof storedDialect.race === 'string'
        && Object.hasOwn(profile.raceToDialectKey, storedDialect.race)) {
      dialectMode = 'manual';
      manualRace = storedDialect.race;
    } else {
      dialectMode = 'auto';
      manualRace = null;
    }
  }

  loadFromStorage();
  const unsubscribe = deps.api.character.onChange(() => {
    if (!disposed) api.reload();
  });

  const api = {
    get hasPassphrase(): boolean {
      return passphrase.length > 0;
    },
    get passStateLabel(): string {
      return engine.translate(passphrase.length > 0 ? 'status.passSet' : 'status.passUnset', {}, profile.locale) ?? '';
    },
    get colors(): ColorPair {
      return { ...colors };
    },
    get echo(): boolean {
      return echoEnabled;
    },
    get dialectMode(): 'auto' | 'manual' {
      return dialectMode;
    },
    get race(): string | null {
      return dialectMode === 'manual' ? manualRace : learnedRace;
    },
    get dialectId(): number {
      return currentDialectInfo().dialectId;
    },
    get dialectKey(): string {
      return currentDialectInfo().dialectKey;
    },
    get dialectName(): string {
      return currentDialectInfo().dialectName;
    },
    getKey(): Uint8Array | null {
      if (!passphrase) return null;
      if (!keyCache) keyCache = deriveKeyFn(passphrase);
      return keyCache;
    },
    setEcho(value: boolean): boolean {
      echoEnabled = value === true;
      store.set(STORAGE_KEYS.echo, echoEnabled);
      return echoEnabled;
    },
    setPassphrase(value: string): boolean {
      if (typeof value !== 'string' || value.length === 0) return false;
      wipeKey();
      passphrase = value;
      store.set(STORAGE_KEYS.passphrase, value);
      return true;
    },
    resetPassphrase(): void {
      wipeKey();
      passphrase = '';
      store.remove(STORAGE_KEYS.passphrase);
    },
    setColor(scope: 'open' | 'keyed', hex: string): boolean {
      if (scope !== 'open' && scope !== 'keyed') return false;
      if (!validColor(hex)) return false;
      const next = { ...colors, [scope]: hex.toLowerCase() };
      colors = next;
      store.set(STORAGE_KEYS.colors, next);
      return true;
    },
    resetColors(): void {
      colors = { ...profile.defaultColors };
      store.set(STORAGE_KEYS.colors, { ...colors });
    },
    setDialectManual(raceCode: string): { ok: boolean } & Partial<DialectInfo> {
      if (typeof raceCode !== 'string' || !Object.hasOwn(profile.raceToDialectKey, raceCode)) return { ok: false };
      dialectMode = 'manual';
      manualRace = raceCode;
      store.set(STORAGE_KEYS.dialect, { mode: 'manual', race: raceCode });
      return { ok: true, ...currentDialectInfo() };
    },
    setDialectModeAuto(): DialectInfo {
      dialectMode = 'auto';
      manualRace = null;
      store.set(STORAGE_KEYS.dialect, { mode: 'auto' });
      return currentDialectInfo();
    },
    setDialectRace(race: string | null): DialectInfo {
      learnedRace = typeof race === 'string' && Object.hasOwn(profile.raceToDialectKey, race) ? race : null;
      return currentDialectInfo();
    },
    reload(): void {
      if (!disposed) loadFromStorage();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      wipeKey();
      passphrase = '';
    },
  };

  return api;
}

export type CharacterState = ReturnType<typeof createCharacterState>;
