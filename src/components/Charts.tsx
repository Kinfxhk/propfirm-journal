import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { t } from '../i18n';
import type { Lang } from '../types';
import type { RiskMetrics } from '../utils/metrics';
import { fmtUsd } from '../utils/format';

interface ChartsProps {
  lang: Lang;
  metrics: RiskMetrics;
}

export function Charts({ lang, metrics }: ChartsProps) {
  const [monthCursor, setMonthCursor] = useState(() => {
    const dates = Object.keys(metrics.dailyPnl).sort();
    const latest = dates[dates.length - 1];
    if (latest) {
      const [y, m] = latest.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  // Calendar grid
  const calendarCells = useMemo(() => {
    const firstDay = new Date(monthCursor.year, monthCursor.month, 1);
    const startWeekday = firstDay.getDay(); // 0 Sun..6 Sat
    const daysInMonth = new Date(monthCursor.year, monthCursor.month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr?: string; pnl?: number; count?: number }> = [];

    for (let i = 0; i < startWeekday; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(monthCursor.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${monthCursor.year}-${mm}-${dd}`;
      const info = metrics.dailyPnl[dateStr];
      cells.push({
        day: d,
        dateStr,
        pnl: info?.pnl,
        count: info?.count,
      });
    }
    return cells;
  }, [monthCursor, metrics.dailyPnl]);

  const maxAbsDay = useMemo(() => {
    let max = 100;
    for (const v of Object.values(metrics.dailyPnl)) {
      if (Math.abs(v.pnl) > max) max = Math.abs(v.pnl);
    }
    return max;
  }, [metrics.dailyPnl]);

  const monthTitle = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}`;
  const weekdays =
    lang === 'zh'
      ? ['日', '一', '二', '三', '四', '五', '六']
      : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  // Equity curve SVG
  const equitySvg = useMemo(() => {
    const pts = metrics.equityCurve;
    if (pts.length < 2) return null;
    const W = 520;
    const H = 200;
    const padX = 12;
    const padY = 16;

    const minV = pts.reduce((min, p) => Math.min(min, p.balance, p.floor), Infinity);
    const maxV = pts.reduce((max, p) => Math.max(max, p.balance, p.floor), -Infinity);
    const span = maxV - minV || 1;

    const toX = (i: number) => padX + (i / (pts.length - 1)) * (W - padX * 2);
    const toY = (v: number) => H - padY - ((v - minV) / span) * (H - padY * 2);

    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.balance).toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${toX(pts.length - 1).toFixed(1)},${(H - padY).toFixed(1)} L${toX(0).toFixed(1)},${(H - padY).toFixed(1)} Z`;
    const floorPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.floor).toFixed(1)}`).join(' ');

    const last = pts[pts.length - 1];
    const start = pts[0];
    const isUp = last.balance >= start.balance;

    return { W, H, linePath, areaPath, floorPath, isUp, lastX: toX(pts.length - 1), lastY: toY(last.balance), minV, maxV };
  }, [metrics.equityCurve]);

  return (
    <section className="charts-grid" aria-label="Performance Charts">
      {/* 1. PnL Calendar Heatmap */}
      <article className="card chart-card">
        <div className="chart-head">
          <h2 className="section-title">{t(lang, 'calendarTitle')}</h2>
          <div className="cal-nav">
            <button type="button" className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <ChevronLeft size={14} />
            </button>
            <span className="cal-month mono">{monthTitle}</span>
            <button type="button" className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
        <div className="cal-weekdays">
          {weekdays.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <div className="cal-grid">
          {calendarCells.map((cell, idx) => {
            if (cell.day === null) return <div key={`empty-${idx}`} className="cal-cell empty" />;
            const hasTrades = cell.pnl !== undefined;
            const intensity = hasTrades ? Math.min(1, Math.max(0.22, Math.abs(cell.pnl!) / maxAbsDay)) : 0;
            const cls = !hasTrades
              ? 'cal-cell'
              : cell.pnl! > 0
                ? 'cal-cell pos-cell'
                : cell.pnl! < 0
                  ? 'cal-cell neg-cell'
                  : 'cal-cell flat-cell';

            return (
              <div
                key={cell.dateStr}
                className={cls}
                style={hasTrades ? ({ '--cell-alpha': intensity } as React.CSSProperties) : undefined}
                title={
                  hasTrades
                    ? `${cell.dateStr}: ${fmtUsd(cell.pnl!, true)} (${cell.count})`
                    : cell.dateStr
                }
              >
                <span className="cal-day">{cell.day}</span>
                {hasTrades && (
                  <span className="cal-pnl mono">
                    {cell.pnl! >= 0 ? '+' : '-'}
                    {Math.abs(cell.pnl!) >= 1000
                      ? `${(Math.abs(cell.pnl!) / 1000).toFixed(Math.abs(cell.pnl!) >= 10000 ? 0 : 1)}k`
                      : Math.round(Math.abs(cell.pnl!))}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </article>

      {/* 2. Equity Curve */}
      <article className="card chart-card">
        <div className="chart-head">
          <h2 className="section-title">{t(lang, 'equityTitle')}</h2>
          <span className="chart-legend mono">
            <span className="legend-dot dot-floor" /> {t(lang, 'ddFloor')}
          </span>
        </div>
        {equitySvg ? (
          <div className="equity-wrap">
            <svg
              viewBox={`0 0 ${equitySvg.W} ${equitySvg.H}`}
              className="equity-svg"
              role="img"
              aria-label={t(lang, 'equityTitle')}
            >
              <defs>
                <linearGradient id="eqGradPos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--pos)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--pos)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="eqGradNeg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--neg)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--neg)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d={equitySvg.floorPath}
                fill="none"
                stroke="var(--neg)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.7"
              />
              <path
                d={equitySvg.areaPath}
                fill={equitySvg.isUp ? 'url(#eqGradPos)' : 'url(#eqGradNeg)'}
              />
              <path
                d={equitySvg.linePath}
                fill="none"
                stroke={equitySvg.isUp ? 'var(--pos)' : 'var(--neg)'}
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle
                cx={equitySvg.lastX}
                cy={equitySvg.lastY}
                r="4"
                fill={equitySvg.isUp ? 'var(--pos)' : 'var(--neg)'}
              />
            </svg>
            <div className="equity-bounds mono">
              <span>Max: {fmtUsd(equitySvg.maxV)}</span>
              <span>Min: {fmtUsd(equitySvg.minV)}</span>
            </div>
          </div>
        ) : (
          <div className="chart-empty">{t(lang, 'noTradesChart')}</div>
        )}
      </article>

      {/* 3. Win Rate & Profit Factor */}
      <article className="card chart-card">
        <div className="chart-head">
          <h2 className="section-title">{t(lang, 'statsTitle')}</h2>
        </div>
        {metrics.totalTrades > 0 ? (
          <div className="stats-body">
            <div className="stats-hero-row">
              <div className="stat-box">
                <span className="stat-label">{t(lang, 'winRate')}</span>
                <span className="stat-val mono">{metrics.winRate.toFixed(1)}%</span>
              </div>
              <div className="stat-box">
                <span className="stat-label">{t(lang, 'profitFactor')}</span>
                <span className="stat-val mono">
                  {metrics.profitFactor === null
                    ? '—'
                    : metrics.profitFactor === Infinity
                      ? '∞'
                      : metrics.profitFactor.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="wl-bar" aria-label={`${metrics.wins} wins, ${metrics.losses} losses`}>
              <div
                className="wl-win"
                style={{ width: `${metrics.winRate}%` }}
              />
            </div>

            <div className="stats-kv-grid mono">
              <div>
                <span className="kv-label">{t(lang, 'winsLosses')}</span>
                <span className="kv-val">
                  <span className="pos">{metrics.wins}W</span> /{' '}
                  <span className="neg">{metrics.losses}L</span>
                </span>
              </div>
              <div>
                <span className="kv-label">{t(lang, 'expectancy')}</span>
                <span className={`kv-val ${metrics.expectancy >= 0 ? 'pos' : 'neg'}`}>
                  {fmtUsd(metrics.expectancy, true)}
                </span>
              </div>
              <div>
                <span className="kv-label">{t(lang, 'avgWin')}</span>
                <span className="kv-val pos">{fmtUsd(metrics.avgWin)}</span>
              </div>
              <div>
                <span className="kv-label">{t(lang, 'avgLoss')}</span>
                <span className="kv-val neg">-{fmtUsd(metrics.avgLoss)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="chart-empty">{t(lang, 'noTradesChart')}</div>
        )}
      </article>
    </section>
  );
}
