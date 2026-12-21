import React from 'react';
import { useTranslation } from 'react-i18next';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function FoodWebSvg({
  species = [],
  edges = [],
  populations = {},
  shockSpeciesId,
  lang = 'en',
}) {
  const { t } = useTranslation('a11y');
  const byId = Object.fromEntries(species.map((s) => [s.id, s]));

  return (
    <svg
      viewBox="0 0 400 280"
      role="img"
      aria-label={t('games.foodWebGraph')}
      className="h-auto w-full rounded-card border border-border-subtle bg-surface-muted"
    >
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 z" fill="#64748b" />
        </marker>
      </defs>

      {edges.map((edge, idx) => {
        const from = byId[edge.from];
        const to = byId[edge.to];
        if (!from || !to) return null;
        return (
          <line
            key={idx}
            x1={from.x * 4}
            y1={from.y * 2.6 + 12}
            x2={to.x * 4}
            y2={to.y * 2.6 + 12}
            stroke="#94a3b8"
            strokeWidth="2"
            markerEnd="url(#arrow)"
          />
        );
      })}

      {species.map((sp) => {
        const cx = sp.x * 4;
        const cy = sp.y * 2.6 + 12;
        const pop = populations[sp.id] ?? sp.pop;
        const isShocked = sp.id === shockSpeciesId;
        const fill = pop < 25 ? '#fee2e2' : pop > 85 ? '#fef3c7' : '#dcfce7';
        const stroke = isShocked ? '#b91c1c' : pop < 25 ? '#dc2626' : '#15803d';
        const shortName = pickText(sp.name, lang).slice(0, 14);
        return (
          <g key={sp.id}>
            <circle cx={cx} cy={cy} r="17" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <text x={cx} y={cy + 5} textAnchor="middle" fontSize="14">
              {sp.icon}
            </text>
            <text
              x={cx}
              y={cy + 29}
              textAnchor="middle"
              fontSize="9.5"
              className="fill-text font-semibold"
            >
              {shortName} ({pop})
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default FoodWebSvg;
