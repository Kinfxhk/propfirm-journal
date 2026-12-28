import { Database, Globe, Monitor, Moon, Plus, Settings2, Sun, Upload } from 'lucide-react';
import { t } from '../i18n';
import type { Account, Lang, ThemeMode } from '../types';

interface HeaderProps {
  lang: Lang;
  onToggleLang: () => void;
  theme: ThemeMode;
  onCycleTheme: () => void;
  accounts: Account[];
  activeAccountId: string;
  onSelectAccount: (id: string) => void;
  onNewAccount: () => void;
  onEditAccount: () => void;
  onOpenCsv: () => void;
  onOpenBackup: () => void;
}

export function Header({
  lang,
  onToggleLang,
  theme,
  onCycleTheme,
  accounts,
  activeAccountId,
  onSelectAccount,
  onNewAccount,
  onEditAccount,
  onOpenCsv,
  onOpenBackup,
}: HeaderProps) {
  const themeIcon =
    theme === 'light' ? <Sun size={15} /> : theme === 'dark' ? <Moon size={15} /> : <Monitor size={15} />;
  const themeLabel =
    theme === 'light'
      ? t(lang, 'themeLight')
      : theme === 'dark'
        ? t(lang, 'themeDark')
        : t(lang, 'themeSystem');

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            PF
          </div>
          <div>
            <div className="brand-title-row">
              <h1 className="brand-title">{t(lang, 'appTitle')}</h1>
              <span className="brand-badge">{t(lang, 'localOnly')}</span>
            </div>
            <p className="brand-sub">{t(lang, 'appSubtitle')}</p>
          </div>
        </div>

        <div className="header-controls">
          <div className="account-switcher">
            <label htmlFor="acct-select" className="sr-only">
              {t(lang, 'account')}
            </label>
            <select
              id="acct-select"
              className="select-control"
              value={activeAccountId}
              title={accounts.find(a => a.id === activeAccountId)?.name}
              onChange={(e) => onSelectAccount(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.ddType})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="icon-btn"
              onClick={onEditAccount}
              title={t(lang, 'editAccount')}
              aria-label={t(lang, 'editAccount')}
            >
              <Settings2 size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onNewAccount}
              title={t(lang, 'newAccount')}
              aria-label={t(lang, 'newAccount')}
            >
              <Plus size={15} />
            </button>
          </div>

          <div className="action-group">
            <button type="button" className="btn btn-secondary" onClick={onOpenCsv}>
              <Upload size={14} />
              <span>{t(lang, 'importCsv')}</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={onOpenBackup} aria-label={t(lang, 'backupRestore')}>
              <Database size={14} />
              <span className="hide-sm">{t(lang, 'backupRestore')}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onCycleTheme}
              title={themeLabel}
              aria-label={themeLabel}
            >
              {themeIcon}
              <span className="hide-sm">{themeLabel}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost mono"
              onClick={onToggleLang}
              aria-label="Toggle language"
            >
              <Globe size={14} />
              <span>{lang === 'zh' ? 'EN' : '繁'}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
