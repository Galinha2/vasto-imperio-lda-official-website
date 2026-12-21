import test from 'node:test';
import assert from 'node:assert/strict';
import { commissionBalance } from '../lib/admin/commission-balance.mjs';

test('partial receipts, legacy paid months and changed totals retain correct balances', () => {
  assert.deepEqual(commissionBalance(300, { paidAmount: 125.5 }), { received: 125.5, remaining: 174.5, settled: false });
  assert.deepEqual(commissionBalance(300, { paid: true }), { received: 300, remaining: 0, settled: true });
  assert.deepEqual(commissionBalance(300, { paid: true, paidAmount: null }), { received: 300, remaining: 0, settled: true });
  assert.deepEqual(commissionBalance(400, { paid: true, paidAmount: 300 }), { received: 300, remaining: 100, settled: false });
  assert.deepEqual(commissionBalance(200, { paidAmount: 300 }), { received: 300, remaining: 0, settled: true });
  assert.deepEqual(commissionBalance(0.3, { paidAmount: 0.1 }), { received: 0.1, remaining: 0.2, settled: false });
  assert.deepEqual(commissionBalance(300, { paidAmount: 0 }), { received: 0, remaining: 300, settled: false });
});
