/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Account, Trade } from '../types.ts';
import { computeMetrics } from './metrics.ts';
import { parseBrokerCsv } from './csv.ts';

const account: Account = {
  id: 'a', name: 'A', firmId: 'custom', planId: 'custom', stage: 'eval',
  startBalance: 50000, ddLimit: 2000, ddType: 'EOD', lockOffset: 0,
  consThr: 30, target: 3000, payoutThreshold: 3000, createdAt: '2026-01-01',
};
function metrics(values: number[], today = '2026-12-28') {
  const trades: Trade[] = values.map((pnl, i) => ({
    id: String(i), accountId: 'a', pnl, date: '2026-12-2' + i,
    symbol: 'ES', qty: 1, fees: 0, notes: '', side: '',
  }));
  return computeMetrics(account, trades, today);
}

test('non-positive net never passes and positive ratios are not capped', () => {
  for (const values of [[], [-100], [100,-100]]) assert.equal(metrics(values).consistencyPass, false);
  assert.equal(metrics([200,-100]).consistencyPct, 200);
  assert.equal(metrics([25,25,25,25]).consistencyPass, true);
});

test('EOD closes past days only, with the same floor on the chart and card', () => {
  const closed = metrics([1500]);
  assert.equal(closed.ddFloor, 49500);
  const today = metrics([1500], '2026-12-20');
  assert.equal(today.ddFloor, 48000);
  assert.equal(today.projectedFloor, 49500);
  for (const m of [closed, today, metrics([]), metrics([3000,-500])]) {
    assert.equal(m.equityCurve.at(-1)?.floor, m.ddFloor);
  }
});

test('touching the floor persists in history after the current balance recovers', () => {
  const result = metrics([-2000,100]);
  assert.equal(result.ddBreached, false);
  assert.equal(result.distanceToDrawdown, 100);
  assert.equal(result.historicalBreach, true);
  assert.equal(metrics([-1999, 100]).historicalBreach, false);
});

test('intraday peak follows AM/PM, offsets and seconds instead of CSV order', () => {
  for (const [early, late] of [
    ['12/20/2026 11:30:00 AM', '12/20/2026 1:30:01 PM'],
    ['2026-12-20T13:30:05+08:00', '2026-12-20T05:30:06Z'],
    ['2026-12-20 14:30:01.01', '2026-12-20 14:30:01.02'],
  ]) {
    const trades = parseBrokerCsv(`Date,Symbol,PnL\n${late},ES,-900\n${early},ES,1500`)
      .trades.map((t, i) => ({ ...t, accountId: 'a', id: String(i) }));
    const trailing = computeMetrics({ ...account, ddType: 'Trailing' }, trades);
    assert.equal(trailing.peakBalance, 51500);
    assert.equal(trailing.ddFloor, 49500);
    assert.equal(computeMetrics(account, trades, '2026-12-21').ddFloor, 48600);
  }
});

test('manual dates and times come from the same local clock at midnight', async () => {
  const { localDateTime } = await import('./dates.ts');
  assert.deepEqual(localDateTime(new Date(2026, 11, 28, 0, 10, 5)), {
    date: '2026-12-28', time: '00:10:05',
  });
});
