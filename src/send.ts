import { engine, codec as defaultCodec, profile as defaultProfile, type ArkadiaProfile, type CodecApi } from './engine.ts';
import type { PluginApi } from '@arkadia/plugin-types';

export interface OdmianaForms {
  cases?: Record<string, string>;
  keywords?: string[];
}

export interface SendDeps {
  api: Pick<PluginApi, 'command' | 'output' | 'objects'>;
  profile?: ArkadiaProfile;
  codec?: CodecApi;
  hasPassphrase: () => boolean;
  getKey: () => Uint8Array | null;
  getDialectId: () => number;
  getOdmianaForms?: (descLower: string) => OdmianaForms | undefined;
}

export type SendDecision =
  | { kind: 'game'; command: string; carrier: string; text: string; adverb: string | null; recipient: string | null; wire: string }
  | { kind: 'refuse'; message: string };

const CASE_NAMES = ['Mianownik', 'Dopelniacz', 'Celownik', 'Biernik', 'Narzednik', 'Miejscownik'] as const;
const NO_CONTENT_MSG = 'Brak treści wiadomości — nic nie wysłano.';
const TARGET_REFUSAL_MSG = 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.';

type PoolEntry = { key: string; len: number; prefer: boolean };

function translateOr(key: string, params: Record<string, unknown>, locale: string, fallback: string): string {
  return engine.translate(key, params, locale) ?? fallback;
}

function listObjects(deps: SendDeps) {
  try {
    return deps.api.objects.getObjectsOnLocation() || [];
  } catch {
    return [];
  }
}

function buildPhrasePool(deps: SendDeps, preferCase: 'Celownik' | 'Dopelniacz'): PoolEntry[] {
  const byKey = new Map<string, PoolEntry>();
  const add = (phrase: unknown, prefer: boolean) => {
    if (typeof phrase !== 'string') return;
    const trimmed = phrase.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    const prev = byKey.get(key);
    byKey.set(key, { key, len: trimmed.length, prefer: Boolean(prefer || prev?.prefer) });
  };
  for (const o of listObjects(deps)) {
    if (!o || typeof o.desc !== 'string' || !o.desc.trim()) continue;
    const base = o.desc.trim();
    const lowerBase = base.toLowerCase();
    add(base, false);
    const forms = deps.getOdmianaForms?.(lowerBase);
    if (forms?.cases) {
      for (const cn of CASE_NAMES) add(forms.cases[cn], cn === preferCase);
    }
    if (Array.isArray(forms?.keywords)) {
      for (const kw of forms.keywords) add(kw, false);
    }
  }
  return [...byKey.values()];
}

function findExplicitObjectToken(firstToken: string, deps: SendDeps): string | null {
  if (/^ob_\d+$/.test(firstToken)) return firstToken;
  if (firstToken.startsWith('@') && firstToken.length > 1) {
    const short = firstToken.slice(1).toLowerCase();
    const hit = listObjects(deps).find(o => o && o.shortcut !== undefined && String(o.shortcut).toLowerCase() === short);
    if (hit) return `ob_${hit.num}`;
  }
  return null;
}

function splitFirstToken(text: string): { first: string; after: string } {
  const t = text.trim();
  if (!t) return { first: '', after: '' };
  const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(t);
  return { first: m ? m[1] : t, after: m && m[2] ? m[2].trim() : '' };
}

function commonPrefixLen(a: string, b: string): number {
  const m = Math.min(a.length, b.length);
  let i = 0;
  while (i < m && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

function wordsMatch(typed: string, base: string): boolean {
  const a = typed.toLowerCase();
  const b = base.toLowerCase();
  if (!a || !b) return false;
  const m = Math.min(a.length, b.length);
  const l = commonPrefixLen(a, b);
  return a === b || (l === m && m >= 3) || (l >= 4 && m - l <= 3);
}

/**
 * Dopasowanie pozycja po pozycji do desc obiektow w pokoju wyznacza liczbe wyrazow celu.
 * Na drut idzie dokladny wycinek tekstu gracza; wynik nie zalezy od kolejnosci obiektow.
 */
function matchTargetByStem(text: string, deps: SendDeps): { target: string; content: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const ends: number[] = [];
  const words: string[] = [];
  const rx = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(trimmed)) !== null) {
    ends.push(match.index + match[0].length);
    words.push(match[0]);
  }
  let bestN = 0;
  for (const o of listObjects(deps)) {
    if (!o || typeof o.desc !== 'string') continue;
    const desc = o.desc.trim();
    if (!desc) continue;
    const descWords = desc.split(/\s+/);
    const n = descWords.length;
    if (n === 0 || words.length <= n || n <= bestN) continue;
    let ok = true;
    for (let i = 0; i < n; i++) {
      if (!wordsMatch(words[i], descWords[i])) {
        ok = false;
        break;
      }
    }
    if (ok) bestN = n;
  }
  if (bestN === 0) return null;
  const end = ends[bestN - 1];
  const target = trimmed.slice(0, end);
  const content = trimmed.slice(end).trim();
  if (!content) return null;
  return { target, content };
}

// Resolves recipient and remaining message; any failure is reported by one unified targeted refusal message.
function pickTarget(text: string, preferCase: 'Celownik' | 'Dopelniacz', allowSingleWordFallback: boolean, deps: SendDeps): { target: string; content: string } | { error: 'missing' } {
  const trimmed = text.trim();
  if (!trimmed) return { error: 'missing' };
  const { first, after } = splitFirstToken(trimmed);

  const explicit = findExplicitObjectToken(first, deps);
  if (explicit) {
    if (!after) return { error: 'missing' };
    return { target: explicit, content: after };
  }


  const pool = buildPhrasePool(deps, preferCase);
  const lower = trimmed.toLowerCase();
  let best: PoolEntry | null = null;
  for (const entry of pool) {
    if (!lower.startsWith(entry.key)) continue;
    if (trimmed.length > entry.len && !/\s/.test(trimmed.charAt(entry.len))) continue;
    if (!best || entry.len > best.len || (entry.len === best.len && entry.prefer && !best.prefer)) {
      best = entry;
    }
  }

  if (best) {
    const content = trimmed.slice(best.len).trim();
    if (!content) return { error: 'missing' };
    return { target: trimmed.slice(0, best.len), content };
  }

  const stem = matchTargetByStem(trimmed, deps);
  if (stem) return stem;

  if (allowSingleWordFallback) {
    if (!after) return { error: 'missing' };
    return { target: first, content: after };
  }

  if (!after) return { error: 'missing' };
  return { target: first, content: after };
}

export function decideSend(argsText: string, mode: 'open' | 'keyed', deps: SendDeps): SendDecision {
  const profile = deps.profile ?? defaultProfile;
  const codec = deps.codec ?? defaultCodec;
  const locale = profile.locale || 'pl';
  const trimmedArgs = argsText.trim();
  if (!trimmedArgs) return { kind: 'refuse', message: NO_CONTENT_MSG };

  let carrierToken: string;
  let restText: string;
  if (trimmedArgs.startsWith("'") || trimmedArgs.startsWith('"')) {
    carrierToken = trimmedArgs[0];
    restText = trimmedArgs.slice(1).trim();
  } else {
    const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(trimmedArgs);
    carrierToken = m ? m[1] : '';
    restText = m && m[2] ? m[2].trim() : '';
  }

  const cc = engine.checkCarrier(profile, carrierToken);
  if (!cc.ok) {
    return {
      kind: 'refuse',
      message: translateOr('error.unknownCarrier', { token: carrierToken, valid: profile.carrierCommands.join(' ') }, locale, 'Nieznana komenda mowy.'),
    };
  }
  const carrier = cc.carrier;

  let adverb: string | null = null;
  let recipient: string | null = null;
  let text = '';

  if (carrier === 'szepnij') {
    const picked = pickTarget(restText, 'Celownik', true, deps);
    if ('error' in picked) return { kind: 'refuse', message: TARGET_REFUSAL_MSG };
    recipient = picked.target;
    text = picked.content;
  } else if (carrier === 'powiedz' || carrier === "'") {
    const tokens = restText ? restText.split(/\s+/) : [];
    if (tokens[0]?.toLowerCase() === 'do') {
      const afterDo = tokens.slice(1).join(' ');
      const picked = pickTarget(afterDo, 'Dopelniacz', true, deps);
      if ('error' in picked) return { kind: 'refuse', message: TARGET_REFUSAL_MSG };
      recipient = `do ${picked.target}`;
      text = picked.content;
    } else {
      text = restText;
      if (!text) return { kind: 'refuse', message: NO_CONTENT_MSG };
    }
  } else if (carrier === 'krzyknij') {
    text = restText;
    if (!text) return { kind: 'refuse', message: NO_CONTENT_MSG };
  } else if (carrier === 'ppowiedz' || carrier === '"') {
    const tokens = restText ? restText.split(/\s+/) : [];
    const k = tokens[0]?.toLowerCase() === 'do' ? 0 : (tokens[1]?.toLowerCase() === 'do' ? 1 : -1);
    if (k === 0 || k === 1) {
      adverb = k === 1 ? tokens[0] : null;
      const afterDoTokens = tokens.slice(k + 1);
      const afterDo = afterDoTokens.join(' ');
      const picked = pickTarget(afterDo, 'Dopelniacz', true, deps);
      if ('error' in picked) return { kind: 'refuse', message: TARGET_REFUSAL_MSG };
      recipient = `do ${picked.target}`;
      text = picked.content;
    } else {
      text = restText;
      if (!text) return { kind: 'refuse', message: NO_CONTENT_MSG };
    }
  } else if (carrier === 'pkrzyknij') {
    const tokens = restText ? restText.split(/\s+/) : [];
    if (tokens.length < 2) return { kind: 'refuse', message: NO_CONTENT_MSG };
    adverb = tokens[0];
    text = tokens.slice(1).join(' ');
    if (!adverb || !text) return { kind: 'refuse', message: NO_CONTENT_MSG };
  }

  if (recipient !== null && /[;#]/.test(recipient)) return { kind: 'refuse', message: TARGET_REFUSAL_MSG };
  if (adverb !== null && /[;#]/.test(adverb)) return { kind: 'refuse', message: NO_CONTENT_MSG };
  if (!text.trim()) return { kind: 'refuse', message: NO_CONTENT_MSG };

  const check = engine.checkSend({ profile, carrier, text, mode, hasPassphrase: deps.hasPassphrase() });
  if (!check.ok) {
    if (check.code === engine.SEND_ERRORS.UNKNOWN_CARRIER) {
      return {
        kind: 'refuse',
        message: translateOr('error.unknownCarrier', { token: carrier, valid: profile.carrierCommands.join(' ') }, locale, 'Nieznana komenda mowy.'),
      };
    }
    if (check.code === engine.SEND_ERRORS.KEYED_NEEDS_PASSPHRASE) {
      return {
        kind: 'refuse',
        message: translateOr('error.keyedNeedsPassphrase', {}, locale, 'Tryb haslowy wymaga hasla.'),
      };
    }
    if (check.code === engine.SEND_ERRORS.OVER_LIMIT) {
      return {
        kind: 'refuse',
        message: translateOr('error.overLimit', {
          mode: mode === 'open' ? 'jawny' : 'haslowy',
          max: check.max ?? 0,
          actual: check.actual ?? 0,
        }, locale, 'Za dluga tresc.'),
      };
    }
    return { kind: 'refuse', message: NO_CONTENT_MSG };
  }

  let wire: string;
  try {
    const key = mode === 'keyed' ? deps.getKey() : null;
    if (mode === 'keyed' && !key) {
      return { kind: 'refuse', message: translateOr('error.keyedNeedsPassphrase', {}, locale, 'Tryb haslowy wymaga hasla.') };
    }
    const enc = codec.encodeForSend(text, { mode, dialectId: deps.getDialectId(), key });
    if (enc.wire.length > profile.maxWireChars) {
      return { kind: 'refuse', message: NO_CONTENT_MSG };
    }
    wire = enc.wire;
  } catch {
    return { kind: 'refuse', message: NO_CONTENT_MSG };
  }

  try {
    const full = engine.buildSendLine({ profile, mode, carrier, adverb, recipient, wire });
    const prefix = profile.sendPrefixes[mode];
    if (!full.startsWith(`${prefix} `)) {
      return { kind: 'refuse', message: NO_CONTENT_MSG };
    }
    const command = full.slice(prefix.length + 1);
    if (!command.startsWith(carrier)) return { kind: 'refuse', message: NO_CONTENT_MSG };
    return { kind: 'game', command, carrier, text, adverb, recipient, wire };
  } catch {
    return { kind: 'refuse', message: NO_CONTENT_MSG };
  }
}

export function createAsAshHook(deps: SendDeps): (command: string, echo?: boolean, options?: unknown) => null | undefined {
  return (command: string) => {
    const m = /^\s*(as|ash)(?:\s+([\s\S]*))?$/i.exec(command);
    if (!m) return undefined;
    const mode: 'open' | 'keyed' = m[1].toLowerCase() === 'ash' ? 'keyed' : 'open';
    const argsText = (m[2] ?? '').trim();
    try {
      const decision = decideSend(argsText, mode, deps);
      if (decision.kind === 'refuse') {
        deps.api.output.print(decision.message);
        return null;
      }
      void Promise.resolve(deps.api.command.send(decision.command, false, { preserveCase: true }))
        .catch(() => {
          try { deps.api.output.print('Nie udało się wysłać zakodowanej wypowiedzi.'); } catch { /* ignore */ }
        });
      return null;
    } catch {
      try { deps.api.output.print('Błąd wysyłki ArkSylab — nic nie wysłano.'); } catch { /* ignore */ }
      return null;
    }
  };
}

export function registerAsAshHook(api: PluginApi, deps: Omit<SendDeps, 'api'>) {
  return api.commandHooks.register(createAsAshHook({ ...deps, api }) as Parameters<PluginApi['commandHooks']['register']>[0], 100);
}
