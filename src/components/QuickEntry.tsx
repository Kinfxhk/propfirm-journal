import { PlusCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { localDateTime } from '../utils/dates';
import { t } from '../i18n';
import type { Lang, Trade, TradeSide } from '../types';

interface QuickEntryProps {
  lang: Lang;
  today: string;
  accountId: string;
  onAddTrade: (trade: Omit<Trade, 'id'>) => void;
}

const COMMON_SYMBOLS = ['MNQ', 'NQ', 'MES', 'ES', 'MGC', 'GC', 'BTC', 'ETH', 'EURUSD'];

export function QuickEntry({ lang, accountId, today, onAddTrade }: QuickEntryProps) {
  const [date, setDate] = useState<string | null>(null);
  const [symbol, setSymbol] = useState('MNQ');
  const [side, setSide] = useState<TradeSide>('');
  const [pnl, setPnl] = useState('');
  const [fees, setFees] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numPnl = Number(pnl);
    if (!Number.isFinite(numPnl) || pnl.trim() === '') return;

    const numFees = fees.trim() ? Math.abs(Number(fees)) || 0 : 0;
    const now = localDateTime();
    if (!Number.isFinite(numFees)) return;
    onAddTrade({
      accountId,
      date: date ?? now.date,
      time: now.time,
      symbol: symbol.trim().toUpperCase() || 'MNQ',
      side,
      qty: 1,
      pnl: numPnl,
      fees: numFees,
      notes: notes.trim(),
      source: 'manual',
    });

    setPnl('');
    setFees('');
    setNotes('');
  };

  return (
    <section className="card quick-entry-card" aria-labelledby="quick-entry-heading">
      <div className="section-head">
        <h2 id="quick-entry-heading" className="section-title">
          {t(lang, 'quickEntryTitle')}
        </h2>
      </div>
      <form className="quick-entry-form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="qe-date">{t(lang, 'date')}</label>
          <input
            id="qe-date"
            type="date"
            max="9999-12-31"
            value={date ?? today}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="qe-symbol">{t(lang, 'symbol')}</label>
          <input
            id="qe-symbol"
            type="text"
            list="pfj-symbols"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="MNQ"
            required
          />
          <datalist id="pfj-symbols">
            {COMMON_SYMBOLS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <label htmlFor="qe-side">{t(lang, 'side')}</label>
          <select id="qe-side" value={side} onChange={(e) => setSide(e.target.value as TradeSide)}>
            <option value="">{t(lang, 'sideNone')}</option>
            <option value="Long">{t(lang, 'sideLong')}</option>
            <option value="Short">{t(lang, 'sideShort')}</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="qe-pnl">{t(lang, 'netPnlInput')}</label>
          <input
            id="qe-pnl"
            type="number"
            step="0.01"
            value={pnl}
            onChange={(e) => setPnl(e.target.value)}
            placeholder="250 / -120"
            className="mono"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="qe-fees">{t(lang, 'feesInput')}</label>
          <input
            id="qe-fees"
            type="number"
            step="0.01"
            min="0"
            value={fees}
            onChange={(e) => setFees(e.target.value)}
            placeholder="0"
            className="mono"
          />
        </div>

        <div className="field field-notes">
          <label htmlFor="qe-notes">{t(lang, 'notesInput')}</label>
          <input
            id="qe-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={lang === 'zh' ? '例如：開盤突破、嚴格止損' : 'e.g. ORB breakout'}
          />
        </div>

        <div className="field field-submit">
          <button type="submit" className="btn btn-primary">
            <PlusCircle size={15} />
            <span>{t(lang, 'addTrade')}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
