import { test } from 'node:test';
import assert from 'node:assert/strict';
let bridgeP;
const getBridge = () => (bridgeP ??= import('../src/gmcpBridge.ts'));

test('gmcp bridge calls client.sendGmcp with package string only and correct this binding', async () => {
  const { createGmcpBridge } = await getBridge();
  const calls = [];
  const clientObj = {
    sendGmcp(...args) {
      assert.equal(this, clientObj, 'this must be client object');
      calls.push(args);
    },
  };
  const b = createGmcpBridge({ getClient: () => clientObj });
  assert.equal(b.request('char.options'), true);
  assert.equal(b.request('char.info'), true);
  assert.deepEqual(calls, [['char.options'], ['char.info']]);
});

test('gmcp bridge fails safely with false on missing client, missing method, throw or bad package', async () => {
  const { createGmcpBridge } = await getBridge();
  assert.equal(createGmcpBridge({ getClient: () => undefined }).request('char.options'), false);
  assert.equal(createGmcpBridge({ getClient: () => null }).request('char.options'), false);
  assert.equal(createGmcpBridge({ getClient: () => ({}) }).request('char.options'), false);
  assert.equal(createGmcpBridge({ getClient: () => { throw new Error('x'); } }).request('char.options'), false);
  const throwing = { sendGmcp() { throw new Error('socket closed'); } };
  assert.equal(createGmcpBridge({ getClient: () => throwing }).request('char.options'), false);

  let count = 0;
  const counting = createGmcpBridge({ getClient: () => ({ sendGmcp() { count++; } }) });
  assert.equal(counting.request(''), false);
  assert.equal(counting.request('   '), false);
  assert.equal(counting.request(undefined), false);
  assert.equal(count, 0);
});
