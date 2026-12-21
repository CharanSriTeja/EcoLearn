import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

const POLLUTANTS = [
  {
    key: 'PM25',
    label: 'PM2.5',
    strokeClass: 'stroke-chart-5',
    btnOnClass: 'border-chart-5 bg-chart-5 text-on-primary',
    btnOffClass: 'border-chart-5 bg-surface text-chart-5',
  },
  {
    key: 'PM10',
    label: 'PM10',
    strokeClass: 'stroke-chart-2',
    btnOnClass: 'border-chart-2 bg-chart-2 text-on-warning',
    btnOffClass: 'border-chart-2 bg-surface text-chart-2',
  },
  {
    key: 'NO2',
    label: 'NO2',
    strokeClass: 'stroke-chart-1',
    btnOnClass: 'border-chart-1 bg-chart-1 text-on-accent',
    btnOffClass: 'border-chart-1 bg-surface text-chart-1',
  },
  {
    key: 'SO2',
    label: 'SO2',
    strokeClass: 'stroke-chart-4',
    btnOnClass: 'border-chart-4 bg-chart-4 text-on-primary',
    btnOffClass: 'border-chart-4 bg-surface text-chart-4',
  },
  {
    key: 'O3',
    label: 'O3',
    strokeClass: 'stroke-chart-3',
    btnOnClass: 'border-chart-3 bg-chart-3 text-on-primary',
    btnOffClass: 'border-chart-3 bg-surface text-chart-3',
  },
];

export function PollutionChart({ series = {} }) {
  const { t } = useTranslation(['a11y', 'games']);
  const [visible, setVisible] = useState(() => new Set(['PM25', 'PM10', 'NO2', 'SO2', 'O3']));

  const toggle = (key) => {
    setVisible((prev) => {
      const next = new Set(prev);
      if (next.has(key) && next.size > 1) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const activeKeys = POLLUTANTS.filter((p) => visible.has(p.key));
  const maxVal = Math.max(100, ...activeKeys.flatMap((p) => series[p.key] || [0]));

  const width = 420;
  const height = 180;
  const padL = 32;
  const padB = 22;
  const plotW = width - padL - 12;
  const plotH = height - padB - 12;

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label={t('a11y:games.smogToggleCurves')}
      >
        {POLLUTANTS.map((p) => {
          const on = visible.has(p.key);
          return (
            <button
              key={p.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p.key)}
              className={[
                'min-h-11 rounded-badge border-2 px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                on ? p.btnOnClass : p.btnOffClass,
              ].join(' ')}
            >
              {on ? '✓ ' : ''}
              {p.label}
            </button>
          );
        })}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t('a11y:games.smogChartLabel')}
        className="h-auto w-full rounded-control border border-border-subtle bg-surface-muted"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = 12 + plotH * (1 - frac);
          return (
            <g key={frac}>
              <line
                x1={padL}
                y1={y}
                x2={width - 12}
                y2={y}
                className="stroke-border-subtle"
                strokeDasharray="3,3"
              />
              <text x={padL - 4} y={y + 3} textAnchor="end" fontSize="9" className="fill-text-muted">
                {Math.round(maxVal * frac)}
              </text>
            </g>
          );
        })}

        {[0, 6, 12, 18, 23].map((hr) => {
          const x = padL + (hr / 23) * plotW;
          return (
            <text key={hr} x={x} y={height - 6} textAnchor="middle" fontSize="9" className="fill-text-muted">
              {t('games:smog.hourLabel', { hour: hr })}
            </text>
          );
        })}

        {activeKeys.map((p) => {
          const vals = series[p.key] || [];
          const pts = vals
            .map((v, hr) => {
              const x = padL + (hr / Math.max(1, vals.length - 1)) * plotW;
              const y = 12 + plotH * (1 - v / maxVal);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polyline
              key={p.key}
              fill="none"
              className={p.strokeClass}
              strokeWidth="2.2"
              points={pts}
            />
          );
        })}
      </svg>
    </div>
  );
}

export default PollutionChart;
