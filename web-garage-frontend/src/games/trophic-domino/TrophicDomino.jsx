import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { FoodWebSvg } from './FoodWebSvg';
import { Alert, Badge, Button, Card } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function TrophicDomino({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [session, setSession] = useState(null);
  const [phase, setPhase] = useState('predict'); // 'predict' | 'intervene'
  const [predictions, setPredictions] = useState({});
  const [populations, setPopulations] = useState({});
  const [predSummary, setPredSummary] = useState(null);
  const [selectedInterventions, setSelectedInterventions] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/trophic-domino/start', { level });
        if (!active) return;
        setSession(res.data);
        setPopulations(Object.fromEntries((res.data.species || []).map((s) => [s.id, s.pop])));
      } catch (err) {
        if (!active) return;
        setErrorMsg(err.response?.data?.error || t('submitError'));
      } finally {
        if (active) setBusy(false);
      }
    }
    start();
    return () => {
      active = false;
    };
  }, [level, t]);

  const nonShockSpecies = (session?.species || []).filter(
    (s) => s.id !== session?.shock?.speciesId
  );

  const allPredicted =
    nonShockSpecies.length > 0 && nonShockSpecies.every((s) => Boolean(predictions[s.id]));

  const lockPredictions = async () => {
    if (!allPredicted || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/trophic-domino/predict', {
        sessionId: session.sessionId,
        predictions,
      });
      setPopulations(res.data.currentPopulations);
      setPredSummary(res.data);
      setPhase('intervene');
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const maxInterventions = session?.maxInterventions || 2;
  const toggleIntervention = (id) => {
    setSelectedInterventions((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (maxInterventions === 1) return [id];
      if (prev.length >= maxInterventions) return [prev[prev.length - 1], id];
      return [...prev, id];
    });
  };

  const runInterventions = async () => {
    if (selectedInterventions.length === 0 || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/trophic-domino/intervene', {
        sessionId: session.sessionId,
        interventionIds: selectedInterventions,
      });
      const data = res.data;
      onFinish({
        sessionId: session.sessionId,
        correct: data.healthyCount,
        total: data.totalSpecies,
        predictionAccuracy: data.predictionAccuracy,
        efficiency: data.stabilityPct,
        topic: 'biodiversity',
        debrief: [
          {
            title: t('games:trophic.calibrationTitle', {
              accuracy: data.predictionAccuracy,
              hits: predSummary?.hits ?? 0,
              total: predSummary?.totalPredicted ?? 0,
            }),
            text: nonShockSpecies
              .map((sp) =>
                t('games:trophic.predictedObservedText', {
                  species: pickText(sp.name, lang),
                  predicted: t(`games:trophic.directions.${predictions[sp.id]}`, {
                    defaultValue: predictions[sp.id],
                  }),
                  observed: t(`games:trophic.directions.${predSummary?.actualDirections?.[sp.id]}`, {
                    defaultValue: predSummary?.actualDirections?.[sp.id],
                  }),
                })
              )
              .join(' · '),
          },
          {
            title: t('games:trophic.stabilityTitle', {
              healthy: data.healthyCount,
              total: data.totalSpecies,
            }),
            text: t('games:trophic.survivalSummary', {
              count: selectedInterventions.length,
              stability: data.stabilityPct,
            }),
          },
        ],
      });
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <div className="space-y-4">
        {errorMsg ? (
          <Alert tone="danger">{errorMsg}</Alert>
        ) : (
          <p className="m-0 text-base text-text-muted">{t('loadingGame')}</p>
        )}
        {errorMsg && (
          <Button variant="secondary" onClick={onExit}>
            {t('exit')}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {(session.ruleHint?.[lang] || session.ruleHint?.en) && (
        <Alert tone="info">{session.ruleHint?.[lang] || session.ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-base text-text">{pickText(session.title, lang)}</strong>
        <Badge tone="info">
          {phase === 'predict' ? t('games:trophic.stepPredict') : t('games:trophic.stepIntervene')}
        </Badge>
      </div>

      <Alert tone="warning" title={t('games:trophic.disturbanceTitle')}>
        {pickText(session.shock.description, lang)}
      </Alert>

      <FoodWebSvg
        species={session.species}
        edges={session.edges}
        populations={populations}
        shockSpeciesId={session.shock.speciesId}
        lang={lang}
      />

      {phase === 'predict' ? (
        <Card tone="muted" className="space-y-4">
          <p className="m-0 text-sm sm:text-base font-semibold text-text">
            {t('games:trophic.predictHeading')}
          </p>
          <div className="space-y-3">
            {nonShockSpecies.map((sp) => (
              <div
                key={sp.id}
                className="flex flex-col gap-2 rounded-control border border-border-subtle bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-semibold text-text">
                  <span aria-hidden="true">{sp.icon}</span> {pickText(sp.name, lang)}
                </span>
                <div
                  className="flex flex-wrap gap-2"
                  role="radiogroup"
                  aria-label={pickText(sp.name, lang)}
                >
                  {['boom', 'stable', 'crash'].map((dir) => {
                    const isSelected = predictions[sp.id] === dir;
                    return (
                      <button
                        key={dir}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setPredictions((p) => ({ ...p, [sp.id]: dir }))}
                        className={[
                          'min-h-11 rounded-control border px-3.5 py-2 text-sm font-semibold capitalize transition-colors duration-150 motion-reduce:transition-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isSelected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-border bg-surface text-text hover:bg-surface-muted',
                        ].join(' ')}
                      >
                        {t(`games:trophic.directions.${dir}`, { defaultValue: dir })}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
          <Button variant="primary" onClick={lockPredictions} disabled={!allPredicted || busy}>
            {t('predictionSubmit')}
          </Button>
        </Card>
      ) : (
        <Card tone="muted" className="space-y-4">
          <Alert tone="info">
            {t('games:trophic.predictionScorePrefix')} <strong>{predSummary?.predictionAccuracy}%</strong>.{' '}
            {t('games:trophic.chooseInterventions', { count: maxInterventions })}
          </Alert>
          <div className="grid gap-2.5">
            {session.interventions.map((iv) => {
              const active = selectedInterventions.includes(iv.id);
              return (
                <button
                  key={iv.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleIntervention(iv.id)}
                  className={[
                    'min-h-11 rounded-control border-2 px-4 py-3 text-left text-sm sm:text-base font-semibold transition-colors duration-150 motion-reduce:transition-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                  ].join(' ')}
                >
                  {active ? '✓ ' : ''}
                  {pickText(iv.label, lang)}
                </button>
              );
            })}
          </div>
          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
          <Button
            variant="primary"
            onClick={runInterventions}
            disabled={selectedInterventions.length === 0 || busy}
          >
            {t('games:trophic.submitInterveneBtn')}
          </Button>
        </Card>
      )}
    </div>
  );
}

export default TrophicDomino;
