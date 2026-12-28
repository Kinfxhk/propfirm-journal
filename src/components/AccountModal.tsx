import { Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FIRM_GROUPS, PROP_FIRM_PRESETS } from '../data/presets';
import { useDialog } from './useDialog';
import { t } from '../i18n';
import type { Account, DrawdownType, Lang } from '../types';
import { createAccountFromPreset } from '../utils/storage';

interface AccountModalProps {
  lang: Lang;
  mode: 'create' | 'edit';
  account: Account | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (acct: Account) => void;
  onDelete: (id: string) => void;
}

export function AccountModal({
  lang,
  mode,
  account,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: AccountModalProps) {
  const dialogRef = useDialog();
  const [draft, setDraft] = useState(() => account ?? createAccountFromPreset('tradeify-50k'));
  const { planId: presetId, name, stage, startBalance, ddType, ddLimit, target, payoutThreshold, consThr } = draft;

  const handlePresetChange = (id: string) => {
    const preset = createAccountFromPreset(id);
    setDraft({ ...preset, id: draft.id, createdAt: draft.createdAt, stage });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ ...draft, name: name.trim() || account?.name || draft.planId });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="acct-modal-title"
      className="modal-dialog modal-lg"
      closedby="any"
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
    >
      <div className="modal-head">
        <h1 id="acct-modal-title" className="modal-title">
          {mode === 'edit' ? t(lang, 'editAccount') : t(lang, 'newAccount')}
        </h1>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="modal-form">
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="am-preset">{t(lang, 'presetLabel')}</label>
            <select
              id="am-preset"
              value={presetId}
              onChange={(e) => handlePresetChange(e.target.value)}
            >
              {!PROP_FIRM_PRESETS.some(p => p.id === presetId) && (
                <option value={presetId}>{presetId}</option>
              )}
              {FIRM_GROUPS.map((firm) => (
                <optgroup key={firm} label={firm}>
                  {PROP_FIRM_PRESETS.filter((p) => p.firmName === firm).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.planName} (${p.size.toLocaleString()} · {p.ddType} ${p.ddLimit.toLocaleString()})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="am-name">{t(lang, 'accountName')}</label>
            <input
              id="am-name"
              type="text"
              value={name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              required
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="am-stage">{t(lang, 'stageLabel')}</label>
            <select
              id="am-stage"
              value={stage}
              onChange={(e) => setDraft({ ...draft, stage: e.target.value as 'eval' | 'funded' })}
            >
              <option value="eval">{t(lang, 'stageEval')}</option>
              <option value="funded">{t(lang, 'stageFunded')}</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="am-start">{t(lang, 'startBalance')}</label>
            <input
              id="am-start"
              type="number"
              step="any"
              min="0.01"
              className="mono"
              value={startBalance}
              onChange={(e) => setDraft({ ...draft, startBalance: Number(e.target.value) })}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="am-ddtype">{t(lang, 'ddType')}</label>
            <select
              id="am-ddtype"
              value={ddType}
              onChange={(e) => setDraft({ ...draft, ddType: e.target.value as DrawdownType })}
            >
              <option value="EOD">EOD (End of Day)</option>
              <option value="Trailing">Trailing (Intraday)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="am-ddlimit">{t(lang, 'ddLimit')}</label>
            <input
              id="am-ddlimit"
              type="number"
              step="any"
              min="0.01"
              className="mono"
              value={ddLimit}
              onChange={(e) => setDraft({ ...draft, ddLimit: Number(e.target.value) })}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="am-target">{t(lang, 'profitTarget')}</label>
            <input
              id="am-target"
              type="number"
              step="any"
              min="0"
              className="mono"
              value={target}
              onChange={(e) => setDraft({ ...draft, target: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label htmlFor="am-payout">{t(lang, 'payoutThrInput')}</label>
            <input
              id="am-payout"
              type="number"
              step="any"
              min="0"
              className="mono"
              value={payoutThreshold}
              onChange={(e) => setDraft({ ...draft, payoutThreshold: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label htmlFor="am-cons">{t(lang, 'consThrInput')}</label>
            <input
              id="am-cons"
              type="number"
              step="any"
              className="mono"
              min="0"
              max="100"
              value={consThr}
              onChange={(e) => setDraft({ ...draft, consThr: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="modal-actions space-between">
          {mode === 'edit' && account && canDelete ? (
            <button
              type="button"
              className="btn btn-ghost danger-text"
              onClick={() => {
                onDelete(account.id);
                onClose();
              }}
            >
              <Trash2 size={14} />
              <span>{t(lang, 'deleteAccount')}</span>
            </button>
          ) : (
            <span />
          )}
          <div className="action-row">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t(lang, 'save')}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
