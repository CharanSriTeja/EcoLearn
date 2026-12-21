import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { Alert, Badge, Button } from '../../components/ui';

const TRASH_CATALOG = [
  { icon: '🛍️', label: 'Thin Plastic Bag', harm: 'Sea turtles mistake floating plastic bags for jellyfish and swallow them.' },
  { icon: '🥤', label: 'Plastic Cup & Straw', harm: 'Breaks into microplastics that enter filter-feeding shellfish and fish.' },
  { icon: '🕸️', label: 'Discarded Fishing Line', harm: 'Ghost netting entangles dolphins, turtles, and reef fish fins.' },
  { icon: '🍾', label: 'Floating Glass Bottle', harm: 'Broken fragments injure seabed creatures foraging near shallow reefs.' },
  { icon: '🥫', label: 'Corroding Tin Can', harm: 'Sharp edges and paint coatings harm bottom-dwelling crabs and octopuses.' },
  { icon: '🧴', label: 'Chemical/Detergent Bottle', harm: 'Leaks residues that irritate gills and stress nearshore plankton.' },
];

const MARINE_SPECIES = ['🐠', '🐢', '🐙', '🐬', '🦀', '🐟'];

function buildLevelItems(level, trashCountOverride, lifeCountOverride, oilSpillFocus = false) {
  const trashCount = trashCountOverride || 6 + (level - 1) * 2;
  const lifeCount = lifeCountOverride || 4 + (level - 1);
  const catalogPool = oilSpillFocus
    ? [TRASH_CATALOG[2], TRASH_CATALOG[5], ...TRASH_CATALOG]
    : TRASH_CATALOG;
  const trash = Array.from({ length: trashCount }, (_, idx) => {
    const meta = catalogPool[(idx + level) % catalogPool.length];
    return {
      id: `t-${level}-${idx}`,
      ...meta,
      x: 12 + ((idx * 29 + level * 13) % 76),
      y: 15 + ((idx * 37 + level * 19) % 70),
      collected: false,
    };
  });
  const life = Array.from({ length: lifeCount }, (_, idx) => ({
    id: `m-${level}-${idx}`,
    icon: MARINE_SPECIES[(idx + level) % MARINE_SPECIES.length],
    x: 18 + ((idx * 31 + level * 7) % 68),
    y: 20 + ((idx * 41 + level * 11) % 64),
    rescued: false,
  }));
  return { trash, life };
}

export function OceanCleanup({ level = 1, lang = 'en', onFinish }) {
  const { t } = useTranslation(['common', 'games', 'a11y']);
  const [sessionId, setSessionId] = useState(null);
  const [trash, setTrash] = useState([]);
  const [marineLife, setMarineLife] = useState([]);
  const [calmMode, setCalmMode] = useState(false);
  const [driftEnabled, setDriftEnabled] = useState(level >= 3);
  const [capacityLimit, setCapacityLimit] = useState(level === 4 ? 8 : 0);
  const [ruleHint, setRuleHint] = useState(null);
  const [lastFact, setLastFact] = useState(null);
  const [stats, setStats] = useState({
    cleared: 0,
    totalTrash: 0,
    helped: 0,
    totalAnimals: 0,
    seenFacts: {},
  });

  useEffect(() => {
    let active = true;
    async function initOcean() {
      let trashCount;
      let lifeCount;
      let drift = level >= 3;
      let cap = level === 4 ? 8 : 0;
      let oilSpillFocus = level === 5;
      try {
        const res = await api.post('/ocean-cleanup/start', { level });
        if (!active) return;
        setSessionId(res.data?.sessionId || null);
        trashCount = res.data?.trashCount;
        lifeCount = res.data?.lifeCount;
        if (typeof res.data?.driftEnabled === 'boolean') drift = res.data.driftEnabled;
        if (typeof res.data?.capacityLimit === 'number') cap = res.data.capacityLimit;
        if (typeof res.data?.oilSpillFocus === 'boolean') oilSpillFocus = res.data.oilSpillFocus;
        setRuleHint(res.data?.ruleHint || null);
      } catch {
        // Fallback to local generation if offline
      }
      if (!active) return;
      setDriftEnabled(drift);
      setCapacityLimit(cap);
      const { trash: nextTrash, life: nextLife } = buildLevelItems(level, trashCount, lifeCount, oilSpillFocus);
      setTrash(nextTrash);
      setMarineLife(nextLife);
      setStats({
        cleared: 0,
        totalTrash: nextTrash.length,
        helped: 0,
        totalAnimals: nextLife.length,
        seenFacts: {},
      });
    }
    initOcean();
    return () => {
      active = false;
    };
  }, [level]);

  useEffect(() => {
    if (calmMode) return undefined;
    const id = setInterval(() => {
      setMarineLife((prev) =>
        prev.map((m) => ({
          ...m,
          x: Math.max(10, Math.min(88, m.x + (Math.random() - 0.5) * 2)),
          y: Math.max(14, Math.min(84, m.y + (Math.random() - 0.5) * 2)),
        }))
      );
      if (driftEnabled) {
        setTrash((prev) =>
          prev.map((item) =>
            item.collected
              ? item
              : {
                  ...item,
                  x: Math.max(10, Math.min(88, item.x + (Math.random() - 0.5) * 2.5)),
                  y: Math.max(14, Math.min(84, item.y + (Math.random() - 0.5) * 2.5)),
                }
          )
        );
      }
    }, 500);
    return () => clearInterval(id);
  }, [calmMode, driftEnabled]);

  const isInDanger = (life) =>
    trash.some((item) => !item.collected && Math.abs(item.x - life.x) < 12 && Math.abs(item.y - life.y) < 12);

  const collectTrash = (item) => {
    if (item.collected || (capacityLimit > 0 && stats.cleared >= capacityLimit)) return;
    setTrash((prev) => prev.map((x) => (x.id === item.id ? { ...x, collected: true } : x)));
    setLastFact({ label: `${item.icon} ${item.label}`, harm: item.harm });
    setStats((prev) => ({
      ...prev,
      cleared: prev.cleared + 1,
      seenFacts: { ...prev.seenFacts, [item.label]: item.harm },
    }));
  };

  const helpAnimal = (life) => {
    if (life.rescued) return;
    setMarineLife((prev) => prev.map((x) => (x.id === life.id ? { ...x, rescued: true } : x)));
    setLastFact({
      label: t('games:ocean.marineHelpTitle', { icon: life.icon }),
      harm: t('games:ocean.marineHelpText'),
    });
    setStats((prev) => ({ ...prev, helped: prev.helped + 1 }));
  };

  const remainingTrash = trash.filter((x) => !x.collected).length;
  const remainingLife = marineLife.filter((x) => !x.rescued).length;
  const skimmerFull = capacityLimit > 0 && stats.cleared >= capacityLimit;
  const levelDone = trash.length > 0 && (remainingTrash === 0 || skimmerFull) && remainingLife === 0;

  const submitFinal = () => {
    const debrief = Object.entries(stats.seenFacts).map(([label, harm]) => ({
      title: label,
      text: harm,
    }));
    onFinish({
      sessionId,
      level,
      correct: stats.cleared,
      total: Math.max(1, stats.totalTrash),
      animalsHelped: stats.helped,
      totalAnimals: stats.totalAnimals,
      topic: 'water',
      debrief: debrief.length
        ? debrief
        : [{ title: t('games:ocean.defaultDebriefTitle'), text: t('games:ocean.defaultDebriefText') }],
    });
  };

  return (
    <div className="space-y-4">
      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">{ruleHint?.[lang] || ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Badge tone="info">{t('games:ocean.levelBadge', { level })}</Badge>
          <Badge tone="neutral">
            {capacityLimit > 0
              ? t('games:ocean.skimmerCount', { cleared: stats.cleared, limit: capacityLimit })
              : t('games:ocean.trashLeft', { count: remainingTrash })}
          </Badge>
          <Badge tone="primary">{t('games:ocean.animalsLeft', { count: remainingLife })}</Badge>
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text">
          <input
            type="checkbox"
            checked={calmMode}
            onChange={(e) => setCalmMode(e.target.checked)}
            className="h-5 w-5 rounded border-border accent-primary"
          />
          <span>{t('reduceAnimation')}</span>
        </label>
      </div>

      <div
        className="relative h-72 w-full overflow-hidden rounded-card border border-border-subtle bg-info-soft sm:h-80"
        role="region"
        aria-label={t('a11y:games.oceanSector')}
      >
        {trash.map(
          (item) =>
            !item.collected && (
              <button
                key={item.id}
                type="button"
                onClick={() => collectTrash(item)}
                aria-label={t('games:ocean.collectTrashAria', { label: item.label })}
                style={{ '--x': `${item.x}%`, '--y': `${item.y}%` }}
                className="absolute left-[var(--x)] top-[var(--y)] inline-flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/95 text-2xl shadow-eco-sm hover:scale-105 motion-reduce:hover:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden="true">{item.icon}</span>
              </button>
            )
        )}
        {marineLife.map(
          (life) =>
            !life.rescued && (
              <button
                key={life.id}
                type="button"
                onClick={() => helpAnimal(life)}
                aria-label={
                  isInDanger(life)
                    ? t('games:ocean.dangerAnimalAria')
                    : t('games:ocean.safeAnimalAria')
                }
                style={{ '--x': `${life.x}%`, '--y': `${life.y}%` }}
                className={[
                  'absolute left-[var(--x)] top-[var(--y)] inline-flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-surface/95 text-2xl shadow-eco-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isInDanger(life)
                    ? 'border-danger motion-safe:animate-pulse'
                    : 'border-primary',
                ].join(' ')}
              >
                <span aria-hidden="true">{life.icon}</span>
              </button>
            )
        )}
      </div>

      {lastFact && (
        <Alert tone="info" title={lastFact.label}>
          {lastFact.harm}
        </Alert>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          variant={levelDone ? 'primary' : 'secondary'}
          onClick={submitFinal}
        >
          {t('finishSample')}
        </Button>
      </div>
    </div>
  );
}

export default OceanCleanup;
