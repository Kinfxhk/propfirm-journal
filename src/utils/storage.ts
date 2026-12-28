import { localDateTime, parseTimestamp, validDate, validTime } from './dates.ts';
import { PROP_FIRM_PRESETS } from '../data/presets.ts';
import type { Account, JournalState, Trade, TradeSide } from '../types.ts';

const STORAGE_KEY = 'pfj-journal-v2';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export function createAccountFromPreset(presetId: string, customName?: string): Account {
  const preset = PROP_FIRM_PRESETS.find((p) => p.id === presetId) ?? PROP_FIRM_PRESETS[0];
  return {
    id: uid('acct'),
    name: customName?.trim() || preset.planName,
    firmId: preset.firmId,
    planId: preset.id,
    stage: 'eval',
    startBalance: preset.size,
    target: preset.target,
    ddType: preset.ddType,
    ddLimit: preset.ddLimit,
    consThr: preset.consThr,
    payoutThreshold: preset.payoutThreshold,
    lockOffset: preset.lockOffset ?? 0,
    createdAt: new Date().toISOString(),
  };
}

export function freshState(): JournalState {
  const account = createAccountFromPreset('tradeify-50k');
  return { version: 2, activeAccountId: account.id, accounts: [account], trades: [] };
}

type Backup =
  | { status: 'ok'; state: JournalState; format: 'v2' | 'v1' | 'legacy' }
  | { status: 'corrupt' | 'unsupported_version'; raw: string };

export type LoadResult = Backup | { status: 'empty'; state: JournalState } | { status: 'storage_error' };

export function getInitialState(storage?: Pick<Storage, 'getItem'>): LoadResult {
  let raw;
  try {
    raw = (storage ?? localStorage).getItem(STORAGE_KEY);
  } catch {
    return { status: 'storage_error' };
  }
  return raw === null ? { status: 'empty', state: freshState() } : parseBackup(raw);
}

export function saveState(state: JournalState, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    (storage ?? localStorage).setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function withoutTrade(trades: Trade[], accountId: string, id: string) {
  return trades.filter(tr => tr.accountId !== accountId || tr.id !== id);
}

export function createSampleTrades(accountId: string): Trade[] {
  const today = new Date();
  const dayOffset = (d: number) => {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - d);
    return localDateTime(dt).date;
  };

  return [
    { id: uid('tr'), accountId, date: dayOffset(12), time: '09:42', symbol: 'MNQ', side: 'Long', qty: 3, pnl: 420, fees: 4.8, notes: 'NY Open ORB breakout', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(11), time: '10:15', symbol: 'MNQ', side: 'Short', qty: 2, pnl: -185, fees: 3.2, notes: 'Stopped on liquidity sweep', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(10), time: '09:55', symbol: 'MES', side: 'Long', qty: 4, pnl: 310, fees: 6.4, notes: 'VWAP reclaim', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(8), time: '14:10', symbol: 'MNQ', side: 'Long', qty: 3, pnl: 540, fees: 4.8, notes: 'Afternoon trend continuation', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(7), time: '10:05', symbol: 'MGC', side: 'Short', qty: 2, pnl: -140, fees: 3.6, notes: 'Choppy session exit early', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(5), time: '09:38', symbol: 'MNQ', side: 'Long', qty: 3, pnl: 485, fees: 4.8, notes: 'Clean PDH break & retest', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(3), time: '11:20', symbol: 'MES', side: 'Short', qty: 3, pnl: 260, fees: 4.8, notes: 'Failed rally short', source: 'manual' },
    { id: uid('tr'), accountId, date: dayOffset(1), time: '09:48', symbol: 'MNQ', side: 'Long', qty: 2, pnl: 390, fees: 3.2, notes: 'Pre-market high hold', source: 'manual' },
  ];
}

const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nonNegative = (v: unknown) => number(v) && v >= 0;

function validAccount(a: unknown): a is Account {
  return record(a) && text(a.id) && text(a.name) && text(a.firmId) && text(a.planId) &&
    (a.stage === 'eval' || a.stage === 'funded') && (a.ddType === 'EOD' || a.ddType === 'Trailing') &&
    number(a.startBalance) && a.startBalance > 0 && number(a.ddLimit) && a.ddLimit > 0 &&
    nonNegative(a.target) && nonNegative(a.payoutThreshold) && number(a.lockOffset) &&
    number(a.consThr) && a.consThr >= 0 && a.consThr <= 100 &&
    text(a.createdAt) && validDate(a.createdAt.slice(0, 10)) && !!parseTimestamp(a.createdAt);
}

function validTrade(tr: unknown): tr is Trade {
  return record(tr) && text(tr.id) && text(tr.accountId) && text(tr.symbol) &&
    validDate(tr.date) && (tr.time === undefined || validTime(tr.time)) &&
    number(tr.qty) && tr.qty > 0 && number(tr.pnl) && number(tr.fees) &&
    typeof tr.notes === 'string' && (tr.side === '' || tr.side === 'Long' || tr.side === 'Short') &&
    (tr.source === undefined || (text(tr.source) &&
      ['manual', 'tradovate', 'projectx', 'rithm', 'vest', 'csv', 'legacy'].includes(tr.source)));
}

function validJournal(data: unknown): data is JournalState {
  if (!record(data) || data.version !== 2 || !Array.isArray(data.accounts) ||
      !Array.isArray(data.trades) || !text(data.activeAccountId)) return false;
  const accounts = new Set<string>();
  for (const account of data.accounts) {
    if (!validAccount(account) || accounts.has(account.id)) return false;
    accounts.add(account.id);
  }
  if (!accounts.has(data.activeAccountId)) return false;
  const trades = new Set<string>();
  for (const trade of data.trades) {
    if (!validTrade(trade) || !accounts.has(trade.accountId) || trades.has(trade.id)) return false;
    trades.add(trade.id);
  }
  return true;
}

function legacySide(side: unknown): TradeSide | null {
  if (side === undefined || side === '') return '';
  if (!text(side)) return null;
  if (/^(long|buy|b)$/i.test(side)) return 'Long';
  if (/^(short|sell|s)$/i.test(side)) return 'Short';
  return null;
}

// Require legacy field names even when version is absent. Validate the complete
// converted journal again before exposing it to either storage or the preview.
function migrateLegacy(data: Record<string, unknown>): JournalState | null {
  if (!Array.isArray(data.accounts) || !data.accounts.length || !Array.isArray(data.trades)) return null;
  const accounts: Account[] = [];
  for (const a of data.accounts) {
    if (!record(a) || !text(a.id) || !number(a.start) || 'startBalance' in a) return null;
    if (['target', 'ddLimit', 'consThr', 'threshold', 'lock'].some(key => key in a && !number(a[key]))) return null;
    if (a.ddType !== undefined && (!text(a.ddType) || !/^(eod|trailing)$/i.test(a.ddType))) return null;
    if (a.stage !== undefined && a.stage !== 'eval' && a.stage !== 'funded') return null;
    if (a.payout != null && !record(a.payout)) return null;
    if (a.payout && 'threshold' in a.payout && !number(a.payout.threshold)) return null;
    const account = {
      id: a.id, name: a.name ?? a.short ?? a.id, firmId: a.firmId ?? 'custom',
      planId: a.planId ?? 'custom', stage: a.stage ?? 'eval', startBalance: a.start,
      target: a.target ?? 3000, ddType: a.ddType?.toLowerCase() === 'trailing' ? 'Trailing' : 'EOD',
      ddLimit: a.ddLimit ?? 2000, consThr: a.consThr ?? 0, lockOffset: a.lock ?? 0,
      payoutThreshold: a.threshold ?? a.payout?.threshold ?? a.target ?? 3000,
      createdAt: new Date().toISOString(),
    };
    if (!validAccount(account)) return null;
    accounts.push(account);
  }
  const trades: Trade[] = [];
  for (const tr of data.trades) {
    if (!record(tr) || !text(tr.acct) || 'accountId' in tr) return null;
    if (['qty', 'fees', 'fee'].some(key => key in tr && !number(tr[key]))) return null;
    if ('id' in tr && !text(tr.id)) return null;
    if ('time' in tr && tr.time !== '' && !validTime(tr.time)) return null;
    const symbol = tr.symbol ?? tr.contract;
    const side = legacySide(tr.side);
    if (!text(symbol) || side === null || !validDate(tr.date) || !number(tr.pnl) ||
        (tr.tags !== undefined && (!Array.isArray(tr.tags) || !tr.tags.every(text)))) return null;
    const trade = {
      id: tr.id ?? uid('legacy_tr'), accountId: tr.acct, date: tr.date,
      ...(tr.time ? { time: tr.time } : {}), symbol: symbol.toUpperCase(), side,
      qty: tr.qty ?? 1, pnl: tr.pnl, fees: tr.fees ?? tr.fee ?? 0,
      notes: tr.notes ?? tr.note ?? tr.tags?.join(', ') ?? '', source: 'legacy',
    };
    if (!validTrade(trade)) return null;
    trades.push(trade);
  }
  const activeAccountId = data.activeAccountId === undefined ? accounts[0].id : data.activeAccountId;
  const state = { version: 2, activeAccountId, accounts, trades };
  return validJournal(state) ? state : null;
}

export function parseBackup(raw: string): Backup {
  const corrupt = { status: 'corrupt', raw } as const;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return corrupt;
  }
  if (!record(data)) return corrupt;
  if (data.version === 2) {
    return validJournal(data) ? { status: 'ok', state: data, format: 'v2' } : corrupt;
  }
  if ('version' in data && data.version !== 1) return { status: 'unsupported_version', raw };
  const state = migrateLegacy(data);
  return state ? { status: 'ok', state, format: data.version === 1 ? 'v1' : 'legacy' } : corrupt;
}

export function importBackupJson(raw: string): JournalState | null {
  const result = parseBackup(raw);
  return result.status === 'ok' ? result.state : null;
}
