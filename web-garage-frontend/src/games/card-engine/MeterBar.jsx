import React from 'react';
import { useTranslation } from 'react-i18next';

export function MeterBar({ meters = [] }) {
  const { t } = useTranslation(['games', 'a11y']);
  if (!Array.isArray(meters) || meters.length === 0) {
    return null;
  }

  return (
    <div
      className="grid gap-3 sm:grid-cols-2"
      role="region"
      aria-label={t('a11y:games.meters')}
    >
      {meters.map((meter) => {
        const value = Math.max(0, Math.min(100, Number(meter.value) || 0));
        const healthyMin = meter.healthyMin ?? 35;
        const healthyMax = meter.healthyMax ?? 75;
        const delta = Number(meter.delta) || 0;
        const isCritical = value <= 15 || value >= 90;
        const isOutsideHealthy = value < healthyMin || value > healthyMax;

        const fillToneClass = isCritical
          ? 'bg-danger'
          : isOutsideHealthy
            ? 'bg-warning'
            : 'bg-primary';
        const statusWord = isCritical
          ? t('games:cardEngine.meterStatus.critical')
          : isOutsideHealthy
            ? t('games:cardEngine.meterStatus.caution')
            : t('games:cardEngine.meterStatus.healthy');

        return (
          <div
            key={meter.id}
            className="rounded-control border border-border-subtle bg-surface-muted p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-text">
                {meter.icon && <span aria-hidden="true">{meter.icon}</span>}
                <span>{meter.label}</span>
              </span>
              <span className="inline-flex items-center gap-2 font-bold">
                {delta !== 0 && (
                  <span className={delta > 0 ? 'text-success' : 'text-danger'}>
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                )}
                <span className="text-text">{value}</span>
                <span className="text-xs font-medium text-text-muted">({statusWord})</span>
              </span>
            </div>

            <div
              className="relative h-3 w-full overflow-hidden rounded-badge border border-border-subtle bg-surface forced-colors:border-CanvasText"
              role="progressbar"
              aria-label={meter.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
              aria-valuetext={`${value} (${statusWord})`}
            >
              <div
                style={{
                  '--band-left': `${healthyMin}%`,
                  '--band-width': `${Math.max(0, healthyMax - healthyMin)}%`,
                }}
                className="absolute inset-y-0 left-[var(--band-left)] w-[var(--band-width)] bg-primary/15"
              />
              <div
                style={{ '--value': `${value}%` }}
                className={[
                  'relative h-full w-[var(--value)] rounded-badge transition-[width] duration-200 motion-reduce:transition-none forced-colors:bg-Highlight',
                  fillToneClass,
                ].join(' ')}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default MeterBar;
