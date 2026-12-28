export type Lang = 'zh' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';
export type DrawdownType = 'EOD' | 'Trailing';
export type TradeSide = 'Long' | 'Short' | '';

export interface PropFirmPreset {
  id: string;
  firmId: string;
  firmName: string;
  planName: string;
  size: number;
  target: number;
  ddType: DrawdownType;
  ddLimit: number;
  /** Consistency threshold in %, e.g. 20 means max 20% in a single day; 0 = none */
  consThr: number;
  /** Profit threshold required before first payout (defaults to target if not separate) */
  payoutThreshold: number;
  /** Balance above start where trailing/EOD drawdown locks (0 = locks at start balance) */
  lockOffset?: number;
}

export interface Account {
  id: string;
  name: string;
  firmId: string;
  planId: string;
  stage: 'eval' | 'funded';
  startBalance: number;
  target: number;
  ddType: DrawdownType;
  ddLimit: number;
  consThr: number;
  payoutThreshold: number;
  lockOffset: number;
  createdAt: string;
}

export interface Trade {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  time?: string; // Local HH:mm, optionally with seconds, fraction and UTC offset
  symbol: string;
  side: TradeSide;
  qty: number;
  pnl: number; // Net PnL (after fees if user entered net, or gross - fees)
  fees: number;
  notes: string;
  source?: 'manual' | 'tradovate' | 'projectx' | 'rithm' | 'vest' | 'csv' | 'legacy';
}

export interface JournalState {
  version: 2;
  activeAccountId: string;
  accounts: Account[];
  trades: Trade[];
}

export interface LegacyPfdJournal {
  version: number;
  meta?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  accounts?: Array<{
    id?: string;
    firmId?: string;
    planId?: string;
    name?: string;
    short?: string;
    stage?: string;
    start?: number;
    balance?: number;
    target?: number;
    ddType?: string;
    ddLimit?: number;
    threshold?: number;
    lock?: number;
    consThr?: number;
    payout?: { threshold?: number; split?: number } | null;
  }>;
  trades?: Array<{
    id?: string;
    date?: string;
    time?: string;
    symbol?: string;
    contract?: string;
    side?: string;
    qty?: number;
    pnl?: number;
    fee?: number;
    fees?: number;
    notes?: string;
    note?: string;
    tags?: string[];
    acct?: string;
  }>;
  costs?: unknown[];
  payouts?: unknown[];
}
