import { ArrowUpDown, Search, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import type { Lang, Trade } from '../types';
import { compareTrades } from '../utils/dates';
import { fmtUsd } from '../utils/format';

interface TradeTableProps {
  lang: Lang;
  trades: Trade[];
  onDeleteTrade: (id: string) => void;
  onClearAccountTrades: () => void;
  onLoadSample: () => void;
}

export function TradeTable({
  lang,
  trades,
  onDeleteTrade,
  onClearAccountTrades,
  onLoadSample,
}: TradeTableProps) {
  const [query, setQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date' | 'pnl'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingClear, setPendingClear] = useState(false);

  const confirmDialogRef = useRef<HTMLDialogElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...trades]
      .filter((tr) => {
        if (sideFilter && tr.side !== sideFilter) return false;
        if (q) {
          const matchSym = tr.symbol.toLowerCase().includes(q);
          const matchNotes = tr.notes.toLowerCase().includes(q);
          if (!matchSym && !matchNotes) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp =
          sortBy === 'date'
            ? compareTrades(a, b)
            : a.pnl - b.pnl;
        return sortDir === 'desc' ? -cmp : cmp;
      });
  }, [trades, query, sideFilter, sortBy, sortDir]);

  const toggleSort = (col: 'date' | 'pnl') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const askDeleteTrade = (id: string) => {
    setPendingClear(false);
    setPendingDeleteId(id);
    confirmDialogRef.current?.showModal();
  };

  const askClearAll = () => {
    setPendingDeleteId(null);
    setPendingClear(true);
    confirmDialogRef.current?.showModal();
  };

  const handleConfirmClose = (dialog: HTMLDialogElement) => {
    const val = dialog.returnValue;
    dialog.returnValue = '';
    if (val === 'confirm') {
      if (pendingClear) onClearAccountTrades();
      else if (pendingDeleteId) onDeleteTrade(pendingDeleteId);
    }
    setPendingDeleteId(null);
    setPendingClear(false);
  };

  return (
    <section className="card table-card" aria-labelledby="trade-log-heading">
      <div className="table-toolbar">
        <h2 id="trade-log-heading" className="section-title">
          {t(lang, 'tradeLog')} <span className="count-pill mono">{filtered.length}</span>
        </h2>

        <div className="toolbar-right">
          <div className="search-box">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              aria-label={t(lang, 'searchPlaceholder')}
            />
          </div>

          <select
            className="select-control"
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value)}
            aria-label={t(lang, 'allSides')}
          >
            <option value="">{t(lang, 'allSides')}</option>
            <option value="Long">Long</option>
            <option value="Short">Short</option>
          </select>

          {trades.length > 0 && (
            <button type="button" className="btn btn-ghost danger-text" onClick={askClearAll} aria-label={t(lang, 'clearTrades')}>
              <Trash2 size={14} />
              <span className="hide-sm">{t(lang, 'clearTrades')}</span>
            </button>
          )}
        </div>
      </div>

      {trades.length === 0 ? (
        <div className="empty-state">
          <p>{t(lang, 'emptyTrades')}</p>
          <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
            <Sparkles size={14} />
            <span>{t(lang, 'loadSample')}</span>
          </button>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="trade-log-heading"
          className="table-wrapper"
        >
          <table
            className="trade-table"
            style={
              {
                '--col-date': `"${t(lang, 'colDate')}"`,
                '--col-symbol': `"${t(lang, 'colSymbol')}"`,
                '--col-side': `"${t(lang, 'colSide')}"`,
                '--col-pnl': `"${t(lang, 'colPnl')}"`,
                '--col-fees': `"${t(lang, 'colFees')}"`,
                '--col-notes': `"${t(lang, 'colNotes')}"`,
              } as React.CSSProperties
            }
          >
            <thead>
              <tr>
                <th>
                  <button type="button" className="sort-btn" onClick={() => toggleSort('date')}>
                    {t(lang, 'colDate')} <ArrowUpDown size={12} />
                  </button>
                </th>
                <th>{t(lang, 'colSymbol')}</th>
                <th>{t(lang, 'colSide')}</th>
                <th>
                  <button type="button" className="sort-btn" onClick={() => toggleSort('pnl')}>
                    {t(lang, 'colPnl')} <ArrowUpDown size={12} />
                  </button>
                </th>
                <th>{t(lang, 'colFees')}</th>
                <th>{t(lang, 'colNotes')}</th>
                <th className="col-actions-head">{t(lang, 'colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tr) => (
                <tr key={tr.id}>
                  <th scope="row" className="mono cell-date">
                    {tr.date}
                    {tr.time ? <span className="cell-time"> {tr.time}</span> : null}
                  </th>
                  <td className="mono fw-600">{tr.symbol}</td>
                  <td>
                    {tr.side ? (
                      <span className={`side-pill side-${tr.side.toLowerCase()}`}>{tr.side}</span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`mono fw-600 ${tr.pnl > 0 ? 'pos' : tr.pnl < 0 ? 'neg' : ''}`}>
                    {fmtUsd(tr.pnl, true)}
                  </td>
                  <td className="mono muted">{tr.fees > 0 ? fmtUsd(tr.fees) : '—'}</td>
                  <td className="cell-notes">{tr.notes || '—'}</td>
                  <td className="cell-actions">
                    <button
                      type="button"
                      className="icon-btn danger-text"
                      onClick={() => askDeleteTrade(tr.id)}
                      aria-label={`${t(lang, 'delete')} ${tr.symbol} ${tr.date}`}
                      title={t(lang, 'delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dialog
        ref={confirmDialogRef}
        aria-labelledby="confirm-del-title"
        className="modal-dialog"
        onClose={(e) => handleConfirmClose(e.currentTarget)}
      >
        <h1 id="confirm-del-title" className="modal-title">
          {t(lang, 'confirmDeleteTitle')}
        </h1>
        <p className="modal-desc">
          {pendingClear ? t(lang, 'confirmClearTrades') : t(lang, 'confirmDeleteTrade')}
        </p>
        <form method="dialog" className="modal-actions">
          <button value="cancel" className="btn btn-secondary" autoFocus>
            {t(lang, 'cancel')}
          </button>
          <button value="confirm" className="btn btn-danger">
            {t(lang, 'delete')}
          </button>
        </form>
      </dialog>
    </section>
  );
}
