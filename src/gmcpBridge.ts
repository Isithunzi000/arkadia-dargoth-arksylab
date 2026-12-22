// Runtime-guarded bridge to window.client.sendGmcp (browser client bridge).
// Never sends telnet IAC SB bytes through api.command.send.

export interface GmcpBridgeDeps {
  getClient?: () => unknown;
}

export interface GmcpBridge {
  request(packageName: string): boolean;
}

export function createGmcpBridge(deps: GmcpBridgeDeps = {}): GmcpBridge {
  const getClient = deps.getClient ?? (() => (globalThis as Record<string, unknown>).client);
  return {
    request(packageName: string): boolean {
      if (typeof packageName !== 'string' || packageName.trim() === '') return false;
      try {
        const clientObj = getClient();
        if (!clientObj || (typeof clientObj !== 'object' && typeof clientObj !== 'function')) return false;
        const fn = (clientObj as { sendGmcp?: unknown }).sendGmcp;
        if (typeof fn !== 'function') return false;
        fn.call(clientObj, packageName);
        return true;
      } catch {
        return false;
      }
    },
  };
}
