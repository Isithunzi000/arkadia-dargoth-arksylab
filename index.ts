import type { PluginApi, PluginInfo } from '@arkadia/plugin-types';
import { createCharacterState } from './src/state.ts';
import { registerSpeechTrigger } from './src/receive.ts';
import { createAsAshHook } from './src/send.ts';
import { createArkSylabCommandHook } from './src/commands.ts';
import { createGmcpBridge } from './src/gmcpBridge.ts';
import { createWidthController, type WidthController } from './src/widthController.ts';
import { createDialectAutoController, type DialectAutoController } from './src/dialectAuto.ts';
import { createOdmianaCache, createOdmianaLearner, registerOdmienGagTrigger } from './src/odmianaCache.ts';
import { createColorsPopup, type ColorsPopup } from './src/colorsPopup.ts';

export const PLUGIN_VERSION = '1.0.8';
const PLUGIN_DESCRIPTION = 'Sylabowy kamuflaż mowy w kliencie Dargoth: tryb otwarty i z hasłem (alias /arksylab pomoc)';
export const stableId = 'arksylab';

interface InstanceHandle {
  destroy(): Promise<void>;
}

let activeInstance: InstanceHandle | null = null;

function createInstance(api: PluginApi): InstanceHandle {
  const ac = new AbortController();
  const state = createCharacterState({ api });
  const bridge = createGmcpBridge();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ api, cache });

  registerSpeechTrigger(api, {
    getKey: () => state.getKey(),
    getDialectId: () => state.dialectId,
    getColors: () => state.colors,
    getEcho: () => state.echo,
  });
  registerOdmienGagTrigger(api, learner);

  const asHookCb = createAsAshHook({
    api,
    hasPassphrase: () => state.hasPassphrase,
    getKey: () => state.getKey(),
    getDialectId: () => state.dialectId,
    getOdmianaForms: key => learner.getOdmianaForms(key),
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

  let lastRoomSig = '';
  const prefetchRoomOdmiana = (): void => {
    try {
      const objs = api.objects.getObjectsOnLocation() || [];
      let selfNum: unknown;
      try {
        const gmcpData = typeof api.gmcp?.get === 'function' ? api.gmcp.get() : null;
        selfNum = gmcpData?.char?.info?.object_num;
      } catch { selfNum = undefined; }
      const hasSelfNum = selfNum !== undefined && selfNum !== null && Number.isFinite(Number(selfNum));
      const descs = objs
        .filter(o => !(hasSelfNum && o && o.num !== undefined && Number(o.num) === Number(selfNum)))
        .map(o => (o && typeof o.desc === 'string' ? o.desc.trim() : ''))
        .filter(d => d.length > 0);
      if (!descs.length) return;
      const sig = descs.join('|');
      if (sig === lastRoomSig) return;
      lastRoomSig = sig;
      learner.enqueueDescriptions(descs);
    } catch { /* ignore */ }
  };

  const onRoomObjects = (): void => prefetchRoomOdmiana();
  const onRoomInfo = (): void => prefetchRoomOdmiana();
  type EvOnParam = Parameters<PluginApi['events']['on']>[1];
  type EvOffParam = Parameters<PluginApi['events']['off']>[1];
  api.events.on('gmcp.objects.data', onRoomObjects as EvOnParam, { signal: ac.signal });
  api.events.on('gmcp.room.info', onRoomInfo as EvOnParam, { signal: ac.signal });

  const offCharSwitch = api.character.onChange(() => {
    learner.resetForCharacterSwitch();
    lastRoomSig = '';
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
      try { ac.abort(); } catch { /* ignore */ }
      try { api.events.off('gmcp.objects.data', onRoomObjects as EvOffParam); } catch { /* ignore */ }
      try { api.events.off('gmcp.room.info', onRoomInfo as EvOffParam); } catch { /* ignore */ }
      try { offCharSwitch(); } catch { /* ignore */ }
      try { api.triggers.removeByTag('arksylab'); } catch { /* ignore */ }
      try { api.commandHooks.unregister(asHookId); } catch { /* ignore */ }
      try { api.commandHooks.unregister(cmdHookId); } catch { /* ignore */ }
      try { widthController.destroy(); } catch { /* ignore */ }
      try { dialectAuto.destroy(); } catch { /* ignore */ }
      try { learner.destroy(); } catch { /* ignore */ }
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
