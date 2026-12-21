import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { PredictionPrompt } from '../PredictionPrompt';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function CarbonXray({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [sessionId, setSessionId] = useState(null);
  const [products, setProducts] = useState([]);
  const [ruleHint, setRuleHint] = useState(null);
  const [idx, setIdx] = useState(0);
  const [predictedKg, setPredictedKg] = useState(null);
  const [scopes, setScopes] = useState({});
  const [hotspotId, setHotspotId] = useState('');
  const [result, setResult] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/carbon-xray/start', { level });
        if (!active) return;
        setSessionId(res.data.sessionId);
        setProducts(res.data.products || []);
        setRuleHint(res.data.ruleHint || null);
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

  const current = products[idx] || null;
  const allScoped =
    current && current.activities.every((a) => ['scope1', 'scope2', 'scope3'].includes(scopes[a.id]));

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!current || predictedKg === null || !allScoped || !hotspotId || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/carbon-xray/analyze', {
        sessionId,
        productId: current.id,
        predictedKg,
        scopeAssignments: scopes,
        hotspotId,
      });
      setResult(res.data);
      setLog((prev) => [
        ...prev,
        {
          title: t('games:carbonXray.debriefTitle', {
            icon: current.icon,
            name: pickText(current.name, lang),
            kg: res.data.actualKg,
          }),
          text: t('games:carbonXray.debriefText', {
            guessAccuracy: res.data.guessAccuracy,
            scopeAccuracy: res.data.scopeAccuracy,
            explanation: pickText(res.data.explanation, lang),
          }),
          hotspotHit: res.data.hotspotCorrect,
        },
      ]);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const handleNext = () => {
    if (result?.completed || idx >= products.length - 1) {
      onFinish({
        sessionId,
        correct: log.filter((l) => l.hotspotHit).length,
        total: products.length,
        topic: 'climate',
        debrief: log.map(({ title, text }) => ({ title, text })),
      });
      return;
    }
    setIdx((i) => i + 1);
    setPredictedKg(null);
    setScopes({});
    setHotspotId('');
    setResult(null);
  };

  if (!current) {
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
      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">{ruleHint?.[lang] || ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="neutral">
          {t('games:carbonXray.productProgress', { current: idx + 1, total: products.length })}
        </Badge>
        <span className="text-base font-bold text-text">
          <span aria-hidden="true">{current.icon}</span> {pickText(current.name, lang)}
        </span>
      </div>

      {predictedKg === null ? (
        <PredictionPrompt
          key={current.id}
          question={t('games:carbonXray.predictPrompt', { product: pickText(current.name, lang) })}
          mode="slider"
          min={current.minSlider}
          max={current.maxSlider}
          step={current.step}
          unit=" kgCO₂e"
          onPredict={(val) => setPredictedKg(val)}
        />
      ) : !result ? (
        <form onSubmit={handleAnalyze} className="space-y-4">
          <Alert tone="info">
            {t('games:carbonXray.estimatedTotalPrefix')} <strong>{predictedKg} kgCO₂e</strong>.{' '}
            {t('games:carbonXray.scopeGuidance')}
          </Alert>

          <div className="space-y-3">
            {current.activities.map((act) => (
              <Card key={act.id} padding="sm" tone="muted" className="space-y-2.5">
                <div className="text-sm sm:text-base font-semibold text-text">
                  {pickText(act.label, lang)}
                </div>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="radiogroup"
                  aria-label={pickText(act.label, lang)}
                >
                  {['scope1', 'scope2', 'scope3'].map((sc) => {
                    const isSelected = scopes[act.id] === sc;
                    return (
                      <button
                        key={sc}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setScopes((p) => ({ ...p, [act.id]: sc }))}
                        className={[
                          'min-h-11 rounded-control border px-3 py-2 text-xs sm:text-sm font-bold uppercase transition-colors duration-150 motion-reduce:transition-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isSelected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-border bg-surface text-text hover:bg-surface-muted',
                        ].join(' ')}
                      >
                        {sc}
                      </button>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>

          <Input
            as="select"
            id="carbon-xray-hotspot"
            label={t('games:carbonXray.hotspotLabel')}
            value={hotspotId}
            onChange={(e) => setHotspotId(e.target.value)}
            required
          >
            <option value="">{t('games:carbonXray.hotspotPlaceholder')}</option>
            {current.activities.map((act) => (
              <option key={act.id} value={act.id}>
                {pickText(act.label, lang)}
              </option>
            ))}
          </Input>

          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          <Button type="submit" variant="primary" disabled={busy || !allScoped || !hotspotId}>
            {t('games:carbonXray.submitBtn')}
          </Button>
        </form>
      ) : (
        <Card tone="muted" className="space-y-3" role="status" aria-live="polite">
          <strong className="block text-base text-text">
            {t('games:carbonXray.illustrativeTotal', { kg: result.actualKg })}
          </strong>
          <div className="space-y-1.5">
            {result.breakdown.map((b) => (
              <div key={b.id} className="rounded-control border border-border-subtle bg-surface px-3 py-2 text-sm">
                <span>
                  {b.correct ? '✅' : '❌'} {b.scope.toUpperCase()} ({b.sharePct}%) — {pickText(b.label, lang)}
                </span>
              </div>
            ))}
          </div>
          <p className="m-0 text-sm text-text-muted">{pickText(result.explanation, lang)}</p>
          <Button variant="primary" onClick={handleNext}>
            {result.completed || idx >= products.length - 1
              ? t('finishSample')
              : t('games:carbonXray.nextProduct')}
          </Button>
        </Card>
      )}
    </div>
  );
}

export default CarbonXray;
