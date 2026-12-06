# PropFirm Journal

Clean, minimalist, 100% client-side Prop Firm Trading Journal. Zero backend, local-first persistence, bilingual (Traditional Chinese / English), dark & light themes.

Live: https://kinfxhk.github.io/propfirm-journal/

## Features

- **Single Unified Workspace**: No bloat, no sidebars — instant access to risk metrics, quick entry, charts, and trade log.
- **30-Second Quick Entry**: Log Date, Symbol, Side, Net PnL, Fees, and Notes.
- **CSV Auto-Detect Import**: Supports Tradovate, ProjectX / TopstepX, Rithm, Vest, and generic CSVs.
- **Prop Firm Risk Dashboard**:
  - **Distance to Drawdown** (EOD or Trailing)
  - **Consistency %** (largest winning day / total net profit)
  - **Payout Threshold Progress**
  - Presets: Tradeify, Take Profit Trader, Apex, Lucid, MyFundedPerps, Vest, FTMO, and Custom.
- **3 Crisp Charts**: PnL Calendar Heatmap, Equity Curve (with Drawdown Floor), Win Rate & Profit Factor.
- **Local-First + Legacy Backup Support**: `localStorage` persistence + 1-click JSON export/import (backward-compatible with legacy `pfd-journal-v1` backups).

## Development

```bash
npm install
npm run dev
npm run build
```

## License

MIT
