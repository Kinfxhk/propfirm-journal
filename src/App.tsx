import { useEffect, useMemo, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { BackupModal } from './components/BackupModal';
import { Charts } from './components/Charts';
import { CsvImportModal } from './components/CsvImportModal';
import { Header } from './components/Header';
import { QuickEntry } from './components/QuickEntry';
import { RiskDashboard } from './components/RiskDashboard';
import { TradeTable } from './components/TradeTable';
import type { Account, JournalState, Lang, ThemeMode, Trade } from './types';
import { computeMetrics } from './utils/metrics';
import {
  createSampleTrades,
  getInitialState,
  saveState,
  uid,
} from './utils/storage';

const THEME_KEY = 'pfj-color-scheme';
const LANG_KEY = 'pfj-lang';

function readInitialTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    // ignore
  }
  return 'system';
}

function readInitialLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === 'en' || v === 'zh') return v;
  } catch {
    // ignore
  }
  return 'zh';
}

export function App() {
  const [state, setState] = useState<JournalState>(() => getInitialState());
  const [lang, setLang] = useState<Lang>(() => readInitialLang());
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());

  const [acctModal, setAcctModal] = useState<{ open: boolean; mode: 'create' | 'edit' }>({
    open: false,
    mode: 'create',
  });
  const [csvOpen, setCsvOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

  // Persist state
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Sync language
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Sync color-scheme meta & localStorage
  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', theme === 'system' ? 'light dark' : theme);
    }
    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const cycleTheme = () => {
    setTheme((prev) =>
      prev === 'system' ? 'dark' : prev === 'dark' ? 'light' : 'system'
    );
  };

  const activeAccount = useMemo(
    () =>
      state.accounts.find((a) => a.id === state.activeAccountId) ??
      state.accounts[0],
    [state.accounts, state.activeAccountId]
  );

  const accountTrades = useMemo(
    () => state.trades.filter((tr) => tr.accountId === activeAccount.id),
    [state.trades, activeAccount.id]
  );

  const metrics = useMemo(
    () => computeMetrics(activeAccount, accountTrades),
    [activeAccount, accountTrades]
  );

  const handleAddTrade = (tradeData: Omit<Trade, 'id'>) => {
    const newTrade: Trade = { ...tradeData, id: uid('tr') };
    setState((prev) => ({
      ...prev,
      trades: [newTrade, ...prev.trades],
    }));
  };

  const handleImportTrades = (items: Omit<Trade, 'id'>[]) => {
    const created: Trade[] = items.map((item) => ({ ...item, id: uid('tr') }));
    setState((prev) => ({
      ...prev,
      trades: [...created, ...prev.trades],
    }));
  };

  const handleDeleteTrade = (id: string) => {
    setState((prev) => ({
      ...prev,
      trades: prev.trades.filter((tr) => tr.id !== id),
    }));
  };

  const handleClearAccountTrades = () => {
    setState((prev) => ({
      ...prev,
      trades: prev.trades.filter((tr) => tr.accountId !== activeAccount.id),
    }));
  };

  const handleLoadSample = () => {
    const samples = createSampleTrades(activeAccount.id);
    setState((prev) => ({
      ...prev,
      trades: [...samples, ...prev.trades],
    }));
  };

  const handleSaveAccount = (acct: Account) => {
    setState((prev) => {
      const exists = prev.accounts.some((a) => a.id === acct.id);
      const nextAccounts = exists
        ? prev.accounts.map((a) => (a.id === acct.id ? acct : a))
        : [...prev.accounts, acct];
      return {
        ...prev,
        activeAccountId: acct.id,
        accounts: nextAccounts,
      };
    });
  };

  const handleDeleteAccount = (id: string) => {
    setState((prev) => {
      const remaining = prev.accounts.filter((a) => a.id !== id);
      if (remaining.length === 0) return prev;
      return {
        ...prev,
        activeAccountId:
          prev.activeAccountId === id ? remaining[0].id : prev.activeAccountId,
        accounts: remaining,
        trades: prev.trades.filter((tr) => tr.accountId !== id),
      };
    });
  };

  return (
    <div className="app-shell">
      <Header
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
        theme={theme}
        onCycleTheme={cycleTheme}
        accounts={state.accounts}
        activeAccountId={activeAccount.id}
        onSelectAccount={(id) => setState((prev) => ({ ...prev, activeAccountId: id }))}
        onNewAccount={() => setAcctModal({ open: true, mode: 'create' })}
        onEditAccount={() => setAcctModal({ open: true, mode: 'edit' })}
        onOpenCsv={() => setCsvOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
      />

      <main className="app-main">
        <RiskDashboard lang={lang} account={activeAccount} metrics={metrics} />
        <QuickEntry
          lang={lang}
          accountId={activeAccount.id}
          onAddTrade={handleAddTrade}
        />
        <Charts lang={lang} metrics={metrics} />
        <TradeTable
          lang={lang}
          trades={accountTrades}
          onDeleteTrade={handleDeleteTrade}
          onClearAccountTrades={handleClearAccountTrades}
          onLoadSample={handleLoadSample}
        />
      </main>

      <footer className="app-footer">
        <span className="mono">
          PropFirm Journal · MIT License ·{' '}
          <a
            href="https://github.com/Kinfxhk/propfirm-journal"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </span>
      </footer>

      <AccountModal
        lang={lang}
        open={acctModal.open}
        mode={acctModal.mode}
        account={acctModal.mode === 'edit' ? activeAccount : null}
        canDelete={state.accounts.length > 1}
        onClose={() => setAcctModal((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveAccount}
        onDelete={handleDeleteAccount}
      />

      <CsvImportModal
        lang={lang}
        open={csvOpen}
        accountId={activeAccount.id}
        onClose={() => setCsvOpen(false)}
        onImport={handleImportTrades}
      />

      <BackupModal
        lang={lang}
        open={backupOpen}
        state={state}
        onClose={() => setBackupOpen(false)}
        onRestore={(next) => setState(next)}
      />
    </div>
  );
}

export default App;
