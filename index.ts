import type { PluginApi, PluginInfo } from '@arkadia/plugin-types';

export const PLUGIN_VERSION = '1.0.0';
export const stableId = 'arksylab';

export async function init(_api: PluginApi): Promise<PluginInfo> {
  return { name: 'ArkSylab', version: PLUGIN_VERSION };
}

export async function destroy(): Promise<void> {
}
