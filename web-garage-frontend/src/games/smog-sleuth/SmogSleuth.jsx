import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { PollutionChart } from './PollutionChart';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function SmogSleuth({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [sessionId, setSessionId] = useState(null);
  const [cases, setCases] = useState([]);
  const [ruleHint, setRuleHint] = useState(null);
  const [idx, setIdx] = useState(0);
  const [sourceId, setSourceId] = useState('');
  const [interventionId, setInterventionId] = useState('');
  const [solveResult, setSolveResult] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/smog-sleuth/start', { level });
        if (!active) return;
        setSessionId(res.data.sessionId);
        setCases(res.data.cases || []);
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

  const current = cases[idx] || null;

  const submitCase = async (e) => {
    e.preventDefault();
    if (!current || !sourceId || !interventionId || busy || solveResult) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/smog-sleuth/solve', {
        sessionId,
        scenarioId: current.id,
        sourceId,
        interventionId,
      });
      setSolveResult(res.data);
      setLog((prev) => [
        ...prev,
        {
          title: `${pickText(current.title, lang)} — ${
            res.data.sourceCorrect && res.data.interventionCorrect
              ? t('games:smog.fullDiagnosis')
              : t('games:smog.needsReview')
          }`,
          text: pickText(res.data.explanation, lang),
          fullCorrect: res.data.sourceCorrect && res.data.interventionCorrect,
        },
      ]);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const handleNext = () => {
    if (solveResult?.completed || idx >= cases.length - 1) {
      const correct = log.filter((x) => x.fullCorrect).length;
      onFinish({
        sessionId,
        correct,
        total: cases.length,
        topic: 'pollution',
        debrief: log.map(({ title, text }) => ({ title, text })),
      });
      return;
    }
    setIdx((i) => i + 1);
    setSourceId('');
    setInterventionId('');
    setSolveResult(null);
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
          {t('caseLabel')} {idx + 1} / {cases.length}
        </Badge>
        <Badge tone="info">{current.season}</Badge>
      </div>

      <Alert tone="info" title={t('games:smog.illustrativeData')}>
        {pickText(current.disclaimer, lang)}
      </Alert>

      <Card padding="sm" tone="muted" className="space-y-1">
        <strong className="block text-base text-text">{pickText(current.title, lang)}</strong>
        <p className="m-0 text-sm text-text-muted">{current.windNote}</p>
      </Card>

      <PollutionChart series={current.series} />

      <form onSubmit={submitCase} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            as="select"
            id="smog-source"
            label={t('games:smog.sourceLabel')}
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            disabled={Boolean(solveResult)}
            required
          >
            <option value="">{t('games:smog.sourcePlaceholder')}</option>
            {current.sources.map((s) => (
              <option key={s.id} value={s.id}>
                {pickText(s.label, lang)}
              </option>
            ))}
          </Input>

          <Input
            as="select"
            id="smog-intervention"
            label={t('games:smog.interventionLabel')}
            value={interventionId}
            onChange={(e) => setInterventionId(e.target.value)}
            disabled={Boolean(solveResult)}
            required
          >
            <option value="">{t('games:smog.interventionPlaceholder')}</option>
            {current.interventions.map((iv) => (
              <option key={iv.id} value={iv.id}>
                {pickText(iv.label, lang)}
              </option>
            ))}
          </Input>
        </div>

        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

        {!solveResult ? (
          <Button type="submit" variant="primary" disabled={busy || !sourceId || !interventionId}>
            {t('games:smog.submitDiagnosisBtn')}
          </Button>
        ) : (
          <Alert
            tone={solveResult.sourceCorrect && solveResult.interventionCorrect ? 'success' : 'warning'}
            title={`${
              solveResult.sourceCorrect
                ? t('games:smog.sourceRight')
                : t('games:smog.sourceWrong')
            } · ${
              solveResult.interventionCorrect
                ? t('games:smog.interventionRight')
                : t('games:smog.interventionWrong')
            }`}
          >
            <p className="m-0 mb-3 text-sm sm:text-base">
              {pickText(solveResult.explanation, lang)}
            </p>
            <Button variant="primary" onClick={handleNext}>
              {solveResult.completed || idx >= cases.length - 1 ? t('finishSample') : t('nextCase')}
            </Button>
          </Alert>
        )}
      </form>
    </div>
  );
}

export default SmogSleuth;
