# PropFirm Journal

A client-side journal for realized trades, with Traditional Chinese and English interfaces and light and dark themes. [Open the app](https://kinfxhk.github.io/propfirm-journal/).

## Local data and recovery

The journal uses the current browser’s `localStorage`. Clearing site data or changing browser profiles can leave you without your records. Download a JSON backup regularly, especially before a restore.

- A missing journal opens a fresh account. Loading or previewing a file never writes the journal. A damaged or unsupported journal opens recovery mode. Download its original text, retry, or explicitly confirm a reset. When the browser blocks reads, check permissions and retry.
- If saving fails, edits remain in the open tab. Download the current JSON before closing or reloading. Retry after fixing the storage problem.
- Restore checks the file and previews the format, account and trade counts, and net PnL across all accounts. Download your current backup first. Confirming replaces all accounts and trades. Cancellation, invalid files and failed writes leave the open journal intact.
- Native v2 files need valid accounts, a matching active account, unique account and trade IDs, and trades with valid account references. Legacy v1 or unversioned files need both arrays, account IDs and numeric `start` values, and explicit `acct` references on trades. Migration covers accounts and trades only. Separate costs and payout records are excluded.

## Importing closed trades

CSV import matches headers. The examples below are synthetic. Broker export variants may require renaming columns. There is no broker connection, fill matching or currency conversion. Use one currency per account.

| Detected format | Example headers | Timing |
| --- | --- | --- |
| Tradovate | `Symbol,Bought Timestamp,Sold Timestamp,P&L` | Later of the two legs |
| ProjectX / TopstepX | `ContractName,EnteredAt,ExitedAt,PnL` | Exit time |
| Rithm | `Symbol,Fill Time,Closed P/L,Commission` | Requires closed PnL |
| Vest | `Market,RealizedPnL,Commission,Qty,Timestamp` | Timestamp |
| Generic | `Date,Symbol,PnL` or `Date,Time,Symbol,Gross PnL,Fees` | Local date and optional time |

- Verify the fee convention before importing. The parser treats `Net PnL`, `RealizedPnL` and `Closed P/L` as net, with fees recorded separately. Explicit net takes priority over gross. Only explicit `Gross PnL` deducts the fee once. A plain `PnL` or `P&L` with a nonzero fee is ambiguous and skipped. For 100 and a fee of 5 the two explicit results are 100 net or 95 from gross. Quick entry also expects net PnL.
- Use `YYYY-MM-DD` or US `MM/DD/YYYY`. Unzoned times and manual entries use the device’s local clock. Zoned timestamps convert to local time at import, preserving seconds, fractions and the local offset. Dates group by local calendar day. This can differ from a trading session boundary.
- Quoted thousands, parentheses, escaped quotes and multiline notes are supported. Currency prefixes such as `HK$`, `US$`, `$`, `€` and `£` are stripped. The dashboard uses a generic dollar display. Quantities can be fractional and default to one only when the quantity column is absent.
- Review the source, valid count, total net PnL and skipped lines before appending. Possible duplicates in the paste and current account are flagged by date, time, symbol, direction, quantity, PnL and fees. They remain in the import so partial fills are preserved.

## Interpreting the dashboard

- EOD uses completed local calendar days. Today’s projected closing floor is separate from the floor on the card and curve. Trailing uses the highest recorded realized balance. No open-position equity is available. A historical touch of the floor remains visible after the balance recovers.
- Consistency is the best winning day divided by total net profit. It can exceed 100% and is unavailable when net profit is zero or negative.
- Payout progress estimates only the profit threshold. The firm determines eligibility. Presets are examples. Check the current plan and stage before relying on them. Changing presets refreshes the drawdown lock offset. Editing the existing account preserves it.

## Development

Use Node 24 or later. The test suite runs TypeScript directly with Node.

```sh
npm ci
npm run lint
npm test
TZ=Asia/Hong_Kong npm test
TZ=UTC npm test
npm run build
npm run preview -- --host 127.0.0.1
```

Use `npm run dev` for development. Pull requests run read-only validation. Only validated main builds can deploy to Pages.

## License

MIT
