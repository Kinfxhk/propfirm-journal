/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAccountFromPreset, createSampleTrades, getInitialState,
  importBackupJson, saveState, withoutTrade,
} from './storage.ts';

const account = createAccountFromPreset('custom');
const trade = createSampleTrades(account.id)[0];
const journal = { version: 2 as const, accounts: [account], activeAccountId: account.id, trades: [trade] };
const parse = (data: unknown) => importBackupJson(JSON.stringify(data));

test('only a missing key is empty, and loading never writes', () => {
  for (const [raw, status] of [
    [null, 'empty'], [JSON.stringify(journal), 'ok'], ['', 'corrupt'], ['bad-json', 'corrupt'],
    ['{"version":2,"accounts":[{}]}', 'corrupt'], ['{"version":3}', 'unsupported_version'],
  ] as const) {
    let writes = 0;
    const storage = { getItem: () => raw, setItem: () => writes++ };
    const result = getInitialState(storage);
    assert.equal(result.status, status);
    if (result.status === 'corrupt' || result.status === 'unsupported_version') assert.equal(result.raw, raw);
    assert.equal(writes, 0);
  }
});

test('denied read and failed write are visible to callers and leave stored bytes alone', () => {
  let raw = 'previous';
  const denied = () => { throw new Error('denied'); };
  assert.equal(getInitialState({ getItem: denied }).status, 'storage_error');
  assert.equal(saveState(journal, { setItem: denied }), false);
  assert.equal(raw, 'previous');
  assert.equal(saveState(journal, { setItem: (_, value) => { raw = value; } }), true);
  assert.deepEqual(importBackupJson(raw), journal);
});

test('v2 rejects unknown versions, incomplete schemas, invalid references and duplicate IDs', () => {
  for (const value of [
    { version: 3, accounts: [], trades: [] }, { ...journal, version: '2' },
    { ...journal, version: undefined }, { ...journal, version: 1 },
    { ...journal, trades: undefined }, { ...journal, activeAccountId: 'other' },
    { ...journal, accounts: [account, account] }, { ...journal, trades: [trade, trade] },
    { ...journal, accounts: [] }, { ...journal, trades: [null] },
  ]) assert.equal(parse(value), null);
  for (const patch of [
    { stage: 'live' }, { ddType: 'none' }, { startBalance: '50000' }, { target: null },
    { lockOffset: null }, { createdAt: '2026-02-31T09:00:00Z' }, { consThr: 101 },
  ]) assert.equal(parse({ ...journal, accounts: [{ ...account, ...patch }] }), null);
  for (const patch of [
    { id: ' ' }, { accountId: 'other' }, { date: '2026-02-31' }, { time: '24:10' },
    { side: 'buy' }, { source: 'made-up' }, { qty: 0 }, { qty: -2 }, { qty: '1' },
    { fees: null }, { pnl: '50' }, { symbol: null }, { notes: [] },
  ]) assert.equal(parse({ ...journal, trades: [{ ...trade, ...patch }] }), null);
  assert.equal(importBackupJson(JSON.stringify(journal).replace('"pnl":420', '"pnl":1e400')), null);
});

test('v1 and identifiable unversioned data preserve accounts, zeroes, quantity and net PnL', () => {
  const legacy = {
    accounts: [{ id: 'a', start: 50000 }, { id: 'b', start: 10000, target: 0, lock: 100 }],
    trades: [{ id: 't', acct: 'b', date: '2024-02-29', contract: 'btc', qty: 0.01, pnl: 100, fee: 5 }],
  };
  for (const version of [1, undefined]) {
    const state = parse({ ...legacy, version });
    assert.ok(state);
    assert.deepEqual(state.accounts.map(a => a.id), ['a', 'b']);
    assert.equal(state.accounts[1].target, 0);
    assert.deepEqual(state.trades.map(t => [t.accountId, t.qty, t.pnl, t.fees]), [['b', 0.01, 100, 5]]);
    assert.deepEqual(parse(state), state);
  }
  for (const acct of ['missing', undefined]) {
    assert.equal(parse({ ...legacy, version: 1, trades: [{ ...legacy.trades[0], acct }] }), null);
  }
  assert.equal(parse({ accounts: [{}], trades: [] }), null);
  assert.equal(parse({ ...legacy, version: 3 }), null);
});

test('deletion is scoped even when two accounts share a trade ID', () => {
  const other = { ...trade, accountId: 'other' };
  assert.deepEqual(withoutTrade([trade, other], trade.accountId, trade.id), [other]);
});
