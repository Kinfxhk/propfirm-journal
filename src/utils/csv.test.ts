/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBrokerCsv } from './csv.ts';

test('Vest takes priority over commission, keeps fractional BTC and converts offset to local time', () => {
  const stamp = '2026-12-28T00:10:07+08:00';
  const result = parseBrokerCsv('Market,RealizedPnL,Commission,Qty,Timestamp\nBTC,100,5,0.01,' + stamp);
  assert.equal(result.format, 'vest');
  const [trade] = result.trades;
  assert.deepEqual([trade.qty, trade.pnl, trade.fees], [0.01, 100, 5]);
  assert.equal(trade.time?.slice(0, 8), new Date(stamp).toTimeString().slice(0, 8));
  assert.equal(trade.date, new Date(stamp).getDate() === 28 ? '2026-12-28' : '2026-12-27');
});

test('Tradovate uses the later leg including overnight shorts, rejects lone entry legs', () => {
  const result = parseBrokerCsv(`Symbol,Sold Timestamp,Bought Timestamp,P&L
MNQ,12/20/2026 11:59 PM,12/21/2026 12:00:01 AM,50
MNQ,12/20/2026 1:30 PM,12/20/2026 11:59 AM,20
MNQ,,12/21/2026 10:00,30`);
  assert.equal(result.format, 'tradovate');
  assert.deepEqual(result.trades.map(t => [t.date, t.time]), [
    ['2026-12-21', '00:00:01'], ['2026-12-20', '13:30'],
  ]);
  assert.equal(result.skipped[0].line, 4);
});

test('ProjectX uses the exit with seconds and discards open rows', () => {
  const result = parseBrokerCsv(`ContractName,EnteredAt,ExitedAt,PnL
ES,2026-12-01,12/02/2026 1:30:05 PM,10
ES,2026-12-01,,0`);
  assert.equal(result.format, 'projectx');
  assert.deepEqual(result.trades.map(t => [t.date, t.time]), [['2026-12-02', '13:30:05']]);
  assert.equal(result.skipped.length, 1);
});

test('Rithm fills require closed PnL, explicit zero is a trade', () => {
  const fills = parseBrokerCsv('Symbol,Fill Time,Commission\nES,2026-12-01,5');
  assert.equal(fills.format, 'rithm');
  assert.equal(fills.trades.length, 0);
  assert.deepEqual(fills.skipped, [{ line: 2, reason: 'missingPnl' }]);
  const closed = parseBrokerCsv('Symbol,Fill Time,Closed P/L\nES,2026-12-01,0');
  assert.equal(closed.trades[0].pnl, 0);
});

test('quoted amounts, doubled quotes, multiline notes and physical line numbers', () => {
  const result = parseBrokerCsv(`Date,Symbol,PnL,Notes
2026-12-01,ES,"($1,200.50)","a ""quote""
next"

2026-12-01
2026-12-01,ES,10,"never closed`);
  assert.equal(result.format, 'generic');
  assert.equal(result.trades[0].pnl, -1200.5);
  assert.equal(result.trades[0].notes, 'a "quote"\nnext');
  assert.deepEqual(result.skipped, [{ line: 5, reason: 'rowWidth' }, { line: 6, reason: 'unclosedQuote' }]);
});

test('currency prefixes parse without FX conversion, malformed rows never become zero trades', () => {
  const result = parseBrokerCsv(`Date,Symbol,PnL,Qty
2026-01-01,ES,HK$50,1
2026-01-01,ES,US$60,1
2026-01-01,ES,€70,1
2026-01-01,ES,£80,1
2026-01-01,ES,XYZ90,1
2026-02-31,ES,50,1
2026-01-01,ES,100,0
2026-01-01,ES,100,-1
2026-01-01 25:10,ES,100,1
2026-01-01T09:00+28:00,ES,100,1
2026-01-01,,10,1
,ES,1,1
2026-01-01,ES,,1
2026-01-01,ES,1,1,2`);
  assert.deepEqual(result.trades.map(t => t.pnl), [50, 60, 70, 80]);
  assert.deepEqual(result.skipped.map(s => s.line), [6,7,8,9,10,11,12,13,14,15]);
});

test('only explicit gross deducts a fee, net wins, ambiguous fees are reported', () => {
  const row = (header: string, values: string) =>
    parseBrokerCsv('Date,Symbol,' + header + '\n2026-01-01,ES,' + values);
  assert.equal(row('Gross PnL,Commission', '100,5').trades[0].pnl, 95);
  assert.equal(row('Net PnL,Commission', '100,5').trades[0].pnl, 100);
  assert.equal(row('Gross PnL,Net PnL,Commission', '150,100,5').trades[0].pnl, 100);
  assert.deepEqual([row('Gross PnL,Commission', '100,').trades[0].pnl, row('Gross PnL,Commission', '100,').trades[0].fees], [100, 0]);
  assert.deepEqual([row('Net PnL,Commission', '100,   ').trades[0].pnl, row('Net PnL,Commission', '100,   ').trades[0].fees], [100, 0]);
  assert.deepEqual([row('PnL,Commission', '100,').trades[0].pnl, row('PnL,Commission', '100,').trades[0].fees], [100, 0]);
  for (const r of [row('PnL,Commission', '100,5'), row('Net PnL,Fees,Commission', '100,2,3'),
    row('Gross PnL,Fees', '100,bad'), row('UnrealizedPnL', '100')]) {
    assert.equal(r.trades.length, 0);
    assert.equal(r.skipped.length, 1);
  }
});

test('duplicate warnings cover this paste and existing trades without dropping fills', () => {
  const text = 'Date,Symbol,PnL\n2026-12-01,ES,75\n2026-12-01,ES,75\n2026-12-01,NQ,75';
  const result = parseBrokerCsv(text);
  assert.equal(result.trades.length, 3);
  assert.deepEqual(result.duplicates, [3]);
  assert.deepEqual(parseBrokerCsv(text, [result.trades[0]]).duplicates, [2, 3]);
});

test('gross minus fees matches an equivalent net trade even for fractional cents', () => {
  const existing = parseBrokerCsv('Date,Symbol,Net PnL,Fees\n2026-01-01,ES,0.1,0.2').trades;
  const result = parseBrokerCsv(`Date,Symbol,Gross PnL,Fees
2026-01-01,ES,0.3,0.2
2026-01-01,ES,0.3,0.201`, existing);
  assert.deepEqual(result.trades.map(t => t.pnl), [0.1, 0.099]);
  assert.deepEqual(result.duplicates, [2]);
});

test('reimporting gross fills recognizes the old fee subtraction without rounding nearby net amounts', () => {
  const csv = `Date,Symbol,Gross PnL,Fees
2026-01-01,ES,0.3,0.2
2026-01-01,NQ,0.3,0.201`;
  const [es, nq] = parseBrokerCsv(csv).trades;
  const existing = [{ ...es, pnl: 0.3 - 0.2 }, { ...nq, pnl: 0.3 - 0.201 }];
  const result = parseBrokerCsv(csv, existing);
  assert.deepEqual(result.duplicates, [2, 3]);
  assert.deepEqual(result.trades.map(t => t.pnl), [0.1, 0.099]);
  assert.deepEqual(parseBrokerCsv(csv, [{ ...es, pnl: 0.10000000000000002 }]).duplicates, []);
});

test('duplicate warnings recognize a saved instant after a change of time zone', (t) => {
  const previous = process.env.TZ;
  t.after(() => {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  });
  const csv = 'Date,Time,Symbol,PnL\n2026-01-05,10:30:00.123456789Z,ES,75\n2026-01-05,20:30Z,ES,75';
  process.env.TZ = 'Asia/Hong_Kong';
  const saved = parseBrokerCsv(csv).trades;
  process.env.TZ = 'UTC';
  const result = parseBrokerCsv(csv + '\n2026-01-05,10:30:00.123456788Z,ES,75', saved);
  assert.notEqual(saved[0].time, result.trades[0].time);
  assert.notEqual(saved[1].date, result.trades[1].date);
  assert.deepEqual(result.duplicates, [2, 3]);
  assert.deepEqual(parseBrokerCsv(csv.replaceAll('Z', ''), saved).duplicates, [2, 3]);
});

test('duplicate warnings keep local spring gap times and repeated offset hours distinct', (t) => {
  const previous = process.env.TZ;
  t.after(() => {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  });
  process.env.TZ = 'America/New_York';
  const result = parseBrokerCsv(`Date,Time,Symbol,PnL
2026-03-08,02:30,ES,75
2026-03-08,03:30,ES,75
2026-03-08,2:30:00.000,ES,75
2026-11-01,01:30-04:00,ES,75
2026-11-01,01:30-05:00,ES,75
2026-11-01,06:30Z,ES,75`);
  assert.equal(result.trades.length, 6);
  assert.deepEqual(result.duplicates, [4, 7]);
});

test('duplicate warnings compare times at the same precision and preserve distinct fills', () => {
  const result = parseBrokerCsv(`Date,Time,Symbol,PnL
2026-01-01,09:30,ES,75
2026-01-01,09:30:00,ES,75
2026-01-01,09:30:00.000,ES,75
2026-01-01,09:30:00.000000001,ES,75
2026-01-01,,ES,75
2026-01-02,,ES,75`);
  assert.equal(result.trades.length, 6);
  assert.deepEqual(result.duplicates, [3, 4]);
});

test('local conversion cannot import a date outside the four-digit journal format', () => {
  const result = parseBrokerCsv(`Date,Symbol,PnL
9999-12-31T23:59:59-23:59,ES,10
9999-12-31,ES,20`);
  assert.deepEqual(result.skipped, [{ line: 2, reason: 'invalidDate' }]);
  assert.deepEqual(result.trades.map(t => t.pnl), [20]);
});
