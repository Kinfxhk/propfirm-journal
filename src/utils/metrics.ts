import type { Account, Trade } from '../types';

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

export function computeMetrics(account: Account, trades: Trade[]): RiskMetrics {
  const sorted = [...trades].sort((a, b) => {
    const dc = a.date.localeCompare(b.date);
    if (dc !== 0) return dc;
    return (a.time || '').localeCompare(b.time || '');
  });

  const dailyPnl: Record<string, { pnl: number; count: number }> = {};
  let running = account.startBalance;
  let intradayPeak = account.startBalance;
  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  let grossWins = 0;
  let grossLosses = 0;

  const lockCap = account.startBalance + (account.lockOffset || 0);

  const equityCurve: EquityPoint[] = [
    {
      index: 0,
      label: 'Start',
      balance: account.startBalance,
      pnl: 0,
      floor: account.startBalance - account.ddLimit,
    },
  ];

  // For EOD drawdown, we track end-of-day peaks
  let eodPeak = account.startBalance;
  let currentDay = sorted[0]?.date || '';

  sorted.forEach((tr, idx) => {
    if (tr.date !== currentDay) {
      if (running > eodPeak) eodPeak = running;
      currentDay = tr.date;
    }

    running += tr.pnl;
    if (running > intradayPeak) intradayPeak = running;

    if (!dailyPnl[tr.date]) dailyPnl[tr.date] = { pnl: 0, count: 0 };
    dailyPnl[tr.date].pnl += tr.pnl;
    dailyPnl[tr.date].count += 1;

    if (tr.pnl > 0) {
      wins++;
      grossWins += tr.pnl;
    } else if (tr.pnl < 0) {
      losses++;
      grossLosses += Math.abs(tr.pnl);
    } else {
      breakeven++;
    }

    const activePeakForPoint =
      account.ddType === 'Trailing' ? intradayPeak : Math.max(eodPeak, account.startBalance);
    const rawFloor = activePeakForPoint - account.ddLimit;
    const cappedFloor =
      account.lockOffset != null && activePeakForPoint - account.ddLimit > lockCap
        ? lockCap
        : rawFloor;

    equityCurve.push({
      index: idx + 1,
      label: `${tr.date} ${tr.symbol}`,
      balance: running,
      pnl: tr.pnl,
      floor: cappedFloor,
    });
  });

  // Final EOD peak update after last day closes
  if (running > eodPeak) eodPeak = running;

  const effectivePeak = account.ddType === 'Trailing' ? intradayPeak : eodPeak;
  const rawFloor = effectivePeak - account.ddLimit;
  const ddFloor = rawFloor > lockCap ? lockCap : rawFloor;
  const distanceToDrawdown = running - ddFloor;
  const ddBufferPct =
    account.ddLimit > 0
      ? Math.max(0, Math.min(100, (distanceToDrawdown / account.ddLimit) * 100))
      : 100;
  const ddBreached = distanceToDrawdown <= 0;

  const netPnl = running - account.startBalance;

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
    netPnl > 0 && largestWinningDay > 0 ? Math.min(100, (largestWinningDay / netPnl) * 100) : 0;
  const consistencyPass =
    account.consThr <= 0 || netPnl <= 0 || consistencyPct <= account.consThr;

  // Payout threshold progress
  const payoutTarget = account.payoutThreshold > 0 ? account.payoutThreshold : account.target;
  const payoutProgressPct =
    payoutTarget > 0 ? Math.max(0, Math.min(100, (netPnl / payoutTarget) * 100)) : 0;
  const payoutRemaining = Math.max(0, payoutTarget - netPnl);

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
    peakBalance: effectivePeak,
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
