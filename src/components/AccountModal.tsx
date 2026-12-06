import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FIRM_GROUPS, PROP_FIRM_PRESETS } from '../data/presets';
import { t } from '../i18n';
import type { Account, DrawdownType, Lang } from '../types';
import { createAccountFromPreset } from '../utils/storage';

interface AccountModalProps {
  lang: Lang;
  open: boolean;
  mode: 'create' | 'edit';
  account: Account | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (acct: Account) => void;
  onDelete: (id: string) => void;
}

export function AccountModal({
  lang,
  open,
  mode,
  account,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: AccountModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [presetId, setPresetId] = useState('tradeify-50k');
  const [name, setName] = useState('');
  const [stage, setStage] = useState<'eval' | 'funded'>('eval');
  const [startBalance, setStartBalance] = useState(50000);
  const [ddType, setDdType] = useState<DrawdownType>('EOD');
  const [ddLimit, setDdLimit] = useState(2000);
  const [target, setTarget] = useState(3000);
  const [payoutThreshold, setPayoutThreshold] = useState(3000);
  const [consThr, setConsThr] = useState(35);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      if (mode === 'edit' && account) {
        setPresetId(account.planId || 'custom');
        setName(account.name);
        setStage(account.stage);
        setStartBalance(account.startBalance);
        setDdType(account.ddType);
        setDdLimit(account.ddLimit);
        setTarget(account.target);
        setPayoutThreshold(account.payoutThreshold);
        setConsThr(account.consThr);
      } else {
        const p = PROP_FIRM_PRESETS[0];
        setPresetId(p.id);
        setName(p.planName);
        setStage('eval');
        setStartBalance(p.size);
        setDdType(p.ddType);
        setDdLimit(p.ddLimit);
        setTarget(p.target);
        setPayoutThreshold(p.payoutThreshold);
        setConsThr(p.consThr);
      }
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, mode, account]);

  const handlePresetChange = (id: string) => {
    setPresetId(id);
    const p = PROP_FIRM_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setName(p.planName);
    setStartBalance(p.size);
    setDdType(p.ddType);
    setDdLimit(p.ddLimit);
    setTarget(p.target);
    setPayoutThreshold(p.payoutThreshold);
    setConsThr(p.consThr);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const p = PROP_FIRM_PRESETS.find((x) => x.id === presetId);
    if (mode === 'edit' && account) {
      onSave({
        ...account,
        name: name.trim() || account.name,
        firmId: p?.firmId || account.firmId,
        planId: presetId,
        stage,
        startBalance: Number(startBalance) || 50000,
        ddType,
        ddLimit: Number(ddLimit) || 2000,
        target: Number(target) || 3000,
        payoutThreshold: Number(payoutThreshold) || 0,
        consThr: Number(consThr) || 0,
      });
    } else {
      const base = createAccountFromPreset(presetId, name);
      onSave({
        ...base,
        stage,
        startBalance: Number(startBalance) || base.startBalance,
        ddType,
        ddLimit: Number(ddLimit) || base.ddLimit,
        target: Number(target) || base.target,
        payoutThreshold: Number(payoutThreshold) || 0,
        consThr: Number(consThr) || 0,
      });
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="acct-modal-title"
      className="modal-dialog modal-lg"
      closedby="any"
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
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
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="am-stage">{t(lang, 'stageLabel')}</label>
            <select
              id="am-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as 'eval' | 'funded')}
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
              className="mono"
              value={startBalance}
              onChange={(e) => setStartBalance(Number(e.target.value))}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="am-ddtype">{t(lang, 'ddType')}</label>
            <select
              id="am-ddtype"
              value={ddType}
              onChange={(e) => setDdType(e.target.value as DrawdownType)}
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
              className="mono"
              value={ddLimit}
              onChange={(e) => setDdLimit(Number(e.target.value))}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="am-target">{t(lang, 'profitTarget')}</label>
            <input
              id="am-target"
              type="number"
              className="mono"
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label htmlFor="am-payout">{t(lang, 'payoutThrInput')}</label>
            <input
              id="am-payout"
              type="number"
              className="mono"
              value={payoutThreshold}
              onChange={(e) => setPayoutThreshold(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label htmlFor="am-cons">{t(lang, 'consThrInput')}</label>
            <input
              id="am-cons"
              type="number"
              className="mono"
              min="0"
              max="100"
              value={consThr}
              onChange={(e) => setConsThr(Number(e.target.value))}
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
