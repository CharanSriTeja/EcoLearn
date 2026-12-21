import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { CardStack } from '../card-engine/CardStack';
import { MeterBar } from '../card-engine/MeterBar';
import { Alert, Badge, Button, Card } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

function findDecidingMeter(meters, collapsedMeter) {
  if (collapsedMeter) return collapsedMeter;
  const entries = Object.entries(meters || {});
  if (entries.length === 0) return 'carbon';
  entries.sort((a, b) => Math.abs(b[1] - 50) - Math.abs(a[1] - 50));
  return entries[0][0];
}

function buildHeadlineDebrief(reflectData, lang, t) {
  const history = reflectData.history || [];
  const decidingMeter = findDecidingMeter(reflectData.meters, reflectData.collapsedMeter);
  const meterLabel = t(`meter_${decidingMeter}`);

  const summaryTitle = reflectData.collapsed
    ? `${t('collapseHeading')}: ${meterLabel} (${reflectData.collapseType})`
    : `${t('decidingMeterHeading')}: ${meterLabel} (${reflectData.meters?.[decidingMeter] ?? 50}/100)`;

  const debrief = [
    {
      title: summaryTitle,
      text: reflectData.correct ? t('reflectionCorrectMsg') : t('reflectionWrongMsg'),
    },
  ];

  const delayedHighlights = history.filter(
    (h) => h.triggeredEvents && h.triggeredEvents.length > 0
  );
  if (delayedHighlights.length > 0) {
    const details = delayedHighlights
      .flatMap((h) =>
        h.triggeredEvents.map((ev) => `${h.year}: ${pickText(ev.sourceChoiceLabel, lang)}`)
      )
      .join(' · ');
    debrief.push({
      title: t('delayedSurprisesTitle'),
      text: details,
    });
  }

  for (const step of history) {
    debrief.push({
      title: `${step.year} — ${pickText(step.choiceLabel, lang)}`,
      text: pickText(step.insight, lang),
    });
  }

  return debrief;
}

export function Headline2050({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [sessionId, setSessionId] = useState(null);
  const [cards, setCards] = useState([]);
  const [startYear, setStartYear] = useState(2025);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [meters, setMeters] = useState({ carbon: 50, livelihoods: 50, water: 50, trust: 50 });
  const [deltas, setDeltas] = useState({});
  const [lastInsight, setLastInsight] = useState('');
  const [triggeredEvents, setTriggeredEvents] = useState([]);
  const [collapseInfo, setCollapseInfo] = useState(null);
  const [reflection, setReflection] = useState(null);
  const [selectedReflectId, setSelectedReflectId] = useState(null);
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [ruleHint, setRuleHint] = useState(null);
  const [healthyRange, setHealthyRange] = useState({ min: 35, max: 75 });
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function startRun() {
      setBusy(true);
      setErrorMsg('');
      try {
        const res = await api.post('/headline2050/start', { level });
        if (!active) return;
        setSessionId(res.data.sessionId);
        setCards(res.data.cards || []);
        setStartYear(res.data.startYear || 2025);
        setMeters(res.data.meters);
        setRuleHint(res.data.ruleHint || null);
        if (res.data.healthyRange) setHealthyRange(res.data.healthyRange);
        setCurrentIndex(0);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err.response?.data?.error || t('submitError'));
      } finally {
        if (active) setBusy(false);
      }
    }
    startRun();
    return () => {
      active = false;
    };
  }, [level, t]);

  const meterItems = useMemo(
    () => [
      { id: 'carbon', label: t('meter_carbon'), icon: '💨', value: meters.carbon, delta: deltas.carbon || 0 },
      { id: 'livelihoods', label: t('meter_livelihoods'), icon: '💼', value: meters.livelihoods, delta: deltas.livelihoods || 0 },
      { id: 'water', label: t('meter_water'), icon: '💧', value: meters.water, delta: deltas.water || 0 },
      { id: 'trust', label: t('meter_trust'), icon: '🤝', value: meters.trust, delta: deltas.trust || 0 },
    ],
    [meters, deltas, t]
  );

  const handleChoice = async (card, choice) => {
    if (busy || !sessionId) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/headline2050/choose', {
        sessionId,
        cardId: card.id,
        choiceId: choice.id,
      });
      const data = res.data;
      setMeters(data.meters);
      setDeltas(data.deltas || {});
      setLastInsight(pickText(data.insight, lang));
      setTriggeredEvents(data.triggeredEvents || []);

      if (data.collapsed) {
        setCollapseInfo({ meter: data.collapsedMeter, type: data.collapseType });
      }
      if (data.readyForReflection && data.reflectionQuestion) {
        setReflection(data.reflectionQuestion);
      } else if (typeof data.currentIndex === 'number') {
        setCurrentIndex(data.currentIndex);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const handleReflectSubmit = async (e) => {
    e.preventDefault();
    if (!selectedReflectId || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/headline2050/reflect', {
        sessionId,
        optionId: selectedReflectId,
      });
      const debrief = buildHeadlineDebrief(res.data, lang, t);
      onFinish({ sessionId, debrief });
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  if (errorMsg && !sessionId) {
    return (
      <div className="space-y-4">
        <Alert tone="danger">{errorMsg}</Alert>
        <Button variant="primary" onClick={onExit}>
          {t('backToGames')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">
          {ruleHint?.[lang] || ruleHint?.en}{' '}
          {t('games:headline.targetBandNote', {
            min: healthyRange.min,
            max: healthyRange.max,
          })}
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-text-muted">
        <Badge tone="primary">
          {t('yearLabel')} {startYear + currentIndex} ({Math.min(currentIndex + 1, cards.length)}/{cards.length || 25})
        </Badge>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-text">
          <input
            type="checkbox"
            checked={animationsEnabled}
            onChange={(e) => setAnimationsEnabled(e.target.checked)}
            className="h-5 w-5 rounded border-border accent-primary"
          />
          <span>{t('enableAnimations')}</span>
        </label>
      </div>

      {!reflection && (
        <CardStack
          cards={cards}
          currentIndex={currentIndex}
          meters={meterItems}
          onChoice={handleChoice}
          lang={lang}
          animationsEnabled={animationsEnabled}
          disabled={busy}
        />
      )}

      {lastInsight && !reflection && (
        <Alert tone="info">
          <strong>{t('lastDecisionInsight')}:</strong> {lastInsight}
        </Alert>
      )}

      {triggeredEvents.length > 0 && !reflection && (
        <Alert tone="warning">
          <strong>{t('delayedConsequenceTriggered')}:</strong>{' '}
          {triggeredEvents.map((ev) => pickText(ev.sourceChoiceLabel, lang)).join(', ')}
        </Alert>
      )}

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      {reflection && (
        <Card as="form" onSubmit={handleReflectSubmit} tone="muted" className="space-y-4">
          <MeterBar meters={meterItems} />
          {collapseInfo && (
            <Alert tone="danger">
              {t('collapseHeading')}: {t(`meter_${collapseInfo.meter}`)} ({collapseInfo.type})
            </Alert>
          )}
          <h3 className="m-0 text-base sm:text-lg font-bold text-text">
            {pickText(reflection.prompt, lang)}
          </h3>
          <div className="grid gap-2.5" role="radiogroup" aria-label={pickText(reflection.prompt, lang)}>
            {(reflection.options || []).map((opt) => {
              const isSelected = selectedReflectId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedReflectId(opt.id)}
                  className={[
                    'min-h-11 rounded-control border-2 px-4 py-3 text-left text-sm sm:text-base transition-colors duration-150 motion-reduce:transition-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary-soft font-semibold text-on-primary-soft'
                      : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                  ].join(' ')}
                >
                  {opt.year ? `${opt.year}: ` : ''}
                  {pickText(opt.label, lang)}
                </button>
              );
            })}
          </div>
          <Button type="submit" variant="primary" disabled={!selectedReflectId || busy}>
            {t('finishSample')}
          </Button>
        </Card>
      )}
    </div>
  );
}

export default Headline2050;
