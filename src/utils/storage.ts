import { PROP_FIRM_PRESETS } from '../data/presets';
import type { Account, JournalState, LegacyPfdJournal, Trade, TradeSide } from '../types';

const STORAGE_KEY = 'pfj-journal-v2';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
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

export function getInitialState(): JournalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as JournalState;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
        return {
          version: 2,
          activeAccountId: parsed.activeAccountId || parsed.accounts[0].id,
          accounts: parsed.accounts,
          trades: Array.isArray(parsed.trades) ? parsed.trades : [],
        };
      }
    }
  } catch {
    // ignore corrupt storage
  }

  const defaultAcct = createAccountFromPreset('tradeify-50k');
  return {
    version: 2,
    activeAccountId: defaultAcct.id,
    accounts: [defaultAcct],
    trades: [],
  };
}

export function saveState(state: JournalState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota error
  }
}

export function createSampleTrades(accountId: string): Trade[] {
  const today = new Date();
  const dayOffset = (d: number) => {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - d);
    return dt.toISOString().slice(0, 10);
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

function normalizeLegacySide(s: string | undefined): TradeSide {
  if (!s) return '';
  const v = s.toLowerCase();
  if (v === 'long' || v === 'buy' || v === 'b') return 'Long';
  if (v === 'short' || v === 'sell' || v === 's') return 'Short';
  return '';
}

export function importBackupJson(rawText: string): JournalState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;

  // Native v2 format
  if (obj.version === 2 && Array.isArray(obj.accounts) && Array.isArray(obj.trades)) {
    const accounts = obj.accounts as Account[];
    if (accounts.length === 0) return null;
    return {
      version: 2,
      activeAccountId: (typeof obj.activeAccountId === 'string' && obj.activeAccountId) || accounts[0].id,
      accounts,
      trades: obj.trades as Trade[],
    };
  }

  // Legacy pfd-journal-v1 format
  if (obj.version === 1 || Array.isArray(obj.accounts) || Array.isArray(obj.trades)) {
    const legacy = obj as unknown as LegacyPfdJournal;
    const rawAccounts = Array.isArray(legacy.accounts) ? legacy.accounts : [];
    const rawTrades = Array.isArray(legacy.trades) ? legacy.trades : [];

    const mappedAccounts: Account[] = rawAccounts.map((a, idx) => ({
      id: a.id || uid(`legacy_acct_${idx}`),
      name: a.name || a.short || `Imported Account ${idx + 1}`,
      firmId: a.firmId || 'custom',
      planId: a.planId || 'custom',
      stage: a.stage === 'funded' ? 'funded' : 'eval',
      startBalance: Number(a.start) || 50000,
      target: Number(a.target) || 3000,
      ddType: String(a.ddType || '').toLowerCase().includes('trail') ? 'Trailing' : 'EOD',
      ddLimit: Number(a.ddLimit) || 2000,
      consThr: Number(a.consThr) || 0,
      payoutThreshold: Number(a.threshold) || Number(a.payout?.threshold) || Number(a.target) || 3000,
      lockOffset: Number(a.lock) || 0,
      createdAt: new Date().toISOString(),
    }));

    if (mappedAccounts.length === 0) {
      mappedAccounts.push(createAccountFromPreset('custom', 'Imported pfd-journal-v1'));
    }

    const validAccountIds = new Set(mappedAccounts.map((a) => a.id));
    const fallbackAcctId = mappedAccounts[0].id;

    const mappedTrades: Trade[] = rawTrades.map((tr, idx) => ({
      id: tr.id || uid(`legacy_tr_${idx}`),
      accountId: tr.acct && validAccountIds.has(tr.acct) ? tr.acct : fallbackAcctId,
      date: tr.date || new Date().toISOString().slice(0, 10),
      time: tr.time || undefined,
      symbol: (tr.symbol || tr.contract || 'MNQ').toUpperCase(),
      side: normalizeLegacySide(tr.side),
      qty: Number(tr.qty) || 1,
      pnl: Number(tr.pnl) || 0,
      fees: Number(tr.fees ?? tr.fee) || 0,
      notes: tr.notes || tr.note || (Array.isArray(tr.tags) ? tr.tags.join(', ') : ''),
      source: 'legacy',
    }));

    return {
      version: 2,
      activeAccountId: mappedAccounts[0].id,
      accounts: mappedAccounts,
      trades: mappedTrades,
    };
  }

  return null;
}
