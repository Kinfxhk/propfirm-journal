import type { Account, Trade } from '../types.ts';
import { compareTrades, localDateTime } from './dates.ts';
import { addMoney, moneyPercent } from './money.ts';

export interface EquityPoint {
  index: number;
  label: string;
  balance: number;
  pnl: number;
  floor: number;
}

export interface RiskMetrics {
  currentBalance: number;
  netPnl: number;
  totalTrades: number;
  // Drawdown
  peakBalance: number;
  ddFloor: number;
  distanceToDrawdown: number;
  ddBufferPct: number; // 100% = full buffer, 0% = breached
  ddBreached: boolean;
  historicalBreach: boolean;
  projectedFloor: number | null;
  // Consistency
  largestWinningDay: number;
  largestWinningDayDate: string;
  totalPositiveProfit: number;
  consistencyPct: number;
  consistencyPass: boolean;
  // Payout
  payoutTarget: number;
  payoutProgressPct: number;
  payoutRemaining: number;
  // Stats
  wins: number;
  losses: number;
  breakeven: number;
  winRate: number;
  grossWins: number;
  grossLosses: number;
  profitFactor: number | null;
  avgWin: number;
  avgLoss: number;
  expectancy: number;
  // Series
  dailyPnl: Record<string, { pnl: number; count: number }>;
  equityCurve: EquityPoint[];
}

export function computeMetrics(account: Account, trades: Trade[], today = localDateTime().date): RiskMetrics {
  const sorted = [...trades].sort(compareTrades);
  const dailyPnl: Record<string, { pnl: number; count: number }> = {};
  let netPnl = 0;
  let running = account.startBalance;
  let peak = account.startBalance;
  let historicalBreach = false;
  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  let grossWins = 0;
  let grossLosses = 0;

  const lockCap = addMoney(account.startBalance, account.lockOffset || 0);

  const equityCurve: EquityPoint[] = [
    {
      index: 0,
      label: 'Start',
      balance: account.startBalance,
      pnl: 0,
      floor: addMoney(account.startBalance, -account.ddLimit),
    },
  ];

  const floorAt = (high: number) => Math.min(lockCap, addMoney(high, -account.ddLimit));
  sorted.forEach((tr, idx) => {
    netPnl = addMoney(netPnl, tr.pnl);
    running = addMoney(account.startBalance, netPnl);
    // Raise the EOD floor on the final recorded trade of a completed local day.
    const closed = tr.date < today && tr.date !== sorted[idx + 1]?.date;
    if (account.ddType === 'Trailing' || closed) peak = Math.max(peak, running);
    const floor = floorAt(peak);
    if (running <= floor) historicalBreach = true;

    if (!dailyPnl[tr.date]) dailyPnl[tr.date] = { pnl: 0, count: 0 };
    dailyPnl[tr.date].pnl = addMoney(dailyPnl[tr.date].pnl, tr.pnl);
    dailyPnl[tr.date].count += 1;

    if (tr.pnl > 0) {
      wins++;
      grossWins = addMoney(grossWins, tr.pnl);
    } else if (tr.pnl < 0) {
      losses++;
      grossLosses = addMoney(grossLosses, -tr.pnl);
    } else {
      breakeven++;
    }

    equityCurve.push({
      index: idx + 1,
      label: `${tr.date} ${tr.symbol}`,
      balance: running,
      pnl: tr.pnl,
      floor,
    });
  });

  const ddFloor = equityCurve.at(-1)!.floor;
  const projectedFloor = account.ddType === 'EOD' && sorted.at(-1)?.date === today
    ? floorAt(Math.max(peak, running)) : null;
  const distanceToDrawdown = addMoney(running, -ddFloor);
  const ddBufferPct =
    account.ddLimit > 0
      ? Math.max(0, Math.min(100, moneyPercent(distanceToDrawdown, account.ddLimit)))
      : 100;
  const ddBreached = distanceToDrawdown <= 0;

  // Consistency % = largest winning day / total net profit (when netPnl > 0)
  let largestWinningDay = 0;
  let largestWinningDayDate = '';
  for (const [date, info] of Object.entries(dailyPnl)) {
    if (info.pnl > largestWinningDay) {
      largestWinningDay = info.pnl;
      largestWinningDayDate = date;
    }
  }
  const consistencyPct =
    netPnl > 0 && largestWinningDay > 0 ? moneyPercent(largestWinningDay, netPnl) : 0;
  const consistencyPass =
    account.consThr > 0 && netPnl > 0 && consistencyPct <= account.consThr;

  // Payout threshold progress
  const payoutTarget = account.payoutThreshold > 0 ? account.payoutThreshold : account.target;
  const payoutProgressPct =
    payoutTarget > 0 ? Math.max(0, Math.min(100, moneyPercent(netPnl, payoutTarget))) : 0;
  const payoutRemaining = Math.max(0, addMoney(payoutTarget, -netPnl));

  const decisive = wins + losses;
  const winRate = decisive > 0 ? (wins / decisive) * 100 : 0;
  const profitFactor =
    grossLosses > 0 ? grossWins / grossLosses : grossWins > 0 ? Infinity : null;
  const avgWin = wins > 0 ? grossWins / wins : 0;
  const avgLoss = losses > 0 ? grossLosses / losses : 0;
  const expectancy = sorted.length > 0 ? netPnl / sorted.length : 0;

  return {
    currentBalance: running,
    netPnl,
    totalTrades: sorted.length,
    peakBalance: peak,
    historicalBreach,
    projectedFloor,
    ddFloor,
    distanceToDrawdown,
    ddBufferPct,
    ddBreached,
    largestWinningDay,
    largestWinningDayDate,
    totalPositiveProfit: netPnl,
    consistencyPct,
    consistencyPass,
    payoutTarget,
    payoutProgressPct,
    payoutRemaining,
    wins,
    losses,
    breakeven,
    winRate,
    grossWins,
    grossLosses,
    profitFactor,
    avgWin,
    avgLoss,
    expectancy,
    dailyPnl,
    equityCurve,
  };
}
