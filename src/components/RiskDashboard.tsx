import { AlertTriangle, CheckCircle2, ShieldAlert, Target, TrendingUp } from 'lucide-react';
import { fmtUsd } from '../utils/format';
import { t } from '../i18n';
import type { Account, Lang } from '../types';
import type { RiskMetrics } from '../utils/metrics';

interface RiskDashboardProps {
  lang: Lang;
  account: Account;
  metrics: RiskMetrics;
}

export function RiskDashboard({ lang, account, metrics }: RiskDashboardProps) {
  const ddTone = metrics.ddBreached
    ? 'danger'
    : metrics.historicalBreach || metrics.ddBufferPct < 30
      ? 'warn'
      : 'ok';

  const consTone =
    account.consThr <= 0 || metrics.netPnl <= 0
      ? 'neutral'
      : metrics.consistencyPass
        ? 'ok'
        : 'warn';

  const payoutReached = metrics.payoutProgressPct >= 100;

  return (
    <section className="dashboard-section" aria-label="Prop Firm Risk Dashboard">
      <div className="summary-strip">
        <div className="summary-item">
          <span className="summary-label">{t(lang, 'balance')}</span>
          <span className="summary-value mono">{fmtUsd(metrics.currentBalance)}</span>
        </div>
        <div className="summary-divider" aria-hidden="true" />
        <div className="summary-item">
          <span className="summary-label">{t(lang, 'netPnl')}</span>
          <span
            className={`summary-value mono ${metrics.netPnl > 0 ? 'pos' : metrics.netPnl < 0 ? 'neg' : ''}`}
          >
            {fmtUsd(metrics.netPnl, true)}
          </span>
        </div>
        <div className="summary-divider" aria-hidden="true" />
        <div className="summary-item">
          <span className="summary-label">{t(lang, 'tradesCount')}</span>
          <span className="summary-value mono">{metrics.totalTrades}</span>
        </div>
        <div className="summary-divider" aria-hidden="true" />
        <div className="summary-item">
          <span className="summary-label">{t(lang, 'ddType')}</span>
          <span className="summary-pill mono">
            {account.ddType} · {fmtUsd(account.ddLimit)}
          </span>
        </div>
      </div>

      <div className="risk-grid">
        {/* 1. Distance to Drawdown */}
        <article className={`metric-card tone-${ddTone}`}>
          <div className="metric-head">
            <span className="metric-title">
              <ShieldAlert size={15} />
              {t(lang, 'distToDrawdown')}
            </span>
            <span className="metric-tag mono">{account.ddType}</span>
          </div>
          <div className="metric-main mono">
            {metrics.ddBreached ? t(lang, 'ddBreached') : fmtUsd(metrics.distanceToDrawdown)}
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className={`progress-fill fill-${ddTone}`}
              style={{ width: `${metrics.ddBufferPct.toFixed(1)}%` }}
            />
          </div>
          <div className="metric-foot mono">
            <span>
              {t(lang, 'ddFloor')}: {fmtUsd(metrics.ddFloor)}
            </span>
            <span>
              {t(lang, 'ddPeak')}: {fmtUsd(metrics.peakBalance)}
            </span>
          </div>
          {metrics.projectedFloor !== null && (
            <span className="metric-foot">{t(lang, 'projectedFloor')} {fmtUsd(metrics.projectedFloor)}</span>
          )}
          {metrics.historicalBreach && (
            <strong className="danger-text">{t(lang, 'historicalBreach')}</strong>
          )}
        </article>

        {/* 2. Consistency % */}
        <article className={`metric-card tone-${consTone}`}>
          <div className="metric-head">
            <span className="metric-title">
              <TrendingUp size={15} />
              {t(lang, 'consistencyPct')}
            </span>
            {account.consThr > 0 ? (
              <span className={`status-badge badge-${consTone}`}>
                {metrics.netPnl <= 0 ? t(lang, 'notApplicable') : metrics.consistencyPass ? (
                  <>
                    <CheckCircle2 size={12} /> {t(lang, 'consPass')}
                  </>
                ) : (
                  <>
                    <AlertTriangle size={12} /> {t(lang, 'consWarn')}
                  </>
                )}
              </span>
            ) : (
              <span className="metric-tag">{t(lang, 'consNone')}</span>
            )}
          </div>
          <div className="metric-main mono">
            {account.consThr > 0 && metrics.netPnl > 0
              ? `${metrics.consistencyPct.toFixed(1)}%`
              : '—'}
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className={`progress-fill fill-${consTone}`}
              style={{
                width: `${account.consThr > 0 ? Math.min(100, metrics.consistencyPct).toFixed(1) : 0}%`,
              }}
            />
          </div>
          <div className="metric-foot mono">
            <span>
              {t(lang, 'largestDay')}: {fmtUsd(metrics.largestWinningDay)}
            </span>
            <span>
              {account.consThr > 0 ? `${t(lang, 'consRule')}: ${account.consThr}%` : t(lang, 'consNone')}
            </span>
          </div>
        </article>

        {/* 3. Payout Threshold Progress */}
        <article className={`metric-card tone-${payoutReached ? 'ok' : 'accent'}`}>
          <div className="metric-head">
            <span className="metric-title">
              <Target size={15} />
              {t(lang, 'payoutProgress')}
            </span>
            <span className="metric-tag mono">
              {payoutReached ? t(lang, 'goalReached') : `${metrics.payoutProgressPct.toFixed(0)}%`}
            </span>
          </div>
          <div className="metric-main mono">
            {fmtUsd(Math.max(0, metrics.netPnl))}
            <span className="metric-sub-inline"> / {fmtUsd(metrics.payoutTarget)}</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className={`progress-fill fill-${payoutReached ? 'ok' : 'accent'}`}
              style={{ width: `${metrics.payoutProgressPct.toFixed(1)}%` }}
            />
          </div>
          <div className="metric-foot mono">
            <span>
              {t(lang, 'targetLabel')}: {fmtUsd(metrics.payoutTarget)}
            </span>
            <span>
              {t(lang, 'remaining')}: {fmtUsd(metrics.payoutRemaining)}
            </span>
          </div>
          <span className="metric-foot">{t(lang, 'payoutNote')}</span>
        </article>
      </div>
    </section>
  );
}
