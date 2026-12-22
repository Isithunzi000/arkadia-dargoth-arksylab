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

// Resolves recipient and remaining message; distinguishes unknown target from known target with no message.
function pickTarget(text: string, preferCase: 'Celownik' | 'Dopelniacz', allowSingleWordFallback: boolean, deps: SendDeps): { target: string; content: string } | { error: 'missing' | 'no-content' } {
  const trimmed = text.trim();
  if (!trimmed) return { error: 'missing' };
  const { first, after } = splitFirstToken(trimmed);

  const explicit = findExplicitObjectToken(first, deps);
  if (explicit) {
    if (!after) return { error: 'no-content' };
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
    if (!content) return { error: 'no-content' };
    return { target: trimmed.slice(0, best.len), content };
  }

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

  const refusePick = (err: 'missing' | 'no-content', recipientToken: string, fallback: string): SendDecision => ({
    kind: 'refuse',
    message: err === 'no-content'
      ? NO_CONTENT_MSG
      : translateOr('error.recipientNotFound', { recipient: recipientToken }, locale, fallback),
  });

  let adverb: string | null = null;
  let recipient: string | null = null;
  let text = '';

  if (carrier === 'szepnij') {
    const picked = pickTarget(restText, 'Celownik', true, deps);
    if ('error' in picked) return refusePick(picked.error, splitFirstToken(restText).first, 'Brak celu lub treści szeptu — nic nie wysłano.');
    recipient = picked.target;
    text = picked.content;
  } else if (carrier === 'powiedz' || carrier === "'") {
    const tokens = restText ? restText.split(/\s+/) : [];
    if (tokens[0] === 'do') {
      const afterDo = tokens.slice(1).join(' ');
      const picked = pickTarget(afterDo, 'Dopelniacz', true, deps);
      if ('error' in picked) return refusePick(picked.error, tokens[1] ?? '', 'Brak celu lub treści wypowiedzi — nic nie wysłano.');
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
    const k = tokens[0] === 'do' ? 0 : (tokens[1] === 'do' ? 1 : -1);
    if (k === 0 || k === 1) {
      adverb = k === 1 ? tokens[0] : null;
      const afterDoTokens = tokens.slice(k + 1);
      const afterDo = afterDoTokens.join(' ');
      const picked = pickTarget(afterDo, 'Dopelniacz', true, deps);
      if ('error' in picked) return refusePick(picked.error, afterDoTokens[0] ?? '', 'Brak celu lub treści wypowiedzi — nic nie wysłano.');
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
