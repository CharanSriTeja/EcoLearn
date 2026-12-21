import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { formatNumber } from '../../i18n/formatters';
import { PredictionPrompt } from '../PredictionPrompt';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function HiddenWater({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [session, setSession] = useState(null);
  const [phase, setPhase] = useState('predict'); // 'predict' | 'plan'
  const [itemIdx, setItemIdx] = useState(0);
  const [reveal, setReveal] = useState(null);
  const [predLog, setPredLog] = useState([]);
  const [plots, setPlots] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/hidden-water/start', { level });
        if (!active) return;
        setSession(res.data);
        const firstCrop = res.data.crops?.[0]?.id || '';
        setPlots(Array(res.data.scenario?.plots || 4).fill(firstCrop));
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

  const handlePredict = async (predictedLiters) => {
    const item = session.items[itemIdx];
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/hidden-water/predict', {
        sessionId: session.sessionId,
        itemId: item.id,
        predictedLiters,
      });
      setReveal(res.data);
      setPredLog((prev) => [
        ...prev,
        {
          title: t('games:hiddenWater.debriefItemTitle', {
            icon: item.icon,
            name: pickText(item.name, lang),
            liters: formatNumber(res.data.actualLiters, lang),
          }),
          text: t('games:hiddenWater.debriefItemText', {
            liters: formatNumber(predictedLiters, lang),
            accuracy: res.data.accuracyPct,
            explanation: pickText(res.data.explanation, lang),
          }),
        },
      ]);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const handleNextItem = () => {
    setReveal(null);
    if (itemIdx >= session.items.length - 1) {
      setPhase('plan');
    } else {
      setItemIdx((i) => i + 1);
    }
  };

  const handlePlotChange = (plotIndex, cropId) => {
    setPlots((prev) => prev.map((val, idx) => (idx === plotIndex ? cropId : val)));
  };

  const submitPlan = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/hidden-water/plan', {
        sessionId: session.sessionId,
        cropIds: plots,
      });
      const data = res.data;
      onFinish({
        sessionId: session.sessionId,
        correct: data.targetsMet ? 1 : 0,
        total: 1,
        predictionAccuracy: data.predictionAccuracy,
        efficiency: data.waterEfficiency,
        topic: 'water',
        debrief: [
          {
            title: data.targetsMet
              ? t('games:hiddenWater.targetsMetTitle')
              : t('games:hiddenWater.targetsMissedTitle'),
            text: t('games:hiddenWater.planDebriefText', {
              waterUsed: data.totals.waterKL,
              waterBudget: data.scenario.rainfallBudgetKL,
              calories: data.totals.caloriesKcal,
              calorieTarget: data.scenario.calorieTargetKcal,
              income: formatNumber(data.totals.incomeINR, lang),
              incomeTarget: formatNumber(data.scenario.incomeTargetINR, lang),
            }),
          },
          ...predLog,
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

  if (phase === 'predict') {
    const item = session.items[itemIdx];
    return (
      <div className="space-y-4">
        {(session.ruleHint?.[lang] || session.ruleHint?.en) && (
          <Alert tone="info">{session.ruleHint?.[lang] || session.ruleHint?.en}</Alert>
        )}
        <Badge tone="info">
          {t('games:hiddenWater.phase1Badge', {
            current: itemIdx + 1,
            total: session.items.length,
          })}
        </Badge>
        {!reveal ? (
          <PredictionPrompt
            key={item.id}
            question={t('games:hiddenWater.predictPrompt', {
              icon: item.icon,
              name: pickText(item.name, lang),
            })}
            mode="slider"
            min={item.minSlider}
            max={item.maxSlider}
            step={item.step}
            unit=" L"
            onPredict={handlePredict}
          />
        ) : (
          <Card tone="muted" className="space-y-3" role="status" aria-live="polite">
            <strong className="block text-base text-text">
              {t('games:hiddenWater.illustrativeFootprint', {
                icon: item.icon,
                name: pickText(item.name, lang),
                liters: formatNumber(reveal.actualLiters, lang),
              })}
            </strong>
            <p className="m-0 text-sm font-semibold text-primary">
              {t('games:hiddenWater.yourPrediction', {
                liters: formatNumber(reveal.predictedLiters, lang),
                accuracy: reveal.accuracyPct,
              })}
            </p>
            <p className="m-0 text-sm text-text-muted">{pickText(reveal.explanation, lang)}</p>
            <Button variant="primary" onClick={handleNextItem}>
              {itemIdx >= session.items.length - 1
                ? t('games:hiddenWater.startPhase2')
                : t('nextItem')}
            </Button>
          </Card>
        )}
        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
      </div>
    );
  }

  const cropsById = Object.fromEntries(session.crops.map((c) => [c.id, c]));
  const liveTotals = plots.reduce(
    (acc, id) => {
      const c = cropsById[id];
      if (!c) return acc;
      return {
        waterKL: acc.waterKL + c.waterKL,
        caloriesKcal: acc.caloriesKcal + c.caloriesKcal,
        incomeINR: acc.incomeINR + c.incomeINR,
      };
    },
    { waterKL: 0, caloriesKcal: 0, incomeINR: 0 }
  );
  const sc = session.scenario;
  const waterOver = liveTotals.waterKL > sc.rainfallBudgetKL;
  const calUnder = liveTotals.caloriesKcal < sc.calorieTargetKcal;
  const incomeUnder = liveTotals.incomeINR < sc.incomeTargetINR;

  return (
    <div className="space-y-5">
      <Badge tone="info">
        {t('games:hiddenWater.phase2Badge', { plots: sc.plots })}
      </Badge>

      <div className="grid gap-3 sm:grid-cols-3" aria-live="polite">
        <Card
          padding="sm"
          className={
            waterOver
              ? 'border-danger/40 bg-danger-soft text-on-danger-soft'
              : 'border-success/40 bg-success-soft text-on-success-soft'
          }
        >
          <strong className="block text-base">
            {t('games:hiddenWater.waterBudgetValue', {
              used: liveTotals.waterKL,
              budget: sc.rainfallBudgetKL,
            })}
          </strong>
          <span className="text-xs font-semibold">
            {t('games:hiddenWater.waterBudgetLabel', {
              status: waterOver
                ? t('games:hiddenWater.overBudget')
                : t('games:hiddenWater.withinBudget'),
            })}
          </span>
        </Card>

        <Card
          padding="sm"
          className={
            calUnder
              ? 'border-danger/40 bg-danger-soft text-on-danger-soft'
              : 'border-success/40 bg-success-soft text-on-success-soft'
          }
        >
          <strong className="block text-base">
            {liveTotals.caloriesKcal} / {sc.calorieTargetKcal}
          </strong>
          <span className="text-xs font-semibold">
            {t('games:hiddenWater.calorieTargetLabel', {
              status: calUnder
                ? t('games:hiddenWater.belowTarget')
                : t('games:hiddenWater.targetMet'),
            })}
          </span>
        </Card>

        <Card
          padding="sm"
          className={
            incomeUnder
              ? 'border-danger/40 bg-danger-soft text-on-danger-soft'
              : 'border-success/40 bg-success-soft text-on-success-soft'
          }
        >
          <strong className="block text-base">
            ₹{formatNumber(liveTotals.incomeINR, lang)} / ₹{formatNumber(sc.incomeTargetINR, lang)}
          </strong>
          <span className="text-xs font-semibold">
            {t('games:hiddenWater.villageIncomeLabel', {
              status: incomeUnder
                ? t('games:hiddenWater.belowTarget')
                : t('games:hiddenWater.targetMet'),
            })}
          </span>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {plots.map((cropId, idx) => (
          <Card key={idx} padding="sm" tone="muted">
            <Input
              as="select"
              id={`hw-plot-${idx}`}
              label={t('games:hiddenWater.plotLabel', { number: idx + 1 })}
              value={cropId}
              onChange={(e) => handlePlotChange(idx, e.target.value)}
            >
              {session.crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {pickText(c.name, lang)} ({c.waterKL} kL · ₹{(c.incomeINR / 1000).toFixed(0)}k)
                </option>
              ))}
            </Input>
          </Card>
        ))}
      </div>

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      <Button variant="primary" onClick={submitPlan} disabled={busy}>
        {t('games:hiddenWater.submitBtn')}
      </Button>
    </div>
  );
}

export default HiddenWater;
