import type { JournalState } from '../types';
import { localDateTime } from './dates';

export function downloadJson(raw: string, name: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}-${localDateTime().date}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackup(state: JournalState) {
  downloadJson(JSON.stringify(state, null, 2), 'propfirm-journal');
}
