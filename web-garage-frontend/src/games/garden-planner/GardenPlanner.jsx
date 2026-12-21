import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import cropsData from './crops.json';
import { Alert, Button, Card } from '../../components/ui';

function describeMismatch(plant, cond, t) {
  const issues = [];
  if (plant.water > cond.water) {
    issues.push(
      t('games:garden.waterNeedsHigher', { plantWater: plant.water, condWater: cond.water })
    );
  } else if (plant.water < cond.water) {
    issues.push(
      t('games:garden.waterNeedsLower', { plantWater: plant.water, condWater: cond.water })
    );
  }
  if (plant.sun > cond.sun) {
    issues.push(t('games:garden.sunNeedsHigher', { plantSun: plant.sun, condSun: cond.sun }));
  } else if (plant.sun < cond.sun) {
    issues.push(t('games:garden.sunNeedsLower', { condSun: cond.sun }));
  }
  if (Math.abs(plant.wind - cond.wind) >= 2) {
    issues.push(t('games:garden.windMismatch', { plantWind: plant.wind, condWind: cond.wind }));
  }
  return issues.length > 0
    ? issues.join(' ')
    : t('games:garden.wellSuited', { water: cond.water, sun: cond.sun });
}

export function GardenPlanner({ level = 1, lang = 'en', onFinish }) {
  const { t } = useTranslation(['common', 'games', 'a11y']);
  const [sessionId, setSessionId] = useState(null);
  const [allowedSeasons, setAllowedSeasons] = useState(() =>
    level === 1 ? ['spring'] : ['spring', 'summer', 'fall', 'winter']
  );
  const [maxWaterUnits, setMaxWaterUnits] = useState(0);
  const [requireVariety, setRequireVariety] = useState(false);
  const [weatherShift, setWeatherShift] = useState(null);
  const [ruleHint, setRuleHint] = useState(null);
  const [season, setSeason] = useState('spring');
  const [selectedPlant, setSelectedPlant] = useState(() => cropsData.plants.spring[0]);
  const [beds, setBeds] = useState(Array(9).fill(null));
  const [bedNote, setBedNote] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .post('/garden-planner/start', { level })
      .then((res) => {
        if (!active) return;
        setSessionId(res.data?.sessionId || null);
        if (Array.isArray(res.data?.allowedSeasons)) {
          setAllowedSeasons(res.data.allowedSeasons);
          if (!res.data.allowedSeasons.includes('spring') && res.data.allowedSeasons[0]) {
            const firstS = res.data.allowedSeasons[0];
            setSeason(firstS);
            setSelectedPlant(cropsData.plants[firstS][0]);
          }
        }
        setMaxWaterUnits(Number(res.data?.maxWaterUnits) || 0);
        setRequireVariety(Boolean(res.data?.requireVariety));
        setWeatherShift(res.data?.weatherShift || null);
        setRuleHint(res.data?.ruleHint || null);
      })
      .catch(() => {
        if (active) setSessionId(null);
      });
    return () => {
      active = false;
    };
  }, [level]);

  const baseCond = cropsData.conditions[season];
  const cond = useMemo(() => {
    const ws = weatherShift || {};
    return {
      ...baseCond,
      water: Math.max(1, Math.min(5, baseCond.water + (Number(ws.waterDelta) || 0))),
      sun: Math.max(1, Math.min(5, baseCond.sun + (Number(ws.sunDelta) || 0))),
      wind: Math.max(1, Math.min(5, baseCond.wind + (Number(ws.windDelta) || 0))),
    };
  }, [baseCond, weatherShift]);
  const seasonPlants = cropsData.plants[season];
  const waterUsed = beds.reduce((sum, p) => sum + (p?.water || 0), 0);
  const uniqueSpeciesCount = new Set(beds.filter(Boolean).map((p) => p.id)).size;

  const handleSeasonChange = (nextSeason) => {
    setSeason(nextSeason);
    setSelectedPlant(cropsData.plants[nextSeason][0]);
    setBeds(Array(9).fill(null));
    setBedNote(null);
  };

  const plantBed = (idx) => {
    if (!selectedPlant) return;
    const nextBeds = beds.map((b, i) => (i === idx ? selectedPlant : b));
    setBeds(nextBeds);
    setBedNote({
      title: `${selectedPlant.emoji} ${selectedPlant.name}`,
      text: describeMismatch(selectedPlant, cond, t),
    });
  };

  const filledCount = beds.filter(Boolean).length;
  const allFilled = filledCount === 9;

  const avgScore = useMemo(() => {
    const planted = beds.filter(Boolean);
    if (!planted.length) return 0;
    const total = planted.reduce((sum, p) => {
      const diff =
        Math.abs(p.water - cond.water) +
        Math.abs(p.sun - cond.sun) +
        Math.abs(p.wind - cond.wind);
      return sum + Math.max(0, Math.round((1 - diff / 9) * 100));
    }, 0);
    return Math.round(total / planted.length);
  }, [beds, cond]);

  const submitGarden = () => {
    if (!allFilled) return;
    const uniqueUsed = [...new Map(beds.map((p) => [p.id, p])).values()];
    onFinish({
      sessionId,
      level,
      season,
      placements: beds.map((p) => p.id),
      correct: beds.filter(
        (p) =>
          Math.abs(p.water - cond.water) +
            Math.abs(p.sun - cond.sun) +
            Math.abs(p.wind - cond.wind) <=
          3
      ).length,
      total: 9,
      efficiency: avgScore,
      topic: 'biodiversity',
      debrief: uniqueUsed.map((p) => ({
        title: t('games:garden.plantInSeasonTitle', {
          emoji: p.emoji,
          name: p.name,
          season: t(`games:garden.seasons.${season}`, { defaultValue: season }),
        }),
        text: describeMismatch(p, cond, t),
      })),
    });
  };

  return (
    <div className="space-y-4">
      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">{ruleHint?.[lang] || ruleHint?.en}</Alert>
      )}
      <div
        className="flex flex-wrap gap-2"
        role="radiogroup"
        aria-label={t('a11y:games.gardenSeasons')}
      >
        {allowedSeasons.map((s) => {
          const isSelected = season === s;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSeasonChange(s)}
              className={[
                'min-h-11 rounded-control border-2 px-4 py-2 text-sm sm:text-base font-semibold capitalize transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border-subtle bg-surface text-text hover:border-primary/60',
              ].join(' ')}
            >
              {t(`games:garden.seasons.${s}`, { defaultValue: s })}
            </button>
          );
        })}
      </div>

      <Card padding="sm" tone="muted" className="space-y-1">
        <strong className="block text-base text-text">{cond.summary}</strong>
        <span className="text-sm text-text-muted">
          {t('games:garden.statsSummary', {
            water: cond.water,
            sun: cond.sun,
            wind: cond.wind,
            avgScore,
          })}
          {maxWaterUnits > 0
            ? t('games:garden.waterBudgetStat', { used: waterUsed, max: maxWaterUnits })
            : ''}
          {requireVariety
            ? t('games:garden.companionStat', { count: uniqueSpeciesCount })
            : ''}
        </span>
      </Card>

      <div
        className="grid gap-2.5 sm:grid-cols-2"
        role="radiogroup"
        aria-label={t('a11y:games.gardenCrops')}
      >
        {seasonPlants.map((plant) => {
          const isSelected = selectedPlant?.id === plant.id;
          return (
            <button
              key={plant.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setSelectedPlant(plant)}
              className={[
                'flex min-h-11 flex-col gap-1 rounded-control border-2 p-3 text-left transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'border-primary bg-primary-soft text-on-primary-soft'
                  : 'border-border-subtle bg-surface text-text hover:border-primary/60',
              ].join(' ')}
            >
              <strong className="text-sm sm:text-base">
                {plant.emoji} {plant.name}
              </strong>
              <span className="text-xs opacity-90">
                💧{plant.water} ☀️{plant.sun} 💨{plant.wind}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="mx-auto grid max-w-xs grid-cols-3 gap-2.5"
        aria-label={t('a11y:games.gardenBeds')}
      >
        {beds.map((plant, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => plantBed(idx)}
            aria-label={
              plant
                ? t('games:garden.bedOccupiedAria', { number: idx + 1, name: plant.name })
                : t('games:garden.bedEmptyAria', { number: idx + 1 })
            }
            className="flex min-h-20 items-center justify-center rounded-card border-2 border-dashed border-border bg-surface-muted text-2xl font-bold text-text hover:border-primary hover:bg-primary-soft/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {plant ? plant.emoji : '+'}
          </button>
        ))}
      </div>

      {bedNote && (
        <Alert tone="info" title={bedNote.title}>
          {bedNote.text}
        </Alert>
      )}

      <Button variant="primary" onClick={submitGarden} disabled={!allFilled}>
        {allFilled
          ? t('finishSample')
          : t('games:garden.bedsRemaining', { count: 9 - filledCount })}
      </Button>
    </div>
  );
}

export default GardenPlanner;
