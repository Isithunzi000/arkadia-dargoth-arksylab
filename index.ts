import type { PluginApi, PluginInfo } from '@arkadia/plugin-types';
import { createCharacterState } from './src/state.ts';
import { registerSpeechTrigger } from './src/receive.ts';
import { createAsAshHook } from './src/send.ts';
import { createArkSylabCommandHook } from './src/commands.ts';
import { createGmcpBridge } from './src/gmcpBridge.ts';
import { createWidthController, type WidthController } from './src/widthController.ts';
import { createDialectAutoController, type DialectAutoController } from './src/dialectAuto.ts';
import { createOdmianaCache, createOdmianaReader, registerOdmienPassiveTrigger } from './src/odmianaCache.ts';
import { createColorsPopup, type ColorsPopup } from './src/colorsPopup.ts';

export const PLUGIN_VERSION = '1.0.10';
const PLUGIN_DESCRIPTION = 'Sylabowy kamuflaż mowy w kliencie Dargoth: tryb otwarty i z hasłem (alias /arksylab pomoc)';
export const stableId = 'arksylab';

interface InstanceHandle {
  destroy(): Promise<void>;
}

let activeInstance: InstanceHandle | null = null;

function createInstance(api: PluginApi): InstanceHandle {
  const state = createCharacterState({ api });
  const bridge = createGmcpBridge();
  const cache = createOdmianaCache(100);
  const reader = createOdmianaReader({ cache });

  registerSpeechTrigger(api, {
    getKey: () => state.getKey(),
    getDialectId: () => state.dialectId,
    getColors: () => state.colors,
    getEcho: () => state.echo,
  });
  registerOdmienPassiveTrigger(api, reader);

  const asHookCb = createAsAshHook({
    api,
    hasPassphrase: () => state.hasPassphrase,
    getKey: () => state.getKey(),
    getDialectId: () => state.dialectId,
    getOdmianaForms: key => reader.getOdmianaForms(key),
  });
  const asHookId = api.commandHooks.register(asHookCb, 100);

  let widthController: WidthController = createWidthController({ api, bridge });
  let dialectAuto: DialectAutoController = createDialectAutoController({ api, state, bridge });

  const colorsPopup: ColorsPopup = createColorsPopup({
    api,
    state,
    colorsChanged: () => colorsPopup.refresh(),
  });

  widthController.start();
  dialectAuto.start();

  const commandState = {
    get passStateLabel() { return state.passStateLabel; },
    get colors() { return state.colors; },
    get echo() { return state.echo; },
    setEcho: (v: boolean) => state.setEcho(v),
    get dialectName() { return state.dialectName; },
    get dialectMode() { return state.dialectMode; },
    setPassphrase: (v: string) => state.setPassphrase(v),
    resetPassphrase: () => state.resetPassphrase(),
    setColor: (scope: 'open' | 'keyed', hex: string) => state.setColor(scope, hex),
    resetColors: () => state.resetColors(),
    setDialectManual: (race: string) => {
      const r = state.setDialectManual(race);
      if (r.ok) dialectAuto.cancelPending();
      return r;
    },
  };

  const cmdHookCb = createArkSylabCommandHook({
    api,
    state: commandState,
    openColors: scope => { void colorsPopup.open(scope).catch(() => {}); },
    colorsChanged: () => colorsPopup.refresh(),
    onDialectAuto: () => dialectAuto.requestAuto(),
    widthCommand: action => widthController.command(action),
    getDialectStatusLabel: () => (state.dialectMode === 'auto' && state.race ? `${state.dialectName} (auto)` : state.dialectName),
  });
  const cmdHookId = api.commandHooks.register(cmdHookCb, 100);

  const offCharSwitch = api.character.onChange(() => {
    reader.resetForCharacterSwitch();
    widthController.destroy();
    widthController = createWidthController({ api, bridge });
    widthController.start();
    dialectAuto.destroy();
    dialectAuto = createDialectAutoController({ api, state, bridge });
    dialectAuto.start();
  });

  let destroyed = false;
  return {
    async destroy(): Promise<void> {
      if (destroyed) return;
      destroyed = true;
      try { offCharSwitch(); } catch { /* ignore */ }
      try { api.triggers.removeByTag('arksylab'); } catch { /* ignore */ }
      try { api.commandHooks.unregister(asHookId); } catch { /* ignore */ }
      try { api.commandHooks.unregister(cmdHookId); } catch { /* ignore */ }
      try { widthController.destroy(); } catch { /* ignore */ }
      try { dialectAuto.destroy(); } catch { /* ignore */ }
      try { reader.destroy(); } catch { /* ignore */ }
      try { state.dispose(); } catch { /* ignore */ }
      try { await colorsPopup.destroy(); } catch { /* ignore */ }
    },
  };
}

export async function init(api: PluginApi): Promise<PluginInfo> {
  if (activeInstance) {
    const prev = activeInstance;
    activeInstance = null;
    await prev.destroy();
  }
  const inst = createInstance(api);
  const wrapped: InstanceHandle = {
    async destroy(): Promise<void> {
      await inst.destroy();
      if (activeInstance === wrapped) activeInstance = null;
    },
  };
  activeInstance = wrapped;
  return { name: 'ArkSylab', version: PLUGIN_VERSION, author: 'Isithunzi000', description: PLUGIN_DESCRIPTION };
}

export async function destroy(): Promise<void> {
  const inst = activeInstance;
  activeInstance = null;
  if (inst) await inst.destroy();
}
