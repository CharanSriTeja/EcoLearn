import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { Alert, Badge, Button, Card } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

const OUTCOME_TONE_CLASSES = {
  optimal: 'border-success/40 bg-success-soft text-on-success-soft',
  partial: 'border-warning/40 bg-warning-soft text-on-warning-soft',
  washed: 'border-danger/40 bg-danger-soft text-on-danger-soft',
};

export function MangroveShield({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [session, setSession] = useState(null);
  const [steps, setSteps] = useState([]);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [waveResult, setWaveResult] = useState(null);
  const [animating, setAnimating] = useState(false);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/mangrove-shield/start', { level });
        if (!active) return;
        setSession(res.data);
        setSteps(res.data.steps || []);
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

  const moveStep = (index, delta) => {
    if (waveResult || busy) return;
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const copy = [...steps];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSteps(copy);
  };

  const runWaveTest = async () => {
    if (!session || waveResult || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/mangrove-shield/test-wave', {
        sessionId: session.sessionId,
        stepOrder: steps.map((s) => s.id),
      });
      setWaveResult(res.data);
      if (!reduceMotion) {
        setAnimating(true);
        setTimeout(() => setAnimating(false), 1200);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const finishRun = () => {
    if (!waveResult) return;
    onFinish({
      sessionId: session.sessionId,
      correct: waveResult.orderScore,
      total: 100,
      efficiency: waveResult.survivalPct,
      topic: 'biodiversity',
      debrief: [
        {
          title: t('games:mangrove.debriefTitle', { pct: waveResult.survivalPct }),
          text: t('games:mangrove.debriefText', {
            before: waveResult.waveHeightBefore,
            after: waveResult.waveHeightAfter,
          }),
        },
        ...(waveResult.stepOutcomes || []).map((st) => ({
          title: t('games:mangrove.stepOutcomeTitle', {
            icon: st.icon,
            pos: st.placedPosition,
            title: pickText(st.title, lang),
            status: st.status,
            ideal: st.idealOrder,
          }),
          text: pickText(st.why, lang),
        })),
      ],
    });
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong className="text-base text-text">{pickText(session.title, lang)}</strong>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text">
          <input
            type="checkbox"
            checked={reduceMotion}
            onChange={(e) => setReduceMotion(e.target.checked)}
            className="h-5 w-5 rounded border-border accent-primary"
          />
          <span>{t('reduceAnimation')}</span>
        </label>
      </div>

      <p className="m-0 text-sm sm:text-base text-text-muted">
        {pickText(session.cycloneContext, lang)}
      </p>

      <Card
        tone="muted"
        aria-live="polite"
        className={[
          'space-y-2 border-accent/40 bg-info-soft text-on-info-soft',
          animating && !reduceMotion ? 'motion-safe:animate-pulse' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="text-base font-bold">
          <span aria-hidden="true">🌊</span> {t('games:mangrove.cycloneSurgePrefix')}{' '}
          {waveResult
            ? `${waveResult.waveHeightBefore}m → ${waveResult.waveHeightAfter}m`
            : t('games:mangrove.incoming')}
        </div>
        {waveResult && (
          <div className="text-sm font-semibold">
            {t('games:mangrove.survivalLabel')} <strong>{waveResult.survivalPct}%</strong> ·{' '}
            {t('games:mangrove.sequenceScoreLabel')} <strong>{waveResult.orderScore}%</strong>
          </div>
        )}
      </Card>

      {!waveResult ? (
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {steps.map((step, idx) => (
            <li
              key={step.id}
              className="flex items-center justify-between gap-3 rounded-control border border-border-subtle bg-surface p-3 shadow-eco-sm"
            >
              <div className="flex min-w-0 items-center gap-2.5 text-sm sm:text-base font-semibold text-text">
                <Badge tone="neutral">#{idx + 1}</Badge>
                <span aria-hidden="true">{step.icon}</span>
                <span>{pickText(step.title, lang)}</span>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => moveStep(idx, -1)}
                  disabled={idx === 0}
                  aria-label={t('games:mangrove.moveUpAria', { title: pickText(step.title, lang) })}
                  className="min-w-11"
                >
                  ↑
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => moveStep(idx, 1)}
                  disabled={idx === steps.length - 1}
                  aria-label={t('games:mangrove.moveDownAria', { title: pickText(step.title, lang) })}
                  className="min-w-11"
                >
                  ↓
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {waveResult.stepOutcomes.map((out) => (
            <li
              key={out.id}
              className={[
                'rounded-control border p-3.5 space-y-1',
                OUTCOME_TONE_CLASSES[out.status] || 'border-border-subtle bg-surface text-text',
              ].join(' ')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  #{out.placedPosition} {out.icon} {pickText(out.title, lang)}
                </strong>
                <span className="text-xs font-bold">
                  {out.status === 'optimal'
                    ? t('games:mangrove.statusOptimal')
                    : out.status === 'partial'
                      ? t('games:mangrove.statusIdeal', { ideal: out.idealOrder })
                      : t('games:mangrove.statusWashed', { ideal: out.idealOrder })}
                </span>
              </div>
              <p className="m-0 text-sm opacity-90">{pickText(out.why, lang)}</p>
            </li>
          ))}
        </ul>
      )}

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      {!waveResult ? (
        <Button variant="primary" onClick={runWaveTest} disabled={busy}>
          {t('games:mangrove.runWaveBtn')}
        </Button>
      ) : (
        <Button variant="primary" onClick={finishRun}>
          {t('finishSample')}
        </Button>
      )}
    </div>
  );
}

export default MangroveShield;
