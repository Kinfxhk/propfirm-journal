import type { Trade } from '../types.ts';

// Use integer cents, increasing precision for fractional fees. Only scale
// amounts that round-trip exactly so importing a trade never rounds it away.
function moneyUnits(a: number, b: number) {
  for (let scale = 100; scale <= Number.MAX_SAFE_INTEGER; scale *= 10) {
    const x = Math.round(a * scale);
    const y = Math.round(b * scale);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) break;
    if (x / scale === a && y / scale === b) return [x, y, scale];
  }
  return [a, b, 1];
}

export function addMoney(a: number, b: number) {
  const [x, y, scale] = moneyUnits(a, b);
  return Number.isSafeInteger(x + y) ? (x + y) / scale : a + b;
}

export function moneyPercent(amount: number, total: number) {
  const [x, y] = moneyUnits(amount, total);
  return Number.isSafeInteger(x * 100) ? (x * 100) / y : (amount / total) * 100;
}

export function totalPnl(trades: Pick<Trade, 'pnl'>[]) {
  return trades.reduce((sum, trade) => addMoney(sum, trade.pnl), 0);
}
