import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { PredictionPrompt } from '../PredictionPrompt';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function MonsoonAquifer({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [session, setSession] = useState(null);
  const [state, setState] = useState(null);
  const [levers, setLevers] = useState({
    extractionLimit: 'moderate',
    checkDamUpkeep: 'full',
    cropDemand: 'mixed',
  });
  const [needPredict, setNeedPredict] = useState(false);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/monsoon-aquifer/start', { level });
        if (!active) return;
        setSession(res.data);
        setState({
          yearIndex: 0,
          totalYears: res.data.totalYears,
          storageGL: res.data.storageGL,
          farmerResilience: res.data.farmerResilience,
        });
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

  const advanceYear = async () => {
    if (!session || needPredict || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/monsoon-aquifer/step', {
        sessionId: session.sessionId,
        ...levers,
      });
      const data = res.data;
      setState(data);
      const nextHist = [
        ...history,
        {
          title: t('games:monsoon.yearLogTitle', {
            year: data.yearIndex,
            monsoonPct: (data.monsoonIdx * 100).toFixed(0),
            storage: data.storageGL,
          }),
          text: t('games:monsoon.yearLogText', {
            recharge: data.arrivingRecharge,
            draw: data.totalDraw,
            resilience: data.farmerResilience,
          }),
        },
      ];
      setHistory(nextHist);
      if (data.needMidPrediction) setNeedPredict(true);

      if (data.completed) {
        onFinish({
          sessionId: session.sessionId,
          correct: !data.collapsed && data.storageGL >= 30 ? 1 : 0,
          total: 1,
          predictionAccuracy: data.predictionAccuracy || 0,
          efficiency: data.farmerResilience,
          topic: 'water',
          debrief: [
            {
              title: data.collapsed
                ? t('games:monsoon.depletedTitle', { year: data.yearIndex })
                : t('games:monsoon.storageSummaryTitle', {
                    years: session.totalYears,
                    storage: data.storageGL,
                  }),
              text: t('games:monsoon.finalDebriefText', {
                resilience: data.farmerResilience,
                predictionAccuracy: data.predictionAccuracy || 0,
              }),
            },
            ...nextHist.slice(-5),
          ],
        });
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const submitMidPrediction = async (predictedStorage) => {
    setBusy(true);
    setErrorMsg('');
    try {
      await api.post('/monsoon-aquifer/predict', {
        sessionId: session.sessionId,
        predictedStorage,
      });
      setNeedPredict(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  if (!session || !state) {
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

  const belowSafeFloor = state.storageGL < session.minSafeStorageGL;

  return (
    <div className="space-y-5">
      {(session.ruleHint?.[lang] || session.ruleHint?.en) && (
        <Alert tone="info">{session.ruleHint?.[lang] || session.ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="neutral">
          {t('games:monsoon.yearProgress', {
            current: state.yearIndex,
            total: state.totalYears,
          })}
        </Badge>
        <Badge tone="info">
          {t('games:monsoon.safeFloor', { gl: session.minSafeStorageGL })}
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
        <Card
          padding="sm"
          className={
            belowSafeFloor
              ? 'border-danger/40 bg-danger-soft text-on-danger-soft'
              : 'bg-surface-muted border-border-subtle'
          }
        >
          <strong className="block text-xl">{state.storageGL} GL</strong>
          <span className="text-sm">
            {t('games:monsoon.aquiferStock')}{' '}
            {belowSafeFloor ? t('games:monsoon.belowSafeFloor') : t('games:monsoon.safeTag')}
          </span>
        </Card>
        <Card padding="sm" tone="muted">
          <strong className="block text-xl text-text">{state.farmerResilience}%</strong>
          <span className="text-sm text-text-muted">{t('games:monsoon.farmerResilience')}</span>
        </Card>
      </div>

      {needPredict ? (
        <PredictionPrompt
          question={t('games:monsoon.droughtPredictPrompt')}
          mode="slider"
          min={10}
          max={140}
          step={5}
          unit=" GL"
          defaultValue={state.storageGL}
          onPredict={submitMidPrediction}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { key: 'extractionLimit', label: t('games:monsoon.levers.extractionLimit') },
              { key: 'checkDamUpkeep', label: t('games:monsoon.levers.checkDamUpkeep') },
              { key: 'cropDemand', label: t('games:monsoon.levers.cropDemand') },
            ].map(({ key, label }) => (
              <Card key={key} padding="sm" tone="muted">
                <Input
                  as="select"
                  id={`aq-${key}`}
                  label={label}
                  value={levers[key]}
                  onChange={(e) => setLevers((prev) => ({ ...prev, [key]: e.target.value }))}
                >
                  {(session.levers[key] || []).map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {pickText(opt.label, lang)}
                    </option>
                  ))}
                </Input>
              </Card>
            ))}
          </div>

          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          <Button variant="primary" onClick={advanceYear} disabled={busy}>
            {t('games:monsoon.simulateYearBtn', { year: state.yearIndex + 1 })}
          </Button>
        </div>
      )}
    </div>
  );
}

export default MonsoonAquifer;
