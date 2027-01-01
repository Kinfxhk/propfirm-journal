import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { t } from '../i18n';
import type { Lang, Trade } from '../types';
import { fmtUsd } from '../utils/format';
import { totalPnl } from '../utils/money';
import { useDialog } from './useDialog';
import { parseBrokerCsv } from '../utils/csv';

interface CsvImportModalProps {
  lang: Lang;
  existing: Trade[];
  accountId: string;
  onClose: () => void;
  onImport: (trades: Omit<Trade, 'id'>[]) => void;
}

export function CsvImportModal({
  lang,
  existing,
  accountId,
  onClose,
  onImport,
}: CsvImportModalProps) {
  const dialogRef = useDialog();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawCsv, setRawCsv] = useState('');

  const [readError, setReadError] = useState(false);
  const request = useRef(0);
  const parsed = useMemo(() => rawCsv.trim() ? parseBrokerCsv(rawCsv, existing) : null, [rawCsv, existing]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const current = ++request.current;
    setRawCsv('');
    setReadError(false);
    try {
      const text = await file.text();
      if (request.current === current) setRawCsv(text);
    } catch {
      if (request.current === current) setReadError(true);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!parsed || parsed.trades.length === 0) return;
    onImport(parsed.trades.map((tr) => ({ ...tr, accountId })));
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="csv-modal-title"
      className="modal-dialog modal-lg"
      closedby="any"
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
    >
      <div className="modal-head">
        <h1 id="csv-modal-title" className="modal-title">
          {t(lang, 'csvTitle')}
        </h1>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={16} />
        </button>
      </div>

      <p className="modal-desc">{t(lang, 'csvHint')}</p>

      <div
        className="drop-zone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
        }}
      >
        <FileSpreadsheet size={22} />
        <span>{t(lang, 'csvDrop')}</span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          hidden
        />
      </div>

      <textarea
        className="csv-textarea mono"
        rows={5}
        value={rawCsv}
        onChange={(e) => {
          request.current++;
          setReadError(false);
          setRawCsv(e.target.value);
        }}
        placeholder={t(lang, 'csvPastePlaceholder')}
        aria-label={t(lang, 'csvPastePlaceholder')}
      />

      {readError && <div role="alert">{t(lang, 'readError')}</div>}
      {parsed && (
        <div className="csv-preview mono" aria-live="polite">
          <div className="csv-status">
            <span>{t(lang, 'csvDetected')} · <strong>{parsed.format.toUpperCase()}</strong></span>
            <span>{t(lang, 'csvParsedCount')} · <strong>{parsed.trades.length}</strong></span>
            <span>{t(lang, 'netPnl')} · <strong>{fmtUsd(totalPnl(parsed.trades))}</strong></span>
          </div>
          {!parsed.trades.length && <div className="csv-status err">{t(lang, 'csvError')}</div>}
          {parsed.skipped.length > 0 && (
            <div className="csv-status err" role="alert">
              <strong>{t(lang, 'skipped')} · {parsed.skipped.length}</strong>
              <ul className="csv-issues" tabIndex={0}>
                {parsed.skipped.map(({ line, reason }) => (
                  <li key={line}>{t(lang, 'line')} {line} · {t(lang, reason)}</li>
                ))}
              </ul>
            </div>
          )}
          {parsed.duplicates.length > 0 && (
            <p className="csv-status warning">
              {t(lang, 'duplicates')} · {t(lang, 'line')} {parsed.duplicates.join(', ')}
            </p>
          )}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          {t(lang, 'cancel')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!parsed || parsed.trades.length === 0}
          onClick={handleConfirmImport}
        >
          <Upload size={14} />
          <span>{t(lang, 'csvImportBtn')}</span>
        </button>
      </div>
    </dialog>
  );
}
