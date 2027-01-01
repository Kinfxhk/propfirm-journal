import type { Trade, TradeSide } from '../types.ts';
import { compareTrades, parseTimestamp, tradeTimeKeys } from './dates.ts';
import { addMoney } from './money.ts';

export type CsvFormat = 'tradovate' | 'projectx' | 'rithm' | 'vest' | 'generic';
type CsvTrade = Omit<Trade, 'id' | 'accountId'>;
type Reason = 'rowWidth' | 'unclosedQuote' | 'invalidQuote' | 'missingPnl' | 'invalidAmount'
  | 'ambiguousFees' | 'invalidDate' | 'missingSymbol' | 'invalidQuantity' | 'unpairedLeg'
  | 'duplicateColumn' | 'invalidSide';

export interface CsvParseResult {
  format: CsvFormat;
  trades: CsvTrade[];
  skipped: { line: number; reason: Reason }[];
  duplicates: number[];
}

interface Row {
  line: number;
  cells: string[];
  error?: Reason;
}

function parseCsvLines(raw: string): Row[] {
  const rows: Row[] = [];
  let line = 1;
  let row: Row = { line, cells: [] };
  let cell = '';
  let inQuotes = false;
  let closed = false;
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (inQuotes && ch !== undefined) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
          closed = true;
        }
      } else {
        if (ch === '\n') line++;
        cell += ch;
      }
    } else if (ch === ',' || ch === '\n' || ch === undefined) {
      if (inQuotes) row.error = 'unclosedQuote';
      row.cells.push(cell.trim());
      cell = '';
      closed = false;
      if (ch !== ',') {
        if (row.error || row.cells.some(Boolean)) rows.push(row);
        row = { line: ++line, cells: [] };
      }
    } else if (ch === '"') {
      if (closed || cell.trim()) row.error = 'invalidQuote';
      else inQuotes = true;
    } else {
      if (closed && ch.trim()) row.error = 'invalidQuote';
      cell += ch;
    }
  }
  return rows;
}

function amount(value: string): number | null {
  const parentheses = value.startsWith('(') && value.endsWith(')');
  const input = parentheses ? value.slice(1, -1).trim() : value;
  const match = input.match(/^([+-]?)\s*(?:HK\$|US\$|[$€£])?\s*([+-]?)((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)$/i);
  if (!match || (match[1] && match[2]) || (parentheses && (match[1] || match[2]))) return null;
  const n = Number((match[1] || match[2]) + match[3].replaceAll(',', ''));
  return Number.isFinite(n) ? (parentheses ? -n : n) : null;
}

function normalizeSide(value: string): TradeSide | null {
  if (!value) return '';
  if (/^(buy|b|long|bid)$/i.test(value)) return 'Long';
  if (/^(sell|s|short|ask)$/i.test(value)) return 'Short';
  return null;
}

const normalize = (header: string) => header.trim().toLowerCase().replace(/[\s_&/.-]/g, '');

export function detectCsvFormat(headers: string[]): CsvFormat {
  const names = headers.map(normalize);
  const has = (...keys: string[]) => keys.some(k => names.includes(k));
  if (has('boughttimestamp', 'soldtimestamp', 'buyfillid', 'bs')) return 'tradovate';
  if (has('contractname', 'enteredat', 'exitedat', 'tradeduration')) return 'projectx';
  if (has('realizedpnl', 'realizedpl', 'market', 'funding')) return 'vest';
  if (has('closedpl', 'closedpnl', 'filltime', 'rithmic', 'commission')) return 'rithm';
  return 'generic';
}

function fingerprint(t: CsvTrade, pnl = t.pnl) {
  return JSON.stringify([t.date, tradeTimeKeys(t), t.symbol, t.side, t.qty, pnl, t.fees]);
}

export function parseBrokerCsv(raw: string, existing: CsvTrade[] = []): CsvParseResult {
  const [header, ...rows] = parseCsvLines(raw);
  const format = detectCsvFormat(header?.cells ?? []);
  const result: CsvParseResult = { format, trades: [], skipped: [], duplicates: [] };
  if (!header) return result;
  const names = header.cells.map(normalize);
  const named = names.filter(Boolean);
  if (header.error || new Set(named).size !== named.length) {
    result.skipped.push({ line: header.line, reason: header.error ?? 'duplicateColumn' });
    return result;
  }

  // Exact aliases prevent matching UnrealizedPnL or a partial timestamp header.
  const column = (...keys: string[]) => {
    for (const key of keys) {
      const index = names.indexOf(key);
      if (index >= 0) return index;
    }
    return -1;
  };
  const exit = column('exitedat', 'closedat', 'closetime', 'exittime');
  const sold = column('soldtimestamp');
  const bought = column('boughttimestamp');
  const date = column('timestamp', 'filltime', 'tradedate', 'date', 'datetime', 'createdat', 'time');
  const time = column('time');
  const symbol = column('contractname', 'symbol', 'contract', 'market', 'pair', 'instrument');
  const net = column('netpnl', 'netpl', 'netprofit', 'realizedpnl', 'realizedpl', 'closedpl', 'closedpnl');
  const gross = column('grosspnl', 'grosspl', 'grossprofit');
  const plain = column('pnl', 'pl', 'profit');
  const feeKeys = ['fees', 'fee', 'commission', 'comm', 'commissions'];
  const fee = column(...feeKeys);
  const multipleFees = names.filter(n => feeKeys.includes(n)).length > 1;
  const quantity = column('qty', 'size', 'quantity', 'contracts', 'amount');
  const side = column('side', 'bs', 'buysell', 'direction', 'type');
  const note = column('notes', 'note', 'comment', 'tags');
  const saved = new Set(existing.map(t => fingerprint(t)));
  const seen = new Set<string>();

  function parseRow(cells: string[]): { trade: CsvTrade; legacyPnl: number } | Reason {
    if (cells.length !== names.length) return 'rowWidth';
    const pnlColumn = net >= 0 ? net : gross >= 0 ? gross : plain;
    if (!cells[pnlColumn]) return 'missingPnl';
    if (!cells[symbol] || cells[symbol].toUpperCase() === 'TOTAL') return 'missingSymbol';
    if (multipleFees) return 'ambiguousFees';
    const value = amount(cells[pnlColumn]);
    const rawFee = fee < 0 ? '' : (cells[fee] ?? '').trim();
    const commission = rawFee === '' ? 0 : amount(rawFee);
    if (value === null || commission === null) return 'invalidAmount';
    const fees = Math.abs(commission);
    if (pnlColumn === plain && fees > 0) return 'ambiguousFees';
    const pnl = pnlColumn === gross ? addMoney(value, -fees) : value;
    if (!Number.isFinite(pnl)) return 'invalidAmount';

    let stamp;
    if (exit >= 0) {
      stamp = parseTimestamp(cells[exit]);
    } else if (sold >= 0 || bought >= 0) {
      if (!cells[sold] || !cells[bought]) return 'unpairedLeg';
      const sell = parseTimestamp(cells[sold]);
      const buy = parseTimestamp(cells[bought]);
      if (!sell || !buy) return 'invalidDate';
      stamp = compareTrades(sell, buy) > 0 ? sell : buy;
    } else {
      if (names.includes('enteredat')) return 'unpairedLeg';
      const clock = time >= 0 && time !== date && cells[time] ? ' ' + cells[time] : '';
      stamp = parseTimestamp((cells[date] ?? '') + clock);
    }
    if (!stamp) return 'invalidDate';

    const rawQty = quantity < 0 ? '1' : cells[quantity];
    const qty = Number(rawQty);
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rawQty) || !Number.isFinite(qty) || qty <= 0) return 'invalidQuantity';
    const direction = normalizeSide(cells[side]);
    if (direction === null) return 'invalidSide';
    const trade: CsvTrade = {
      ...stamp, symbol: cells[symbol].toUpperCase(), side: direction, qty, pnl, fees,
      notes: cells[note] ?? '', source: format === 'generic' ? 'csv' : format,
    };
    // Old gross imports used floating subtraction. Match that exact result only in saved rows.
    return { trade, legacyPnl: pnlColumn === gross ? value - fees : pnl };
  }

  for (const row of rows) {
    const parsed = row.error ?? parseRow(row.cells);
    if (typeof parsed === 'string') {
      result.skipped.push({ line: row.line, reason: parsed });
      continue;
    }
    const { trade, legacyPnl } = parsed;
    const key = fingerprint(trade);
    if (seen.has(key) || saved.has(key) || (legacyPnl !== trade.pnl && saved.has(fingerprint(trade, legacyPnl)))) {
      result.duplicates.push(row.line);
    }
    seen.add(key);
    result.trades.push(trade);
  }
  return result;
}
