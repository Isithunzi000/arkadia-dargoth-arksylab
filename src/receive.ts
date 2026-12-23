import { engine, codec as defaultCodec, profile as defaultProfile, type CodecApi, type ArkadiaProfile, type ProcessLineResult } from './engine.ts';
import type { PluginApi } from '@arkadia/plugin-types';

export const SPEECH_TRIGGER_TAG = 'arksylab';

export interface SpeechLineBuffer {
  readonly text: string;
  readonly length: number;
  replace(range: [number, number], text: string, style?: unknown): unknown;
  insert(index: number, text: string, style?: unknown): unknown;
}

export interface SpeechDeps {
  api: Pick<PluginApi, 'colors'>;
  profile?: ArkadiaProfile;
  codec?: CodecApi;
  getKey: () => Uint8Array | null;
  getDialectId: () => number;
  getColors: () => { open: string; keyed: string };
  getEcho?: () => boolean;
  processLineFn?: (line: string, opts: { key?: Uint8Array | null; defaultDialectId?: number }) => ProcessLineResult;
}

export function rewriteSpeechLine<T extends SpeechLineBuffer>(line: T, deps: SpeechDeps): T {
  try {
    const text = typeof line?.text === 'string' ? line.text : '';
    if (!text) return line;
    const p = deps.profile ?? defaultProfile;
    const codec = deps.codec ?? defaultCodec;
    const proc = deps.processLineFn ?? ((t: string, o: { key?: Uint8Array | null; defaultDialectId?: number }) => codec.processLine(t, o));
    const res = proc(text, { key: deps.getKey(), defaultDialectId: deps.getDialectId() });
    if (!res || res.matched !== true || typeof res.line !== 'string' || typeof res.content !== 'string') return line;
    if (res.mode !== 'open' && res.mode !== 'keyed') return line;

    const m = engine.matchSpeakingLine(text);
    if (!m) return line;
    const start = text.length - m.payload.length;
    if (start < 0 || start > line.length) return line;

    const marker = engine.buildSpeechMarker(p, res.mode, res.dialectId, codec.tables);
    const expectedFull = `${text.slice(0, start)}${marker} ${res.content}`;
    if (res.line !== expectedFull || text.slice(start) !== m.payload) return line;

    const colors = deps.getColors();
    const hex = res.mode === 'keyed' ? colors.keyed : colors.open;
    line.replace([start, line.length], res.line.slice(start), deps.api.colors.fromHex(hex));
    // Raw preview (`/arksylab echo on`): prepend the raw server line + newline into the
    // returned buffer so Delwing renders raw line ABOVE the decoded line (contentSpan
    // uses whiteSpace: pre-wrap), without racing client.print's deferred buffer.
    if (deps.getEcho && deps.getEcho() === true) {
      line.insert(0, `${text}\n`);
    }
    return line;
  } catch {
    return line;
  }
}

export function createSpeechTriggerCallback(deps: Omit<SpeechDeps, 'api'> & { api: Pick<PluginApi, 'colors'> }) {
  return (line: SpeechLineBuffer): SpeechLineBuffer => rewriteSpeechLine(line, deps);
}

export function registerSpeechTrigger(api: PluginApi, deps: Omit<SpeechDeps, 'api'>) {
  const cb = createSpeechTriggerCallback({ ...deps, api });
  return api.triggers.register(
    engine.LINE_PATTERN,
    cb as unknown as Parameters<PluginApi['triggers']['register']>[1],
    SPEECH_TRIGGER_TAG,
  );
}
