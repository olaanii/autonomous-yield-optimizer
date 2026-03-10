const test = require('node:test');
const assert = require('node:assert/strict');

const blockchain = require('../../blockchain');
const { executeSignedSettlement } = require('../../mcp/settlement');

test('executeSignedSettlement rejects missing signedTx', async () => {
  const res = await executeSignedSettlement({ chain: 'ethereum' });
  assert.equal(res.ok, false);
  assert.equal(res.action, 'settlement.execute');
  assert.match(res.error, /signedTx/i);
});

test('executeSignedSettlement uses sendTransaction when waitForConfirmation=false', async () => {
  const originalSend = blockchain.sendTransaction;
  const originalSendAndConfirm = blockchain.sendAndConfirm;

  blockchain.sendTransaction = async () => ({
    ok: true,
    txHash: '0xtesthash',
    confirmed: false,
    confirmations: 0,
    blockNumber: null,
    reorgDetected: false,
    attempts: 1,
    warnings: [],
  });
  blockchain.sendAndConfirm = async () => {
    throw new Error('sendAndConfirm should not be called');
  };

  try {
    const res = await executeSignedSettlement({
      chain: 'base',
      signedTx: '0xsigned',
      waitForConfirmation: false,
      label: 'unit-test',
    });

    assert.equal(res.ok, true);
    assert.equal(res.action, 'settlement.execute');
    assert.equal(res.data.chain, 'base');
    assert.equal(res.data.txHash, '0xtesthash');
    assert.equal(res.data.confirmed, false);
  } finally {
    blockchain.sendTransaction = originalSend;
    blockchain.sendAndConfirm = originalSendAndConfirm;
  }
});
