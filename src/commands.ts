import { engine, profile as defaultProfile, type ArkadiaProfile } from './engine.ts';
import type { CharacterState } from './state.ts';
import type { PluginApi } from '@arkadia/plugin-types';

export interface CommandDeps {
  api: Pick<PluginApi, 'output'>;
  state: Pick<CharacterState,
    'passStateLabel' | 'colors' | 'echo' | 'setEcho' | 'dialectName' | 'dialectMode' |
    'setPassphrase' | 'resetPassphrase' | 'setColor' | 'resetColors' | 'setDialectManual'>;
  profile?: ArkadiaProfile;
  openColors: (scope?: 'open' | 'keyed') => void;
  colorsChanged?: () => void;
  onDialectAuto: () => { dialectName: string };
  widthCommand: (action: 'status' | 'auto' | 'reset') => void;
  getDialectStatusLabel?: () => string;
  validDialectsText?: string;
  validColorScopesText?: string;
}

const DEFAULT_VALID_COLOR_SCOPES = 'open, keyed, otwarte, haslowe, reset';
const USAGE_PASS = 'Użycie: /arksylab haslo <haslo> albo /arksylab haslo reset.';

function printText(api: Pick<PluginApi, 'output'>, text: string): void {
  for (const line of String(text).split('\n')) api.output.print(line);
}

export function runPluginCommand(argsText: string, deps: CommandDeps): void {
  const profile = deps.profile ?? defaultProfile;
  const locale = profile.locale || 'pl';
  const state = deps.state;
  const trimmed = argsText.trim();
  const tokens = trimmed ? trimmed.split(/\s+/) : [];
  const sub = tokens[0] ?? '';
  const tr = (key: string, params: Record<string, unknown> = {}): string =>
    engine.translate(key, params, locale) ?? '';

  if (sub && engine.matchCommand('pass', sub)) {
    const restTokens = tokens.slice(1);
    if (restTokens.length === 1 && engine.matchCommand('passReset', restTokens[0])) {
      state.resetPassphrase();
      deps.api.output.print(tr('pass.reset'));
      return;
    }
    const value = restTokens.join(' ');
    if (!value || !state.setPassphrase(value)) {
      deps.api.output.print(USAGE_PASS);
      return;
    }
    deps.api.output.print(tr('pass.set'));
    return;
  }

  if (sub && engine.matchCommand('dialect', sub)) {
    const arg = (tokens[1] ?? '').toLowerCase();
    if (!arg || arg === 'auto') {
      const info = deps.onDialectAuto();
      deps.api.output.print(tr('dialect.auto', { dialect: info.dialectName }));
      return;
    }
    const r = state.setDialectManual(arg);
    if (r && r.ok) {
      deps.api.output.print(tr('dialect.set', { dialect: state.dialectName }));
      return;
    }
    const valid = deps.validDialectsText ?? ['auto', ...Object.keys(profile.raceToDialectKey)].join(', ');
    deps.api.output.print(tr('error.unknownDialect', { valid }));
    return;
  }

  if (sub && engine.matchCommand('colors', sub)) {
    const action = engine.parseColorsArgs(tokens.slice(1));
    if (action.action === 'list') {
      deps.api.output.print(tr('colors.list', { open: state.colors.open, keyed: state.colors.keyed }));
      deps.openColors();
      return;
    }
    if (action.action === 'picker') {
      deps.openColors(action.scope);
      return;
    }
    if (action.action === 'set') {
      if (state.setColor(action.scope, action.hex)) {
        deps.colorsChanged?.();
        deps.api.output.print(tr('colors.set', { which: action.scope, color: action.hex }));
      } else {
        deps.api.output.print(tr('error.badColorHex', { color: action.hex }));
      }
      return;
    }
    if (action.action === 'reset') {
      state.resetColors();
      deps.colorsChanged?.();
      deps.api.output.print(tr('colors.reset'));
      return;
    }
    const validColors = deps.validColorScopesText ?? DEFAULT_VALID_COLOR_SCOPES;
    if (action.code === 'BAD_COLOR_HEX') {
      deps.api.output.print(tr('error.badColorHex', { color: action.color ?? '' }));
    } else {
      deps.api.output.print(tr('error.unknownColorName', { which: action.token ?? '', valid: validColors }));
    }
    return;
  }

  if (sub && engine.matchCommand('width', sub)) {
    const action = engine.parseWidthArgs(tokens.slice(1));
    if (action.action === 'error') {
      printText(deps.api, engine.buildWidthHelpBlock(profile, locale));
      return;
    }
    deps.widthCommand(action.action);
    return;
  }

  if (sub && engine.matchCommand('echo', sub)) {
    const action = engine.parseEchoArgs(tokens.slice(1));
    if (action.action === 'error') {
      deps.api.output.print(tr('error.unknownEchoArg', { token: action.token }));
      return;
    }
    if (action.action === 'set') state.setEcho(action.enabled);
    deps.api.output.print(tr('echo.status', { state: state.echo ? 'on' : 'off' }));
    return;
  }

  if (sub && engine.matchCommand('status', sub)) {
    const dialectLabel = deps.getDialectStatusLabel ? deps.getDialectStatusLabel() : state.dialectName;
    deps.api.output.print(tr('status.line', {
      passState: state.passStateLabel,
      dialect: dialectLabel,
      open: state.colors.open,
      keyed: state.colors.keyed,
    }));
    if (profile.widthControl) deps.widthCommand('status');
    deps.api.output.print(tr('echo.status', { state: state.echo ? 'on' : 'off' }));
    return;
  }

  if (sub && engine.matchCommand('help', sub)) {
    printText(deps.api, engine.buildHelp(profile, locale));
    return;
  }

  deps.api.output.print(tr('help.short'));
}

export function createArkSylabCommandHook(deps: CommandDeps) {
  return (command: string): null | undefined => {
    const m = /^\s*\/arksylab(?:\s+([\s\S]*))?$/i.exec(command);
    if (!m) return undefined;
    try {
      runPluginCommand((m[1] ?? '').trim(), deps);
    } catch {
      try { deps.api.output.print('Błąd komendy ArkSylab.'); } catch { /* ignore */ }
    }
    return null;
  };
}

export function registerArkSylabCommandHook(api: PluginApi, deps: Omit<CommandDeps, 'api'>): string {
  const hook = createArkSylabCommandHook({ ...deps, api });
  return api.commandHooks.register(hook, 100);
}
