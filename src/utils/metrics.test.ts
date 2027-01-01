/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Account, Trade } from '../types.ts';
import { computeMetrics } from './metrics.ts';
import { parseBrokerCsv } from './csv.ts';
import { manualDateTime } from './dates.ts';
import { totalPnl } from './money.ts';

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

test('decimal losses that exactly touch the floor trigger both breach indicators', () => {
  const losses = [-100.10, -100.20, -1799.70];
  const result = metrics(losses);
  assert.equal(result.ddBreached, true);
  assert.equal(result.distanceToDrawdown, 0);
  assert.equal(result.equityCurve.at(-1)?.balance, 48000);
  assert.equal(metrics([...losses, 0.01]).historicalBreach, true);
  assert.equal(metrics([-100.10, -100.20, -1799.69]).historicalBreach, false);
});

test('exact payout and consistency thresholds count as reached', () => {
  const payout = metrics([100.10, 100.20, 2799.70]);
  assert.equal(payout.payoutProgressPct, 100);
  assert.equal(payout.payoutRemaining, 0);
  assert.equal(payout.expectancy, 1000);
  for (const values of [[300.03, 300.03, 300.03, 100.01], [300.24, 300.24, 300.24, 100.08]]) {
    assert.equal(metrics(values).consistencyPass, true);
  }
  assert.equal(metrics([300.24, 300.24, 300.24, 100.07]).consistencyPass, false);
});

test('an exact 30% drawdown buffer stays at the dashboard warning boundary', () => {
  const result = computeMetrics({ ...account, ddLimit: 1025.90 }, [{
    id: '1', accountId: 'a', date: '2026-12-20', pnl: -718.13,
    symbol: 'ES', qty: 1, fees: 0, notes: '', side: '',
  }]);
  assert.equal(result.ddBufferPct, 30);
});

test('a flat day has zero PnL and expectancy, including fractional cents', () => {
  const trades = [-0.101, -0.202, 0.303].map((pnl, i): Trade => ({
    id: String(i), accountId: 'a', pnl, date: '2026-12-20',
    symbol: 'ES', qty: 1, fees: 0, notes: '', side: '',
  }));
  const flat = computeMetrics(account, trades);
  assert.equal(totalPnl(trades), 0);
  assert.equal(flat.dailyPnl['2026-12-20'].pnl, 0);
  assert.equal(flat.netPnl, 0);
  assert.equal(flat.expectancy, 0);
  assert.equal(flat.grossWins, 0.303);
  assert.equal(flat.profitFactor, 1);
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

test('manual entries retain their order across a repeated local hour', (t) => {
  const previous = process.env.TZ;
  t.after(() => {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  });
  process.env.TZ = 'America/New_York';
  const early = new Date('2026-11-01T05:55:00Z');
  const late = new Date('2026-11-01T06:05:00Z');
  const base = { accountId: 'a', symbol: 'ES', qty: 1, fees: 0, notes: '', side: '' } as const;
  const result = computeMetrics({ ...account, ddType: 'Trailing' }, [
    { ...base, id: '2', ...manualDateTime('2026-11-01', late), pnl: -2000 },
    { ...base, id: '1', ...manualDateTime(null, early), pnl: 1500 },
  ]);
  assert.equal(result.peakBalance, 51500);
  assert.equal(result.ddBreached, true);
  assert.deepEqual(manualDateTime('2026-07-01', late), { date: '2026-07-01', time: '01:05:00' });
});
