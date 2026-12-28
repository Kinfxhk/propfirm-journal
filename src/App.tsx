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
import { t } from './i18n';
import { downloadBackup, downloadJson } from './utils/download';
import { localDateTime } from './utils/dates';
import { computeMetrics } from './utils/metrics';
import {
  createSampleTrades,
  getInitialState,
  freshState,
  withoutTrade,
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
  const [load, setLoad] = useState(() => getInitialState());
  const [lang, setLang] = useState<Lang>(readInitialLang);
  const [resetFailed, setResetFailed] = useState(false);
  const toggleLang = () => {
    const next = lang === 'zh' ? 'en' : 'zh';
    setLang(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // Preferences remain available in memory.
    }
  };
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  }, [lang]);

  if ('state' in load) {
    return <Journal initial={load.state} lang={lang} onToggleLang={toggleLang} />;
  }

  const reset = () => {
    if (!window.confirm(t(lang, 'confirmReset'))) return;
    const state = freshState();
    if (saveState(state)) setLoad({ status: 'empty', state });
    else setResetFailed(true);
  };

  return (
    <main className="app-main">
      <h1>{t(lang, 'appTitle')}</h1>
      <section className="card recovery">
        <p role="alert">{t(lang, load.status)}</p>
        {resetFailed && <p role="alert">{t(lang, 'resetFailed')}</p>}
        <div className="action-row">
          {'raw' in load && (
            <button className="btn btn-primary" onClick={() => downloadJson(load.raw, 'journal-raw')}>
              {t(lang, 'downloadRaw')}
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => {
            setResetFailed(false);
            setLoad(getInitialState());
          }}>{t(lang, 'retry')}</button>
          <button className="btn btn-danger" onClick={reset}>{t(lang, 'reset')}</button>
          <button className="btn btn-ghost" onClick={toggleLang}>{lang === 'zh' ? 'EN' : '繁'}</button>
        </div>
      </section>
    </main>
  );
}

interface JournalProps {
  initial: JournalState;
  lang: Lang;
  onToggleLang: () => void;
}

function Journal({ initial, lang, onToggleLang }: JournalProps) {
  const [state, setJournal] = useState(initial);
  const [unsaved, setUnsaved] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [today, setToday] = useState(() => localDateTime().date);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDateTime().date), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist user edits only. Keep edits in memory on quota or access errors.
  const update = (change: (previous: JournalState) => JournalState) => {
    const next = change(state);
    setJournal(next);
    setUnsaved(!saveState(next));
  };

  // A failed replacement must leave even unsaved edits intact.
  const restore = (next: JournalState) => {
    if (!saveState(next)) return false;
    setJournal(next);
    setUnsaved(false);
    return true;
  };

  const [acctModal, setAcctModal] = useState<{ open: boolean; mode: 'create' | 'edit' }>({
    open: false,
    mode: 'create',
  });
  const [csvOpen, setCsvOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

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
    () => computeMetrics(activeAccount, accountTrades, today),
    [activeAccount, accountTrades, today]
  );

  const handleAddTrade = (tradeData: Omit<Trade, 'id'>) => {
    const newTrade: Trade = { ...tradeData, id: uid('tr') };
    update((prev) => ({
      ...prev,
      trades: [newTrade, ...prev.trades],
    }));
  };

  const handleImportTrades = (items: Omit<Trade, 'id'>[]) => {
    const created: Trade[] = items.map((item) => ({ ...item, id: uid('tr') }));
    update((prev) => ({
      ...prev,
      trades: [...created, ...prev.trades],
    }));
  };

  const handleDeleteTrade = (id: string) => {
    update((prev) => ({
      ...prev,
      trades: withoutTrade(prev.trades, activeAccount.id, id),
    }));
  };

  const handleClearAccountTrades = () => {
    update((prev) => ({
      ...prev,
      trades: prev.trades.filter((tr) => tr.accountId !== activeAccount.id),
    }));
  };

  const handleLoadSample = () => {
    const samples = createSampleTrades(activeAccount.id);
    update((prev) => ({
      ...prev,
      trades: [...samples, ...prev.trades],
    }));
  };

  const handleSaveAccount = (acct: Account) => {
    update((prev) => {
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
    update((prev) => {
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
        onToggleLang={onToggleLang}
        theme={theme}
        onCycleTheme={cycleTheme}
        accounts={state.accounts}
        activeAccountId={activeAccount.id}
        onSelectAccount={(id) => update((prev) => ({ ...prev, activeAccountId: id }))}
        onNewAccount={() => setAcctModal({ open: true, mode: 'create' })}
        onEditAccount={() => setAcctModal({ open: true, mode: 'edit' })}
        onOpenCsv={() => setCsvOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
      />

      <main className="app-main">
        {unsaved && (
          <section className="card recovery">
            <p role="alert">{t(lang, 'unsaved')}</p>
            <div className="action-row">
              <button className="btn btn-primary" onClick={() => downloadBackup(state)}>
                {t(lang, 'exportJson')}
              </button>
              <button className="btn btn-secondary" onClick={() => setUnsaved(!saveState(state))}>
                {t(lang, 'retry')}
              </button>
            </div>
          </section>
        )}
        <RiskDashboard lang={lang} account={activeAccount} metrics={metrics} />
        <QuickEntry
          today={today}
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

      {acctModal.open && <AccountModal
        lang={lang}
        mode={acctModal.mode}
        account={acctModal.mode === 'edit' ? activeAccount : null}
        canDelete={state.accounts.length > 1}
        onClose={() => setAcctModal((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveAccount}
        onDelete={handleDeleteAccount}
      />}

      {csvOpen && <CsvImportModal
        lang={lang}
        existing={accountTrades}
        accountId={activeAccount.id}
        onClose={() => setCsvOpen(false)}
        onImport={handleImportTrades}
      />}

      {backupOpen && <BackupModal
        lang={lang}
        state={state}
        onClose={() => setBackupOpen(false)}
        onRestore={restore}
      />}
    </div>
  );
}

export default App;
