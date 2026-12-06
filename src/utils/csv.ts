import type { Trade, TradeSide } from '../types';

export type CsvFormat = 'tradovate' | 'projectx' | 'rithm' | 'vest' | 'generic';

export interface CsvParseResult {
  format: CsvFormat;
  trades: Omit<Trade, 'id' | 'accountId'>[];
}

function parseCsvLines(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

function parseNum(val: string | undefined): number {
  if (!val) return 0;
  let s = val.trim();
  const isNegParen = s.startsWith('(') && s.endsWith(')');
  if (isNegParen) s = s.slice(1, -1);
  s = s.replace(/[$,\s]/g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return isNegParen ? -Math.abs(n) : n;
}

function normalizeDate(val: string | undefined): { date: string; time?: string } {
  if (!val) return { date: new Date().toISOString().slice(0, 10) };
  const s = val.trim();
  // ISO: 2026-11-20T14:32:00Z or 2026-11-20 14:32:00
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}:\d{2}))?/);
  if (isoMatch) {
    return { date: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`, time: isoMatch[4] };
  }
  // US MM/DD/YYYY [HH:mm]
  const usMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}:\d{2}))?/);
  if (usMatch) {
    const mm = usMatch[1].padStart(2, '0');
    const dd = usMatch[2].padStart(2, '0');
    const yyyy = usMatch[3];
    return { date: `${yyyy}-${mm}-${dd}`, time: usMatch[4] };
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      date: parsed.toISOString().slice(0, 10),
      time: parsed.toISOString().slice(11, 16),
    };
  }
  return { date: new Date().toISOString().slice(0, 10) };
}

function normalizeSide(val: string | undefined): TradeSide {
  if (!val) return '';
  const v = val.trim().toLowerCase();
  if (v === 'buy' || v === 'b' || v === 'long' || v === 'bid') return 'Long';
  if (v === 'sell' || v === 's' || v === 'short' || v === 'ask') return 'Short';
  return '';
}

export function detectCsvFormat(headers: string[]): CsvFormat {
  const h = headers.map((x) => x.toLowerCase().trim());
  const has = (k: string) => h.some((col) => col.includes(k));

  if (has('bought timestamp') || has('sold timestamp') || has('buyfillid') || has('b/s')) {
    return 'tradovate';
  }
  if (has('contractname') || has('enteredat') || has('exitedat') || has('tradeduration')) {
    return 'projectx';
  }
  if (has('closed p/l') || has('fill time') || has('rithmic') || has('commission')) {
    return 'rithm';
  }
  if (has('realizedpnl') || has('realized_pnl') || has('market') || has('funding')) {
    return 'vest';
  }
  return 'generic';
}

export function parseBrokerCsv(raw: string): CsvParseResult {
  const rows = parseCsvLines(raw);
  if (rows.length < 2) return { format: 'generic', trades: [] };

  const headers = rows[0];
  const format = detectCsvFormat(headers);
  const hLower = headers.map((h) => h.toLowerCase().trim());

  const findCol = (candidates: string[]): number => {
    for (const c of candidates) {
      const exact = hLower.indexOf(c);
      if (exact !== -1) return exact;
    }
    for (const c of candidates) {
      const partial = hLower.findIndex((h) => h.includes(c));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const dateCol = findCol([
    'sold timestamp',
    'exitedat',
    'fill time',
    'trade date',
    'timestamp',
    'createdat',
    'date',
    'time',
  ]);
  const symbolCol = findCol(['contractname', 'symbol', 'contract', 'market', 'pair', 'instrument']);
  const pnlCol = findCol(['realizedpnl', 'realized_pnl', 'closed p/l', 'net pnl', 'pnl', 'p&l', 'profit']);
  const feeCol = findCol(['fees', 'fee', 'commission', 'comm']);
  const sideCol = findCol(['type', 'side', 'b/s', 'buy/sell', 'direction']);
  const qtyCol = findCol(['qty', 'size', 'quantity', 'contracts', 'amount']);
  const noteCol = findCol(['notes', 'note', 'comment', 'tags']);

  if (pnlCol === -1 && symbolCol === -1) {
    return { format, trades: [] };
  }

  const trades: Omit<Trade, 'id' | 'accountId'>[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length === 0) continue;

    const { date, time } = normalizeDate(dateCol >= 0 ? r[dateCol] : undefined);
    const symbol = (symbolCol >= 0 ? r[symbolCol] : 'UNKNOWN').toUpperCase() || 'UNKNOWN';
    const pnl = pnlCol >= 0 ? parseNum(r[pnlCol]) : 0;
    const fees = feeCol >= 0 ? Math.abs(parseNum(r[feeCol])) : 0;
    const side = sideCol >= 0 ? normalizeSide(r[sideCol]) : '';
    const qty = qtyCol >= 0 ? Math.max(1, Math.abs(parseNum(r[qtyCol])) || 1) : 1;
    const notes = noteCol >= 0 ? r[noteCol] || '' : '';

    // Skip summary/blank rows
    if (symbol === 'TOTAL' || (pnl === 0 && fees === 0 && symbol === 'UNKNOWN')) continue;

    trades.push({
      date,
      time,
      symbol,
      side,
      qty,
      pnl,
      fees,
      notes,
      source: format === 'generic' ? 'csv' : format,
    });
  }

  return { format, trades };
}
