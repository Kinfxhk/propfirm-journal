import { Download, Upload, X } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { t, type I18nKey } from '../i18n';
import type { JournalState, Lang } from '../types';
import { downloadBackup } from '../utils/download';
import { fmtUsd } from '../utils/format';
import { totalPnl } from '../utils/money';
import { parseBackup } from '../utils/storage';
import { useDialog } from './useDialog';

interface BackupModalProps {
  lang: Lang;
  state: JournalState;
  onClose: () => void;
  onRestore: (next: JournalState) => boolean;
}

type Preview = Extract<ReturnType<typeof parseBackup>, { status: 'ok' }>;

export function BackupModal({ lang, state, onClose, onRestore }: BackupModalProps) {
  const dialogRef = useDialog();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<I18nKey | null>(null);
  const [reading, setReading] = useState(false);

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setPreview(null);
    setError(null);
    setReading(true);
    try {
      const result = parseBackup(await file.text());
      if (result.status === 'ok') setPreview(result);
      else setError(result.status === 'unsupported_version' ? 'unsupportedBackup' : 'importError');
    } catch {
      setError('importError');
    } finally {
      setReading(false);
    }
  };

  const confirm = () => {
    if (!preview || !window.confirm(t(lang, 'confirmRestore'))) return;
    if (onRestore(preview.state)) onClose();
    else setError('restoreFailed');
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="backup-modal-title"
      className="modal-dialog"
      closedby="any"
      onClose={e => { if (!e.currentTarget.open) onClose(); }}
    >
      <div className="modal-head">
        <h1 id="backup-modal-title" className="modal-title">{t(lang, 'backupTitle')}</h1>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={16} />
        </button>
      </div>
      <p className="modal-desc">{t(lang, 'backupDesc')}</p>
      <div className="backup-actions">
        <button className="btn btn-primary full-width" onClick={() => downloadBackup(state)}>
          <Download size={15} /> {t(lang, 'exportJson')}
        </button>
        <button
          className="btn btn-secondary full-width"
          disabled={reading}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} /> {t(lang, 'importJson')}
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleImportFile} hidden />
      </div>
      {error && <div role="alert" className="csv-status err">{t(lang, error)}</div>}
      {preview && (
        <div role="status">
          <div className="csv-status mono">
            <strong>JSON {preview.format === 'legacy' ? t(lang, 'legacy') : preview.format}</strong>
            <span>{t(lang, 'account')} · {preview.state.accounts.length}</span>
            <span>{t(lang, 'tradesCount')} · {preview.state.trades.length}</span>
            <span>{t(lang, 'netPnl')} · {fmtUsd(totalPnl(preview.state.trades))}</span>
          </div>
          {preview.format !== 'v2' && <p className="modal-desc">{t(lang, 'legacyNote')}</p>}
          <p>{t(lang, 'confirmRestore')}</p>
        </div>
      )}
      <div className="modal-actions">
        <button className="btn btn-secondary" onClick={onClose}>{t(lang, 'cancel')}</button>
        {preview && <button className="btn btn-danger" onClick={confirm}>{t(lang, 'replace')}</button>}
      </div>
    </dialog>
  );
}
