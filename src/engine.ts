// Typed boundary over vendored arksylab-js 1.3.0 (pure functions, no I/O).
// Only this file imports from vendor/; the rest of the plugin imports engine.
import * as vendor from '../vendor/index.js';

export interface DialectTable {
  id: number;
  key: string;
  plCode: string;
  syllables: readonly string[];
}

export interface SyllableTables {
  byId: readonly DialectTable[];
  byKey: Map<string, DialectTable>;
  union: Set<string>;
}

export interface ArkadiaProfile {
  name: string;
  carrierCommands: readonly string[];
  sendPrefixes: { open: string; keyed: string };
  markers: { open: string; keyed: string };
  raceToDialectKey: Record<string, string>;
  fallbackDialectKey: string;
  dialectNames: Record<string, string>;
  defaultColors: { open: string; keyed: string };
  maxWireChars: number;
  charInfoSource: { type: string; request?: string; command?: string; gag?: boolean };
  locale: string;
  adverbCarriers: readonly string[];
  adverbs?: readonly string[];
  adverbMinAbbrLength?: number;
  adverbNoneToken?: string | null;
  adverbOptionalCarriers?: readonly string[];
  widthControl: {
    gmcpPackage: string;
    field: string;
    request: string;
    setCommand: string;
    autoValue: number;
  } | null;
  command: string;
}

export interface EncodedResult {
  wire: string;
  dialectId: number;
  mode: 'open' | 'keyed';
}

export interface ProcessLineResult {
  matched: boolean;
  line?: string;
  mode?: 'open' | 'keyed';
  dialectId?: number;
  content?: string;
  skipTokens?: number;
}

export interface CodecApi {
  tables: SyllableTables;
  profile: ArkadiaProfile;
  encodeForSend(text: string, opts: { mode: 'open' | 'keyed'; dialectId?: number; key?: Uint8Array | null }): EncodedResult;
  decodePayload(payload: string, opts?: { key?: Uint8Array | null; defaultDialectId?: number }): { text: string; mode: 'open' | 'keyed'; dialectId: number; skipTokens: number } | null;
  processLine(line: string, opts?: { key?: Uint8Array | null; defaultDialectId?: number }): ProcessLineResult;
  buildSpeechMarker(mode: 'open' | 'keyed', dialectId: number | undefined): string;
}

export interface AdverbMatchResult {
  consumed: number;
  phrase: string;
}

export interface SpeechFrameResult {
  mode: string;
  carrier: string;
  adverb: string;
  text: string;
  preferCase: string;
  recipientPrefix: string;
  token: string;
  reason: string;
}

export interface PickTargetDeps {
  getObjects(): unknown[];
  getOdmianaForms?(lowerBase: string): { cases?: Record<string, string>; keywords?: string[] } | undefined;
}

export type TargetPickResult = { target: string; content: string } | { error: string };

export interface CheckSendArgs {
  profile: ArkadiaProfile;
  carrier: string;
  text: string;
  mode: 'open' | 'keyed';
  hasPassphrase: boolean;
}

export type CheckSendResult =
  | { ok: true }
  | { ok: false; code: string; token?: string; valid?: string; mode?: string; max?: number; actual?: number };

export interface BuildSendLineArgs {
  profile: ArkadiaProfile;
  mode: 'open' | 'keyed';
  carrier: string;
  adverb?: string | null;
  recipient?: string | null;
  wire: string;
}

export type ColorsAction =
  | { action: 'list' }
  | { action: 'reset' }
  | { action: 'picker'; scope: 'open' | 'keyed' }
  | { action: 'set'; scope: 'open' | 'keyed'; hex: string }
  | { action: 'error'; code: string; token?: string; color?: string };

export type WidthCommandAction = { action: 'status' | 'auto' | 'reset' } | { action: 'error'; code: string; token: string };
export type EchoAction = { action: 'status' } | { action: 'set'; enabled: boolean } | { action: 'error'; code: string; token: string };

export type WidthEffect = {
  type: 'persist' | 'send-command' | 'gmcp-request' | 'notify';
  mode?: 'auto' | 'off';
  originalWidth?: number | null;
  command?: string;
  package?: string;
  key?: string;
  params?: Record<string, unknown>;
  warn?: boolean;
  locale?: string;
};

export interface WidthState {
  mode: 'auto' | 'off';
  originalWidth: number | null;
  lastKnownWidth: number | null;
  pendingInternal: number | null;
  pendingRead: boolean;
  widthControl: unknown;
  [key: string]: unknown;
}

export type WidthEvent =
  | { type: 'start' }
  | { type: 'read-timeout' }
  | { type: 'set-timeout' }
  | { type: 'gmcp'; package: string; payload: unknown }
  | { type: 'command'; action: 'status' | 'auto' | 'reset' };

export interface EngineExports {
  LINE_PATTERN: RegExp;
  matchSpeakingLine(line: string): { kto: string; verb: string; mid: string; payload: string } | null;
  deriveKey(passphrase: string): Uint8Array;
  loadDefaultDialects(): SyllableTables;
  createCodec(opts: { tables: SyllableTables; profile: ArkadiaProfile }): CodecApi;
  checkSend(args: CheckSendArgs): CheckSendResult;
  checkCarrier(profile: ArkadiaProfile, token: string): { ok: true; carrier: string } | { ok: false; code: string; token: string; valid: string };
  matchAdverbPrefix(profile: ArkadiaProfile, tokens: readonly string[]): AdverbMatchResult;
  parseSpeechFrame(profile: ArkadiaProfile, argsText: string): SpeechFrameResult;
  pickTarget(text: string, preferCase: string, allowSingleWordFallback: boolean, deps: PickTargetDeps, options?: { allowShortcuts?: boolean }): TargetPickResult;
  wordsMatch(typed: string, base: string): boolean;
  adjectiveWordsMatch(typed: string, base: string): boolean;
  buildSendLine(args: BuildSendLineArgs): string;
  parseColorsArgs(tokens: string[]): ColorsAction;
  parseWidthArgs(tokens: string[]): WidthCommandAction;
  parseEchoArgs(tokens: string[]): EchoAction;
  buildSpeechMarker(profile: ArkadiaProfile, mode: 'open' | 'keyed', dialectId: number | undefined, tables: SyllableTables | undefined): string;
  matchCommand(key: string, token: string): boolean;
  commandName(key: string, locale?: string): string;
  COMMAND_NAMES: Record<string, Record<string, string>>;
  SEND_ERRORS: Record<string, string>;
  translate(key: string, params?: Record<string, unknown>, locale?: string): string | null;
  buildHelp(profile: ArkadiaProfile, locale?: string): string;
  buildWidthHelpBlock(profile: ArkadiaProfile, locale?: string): string;
  createWidthState(profile: ArkadiaProfile, stored?: { mode?: string; originalWidth?: number | null }): WidthState;
  reduceWidth(state: WidthState, event: WidthEvent): { state: WidthState; effects: WidthEffect[] };
  renderWidthNotice(effect: WidthEffect): string;
  readWidthFromGmcp(packageName: string, payload: unknown, config: unknown): number | null;
  arkadiaProfile: ArkadiaProfile;
}

export const engine = vendor as unknown as EngineExports;
export const profile = engine.arkadiaProfile;
export const tables = engine.loadDefaultDialects();
export const codec = engine.createCodec({ tables, profile });
