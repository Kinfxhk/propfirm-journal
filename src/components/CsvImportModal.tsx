import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { t } from '../i18n';
import type { Lang, Trade } from '../types';
import { parseBrokerCsv } from '../utils/csv';

interface CsvImportModalProps {
  lang: Lang;
  open: boolean;
  accountId: string;
  onClose: () => void;
  onImport: (trades: Omit<Trade, 'id'>[]) => void;
}

export function CsvImportModal({
  lang,
  open,
  accountId,
  onClose,
  onImport,
}: CsvImportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawCsv, setRawCsv] = useState('');

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setRawCsv('');
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const parsed = useMemo(() => {
    if (!rawCsv.trim()) return null;
    return parseBrokerCsv(rawCsv);
  }, [rawCsv]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRawCsv(reader.result);
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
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
        e.currentTarget.returnValue = '';
        onClose();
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
        onChange={(e) => setRawCsv(e.target.value)}
        placeholder={t(lang, 'csvPastePlaceholder')}
        aria-label={t(lang, 'csvPastePlaceholder')}
      />

      {parsed && (
        <div className="csv-preview mono">
          {parsed.trades.length > 0 ? (
            <div className="csv-status ok">
              <span>
                {t(lang, 'csvDetected')}: <strong>{parsed.format.toUpperCase()}</strong>
              </span>
              <span>
                {t(lang, 'csvParsedCount')}: <strong>{parsed.trades.length}</strong>
              </span>
            </div>
          ) : (
            <div className="csv-status err">{t(lang, 'csvError')}</div>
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
