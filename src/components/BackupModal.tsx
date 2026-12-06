import { Download, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { t } from '../i18n';
import type { JournalState, Lang } from '../types';
import { importBackupJson } from '../utils/storage';

interface BackupModalProps {
  lang: Lang;
  open: boolean;
  state: JournalState;
  onClose: () => void;
  onRestore: (next: JournalState) => void;
}

export function BackupModal({ lang, open, state, onClose, onRestore }: BackupModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setStatus(null);
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `propfirm-journal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const restored = importBackupJson(reader.result);
      if (restored) {
        onRestore(restored);
        setStatus({
          ok: true,
          msg: `${t(lang, 'importSuccess')} (${restored.accounts.length} / ${restored.trades.length})`,
        });
      } else {
        setStatus({ ok: false, msg: t(lang, 'importError') });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="backup-modal-title"
      className="modal-dialog"
      closedby="any"
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="modal-head">
        <h1 id="backup-modal-title" className="modal-title">
          {t(lang, 'backupTitle')}
        </h1>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={16} />
        </button>
      </div>

      <p className="modal-desc">{t(lang, 'backupDesc')}</p>

      <div className="backup-actions">
        <button type="button" className="btn btn-primary full-width" onClick={handleExport}>
          <Download size={15} />
          <span>{t(lang, 'exportJson')}</span>
        </button>

        <button
          type="button"
          className="btn btn-secondary full-width"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} />
          <span>{t(lang, 'importJson')}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          hidden
        />
      </div>

      {status && (
        <div className={`csv-status ${status.ok ? 'ok' : 'err'}`}>{status.msg}</div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          {t(lang, 'close')}
        </button>
      </div>
    </dialog>
  );
}
