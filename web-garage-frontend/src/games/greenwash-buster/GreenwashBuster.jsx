import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function GreenwashBuster({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [sessionId, setSessionId] = useState(null);
  const [cases, setCases] = useState([]);
  const [reasonOptions, setReasonOptions] = useState([]);
  const [maxEvidence, setMaxEvidence] = useState(3);
  const [ruleHint, setRuleHint] = useState(null);
  const [index, setIndex] = useState(0);
  const [openedByCase, setOpenedByCase] = useState({});
  const [verdict, setVerdict] = useState('');
  const [reasonCode, setReasonCode] = useState('');
  const [rulingResult, setRulingResult] = useState(null);
  const [auditLog, setAuditLog] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function startAudit() {
      setBusy(true);
      setErrorMsg('');
      try {
        const res = await api.post('/greenwash/start', { level });
        if (!active) return;
        setSessionId(res.data.sessionId);
        setCases(res.data.cases || []);
        setReasonOptions(res.data.reasonOptions || []);
        setMaxEvidence(res.data.maxEvidencePerCase || 3);
        setRuleHint(res.data.ruleHint || null);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err.response?.data?.error || t('submitError'));
      } finally {
        if (active) setBusy(false);
      }
    }
    startAudit();
    return () => {
      active = false;
    };
  }, [level, t]);

  const currentCase = cases[index] || null;
  const caseOpened = openedByCase[currentCase?.id] || {};
  const openedCount = Object.keys(caseOpened).length;

  const handleOpenEvidence = async (evidenceId) => {
    if (!currentCase || caseOpened[evidenceId] || openedCount >= maxEvidence || rulingResult || busy) {
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/greenwash/evidence', {
        sessionId,
        caseId: currentCase.id,
        evidenceId,
      });
      setOpenedByCase((prev) => ({
        ...prev,
        [currentCase.id]: {
          ...(prev[currentCase.id] || {}),
          [evidenceId]: res.data.evidence,
        },
      }));
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRuling = async (e) => {
    e.preventDefault();
    if (!currentCase || !verdict || !reasonCode || busy || rulingResult) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/greenwash/rule', {
        sessionId,
        caseId: currentCase.id,
        verdict,
        reasonCode,
      });
      setRulingResult(res.data);
      setAuditLog((prev) => [
        ...prev,
        {
          claim: pickText(currentCase.claim, lang),
          verdictCorrect: res.data.verdictCorrect,
          reasonCorrect: res.data.reasonCorrect,
          expectedVerdict: res.data.expectedVerdict,
          expectedReasonCode: res.data.expectedReasonCode,
          openedCount: res.data.openedCount,
          explanation: pickText(res.data.explanation, lang),
        },
      ]);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const handleNext = () => {
    if (index >= cases.length - 1) {
      const fullCorrect = auditLog.filter((a) => a.verdictCorrect && a.reasonCorrect).length;
      const debrief = auditLog.map((item, idx) => ({
        title: `#${idx + 1}: ${item.claim} — ${item.expectedVerdict.toUpperCase()} (${item.expectedReasonCode})`,
        text: t('games:greenwash.debriefText', {
          verdictIcon: item.verdictCorrect ? '✅' : '❌',
          verdictLabel: t('verdictLabel'),
          reasonIcon: item.reasonCorrect ? '✅' : '❌',
          reasonLabel: t('reasonLabel'),
          evidenceLabel: t('evidenceOpened'),
          opened: item.openedCount,
          explanation: item.explanation,
        }),
      }));
      onFinish({ sessionId, correct: fullCorrect, total: cases.length, debrief });
      return;
    }
    setIndex((i) => i + 1);
    setVerdict('');
    setReasonCode('');
    setRulingResult(null);
    setErrorMsg('');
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

  if (!currentCase) {
    return <p className="m-0 text-base text-text-muted">{t('loadingGame')}</p>;
  }

  return (
    <div className="space-y-5">
      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">{ruleHint?.[lang] || ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
        <Badge tone="neutral">
          {t('caseLabel')} {index + 1} / {cases.length} · {currentCase.topic}
        </Badge>
        <Badge tone="info">
          {t('evidenceOpened')}: {openedCount} / {maxEvidence}
        </Badge>
      </div>

      <Card tone="muted" className="space-y-2">
        <p className="m-0 text-base sm:text-lg font-bold text-text">
          {pickText(currentCase.claim, lang)}
        </p>
        <p className="m-0 text-sm sm:text-base text-text-muted">
          {pickText(currentCase.context, lang)}
        </p>
      </Card>

      <div className="space-y-2.5">
        <p className="m-0 text-sm font-bold text-text">
          {t('inspectEvidencePrompt')} ({t('evidenceOpened')}: {openedCount}/{maxEvidence})
        </p>
        <div className="grid gap-2.5">
          {(currentCase.evidence || []).map((ev) => {
            const opened = caseOpened[ev.id];
            return (
              <button
                key={ev.id}
                type="button"
                disabled={Boolean(opened) || openedCount >= maxEvidence || Boolean(rulingResult) || busy}
                onClick={() => handleOpenEvidence(ev.id)}
                className={[
                  'min-h-11 rounded-control border p-3.5 text-left transition-colors duration-150 motion-reduce:transition-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  opened
                    ? 'border-primary bg-primary-soft/50 text-text'
                    : 'border-border bg-surface text-text hover:bg-surface-muted disabled:opacity-55 disabled:cursor-not-allowed',
                ].join(' ')}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm sm:text-base">{ev.title}</strong>
                  {opened && <Badge tone="primary">{opened.reliability}</Badge>}
                </div>
                {opened && <p className="m-0 mt-1.5 text-sm text-text-muted">{opened.text}</p>}
              </button>
            );
          })}
        </div>
      </div>

      {!rulingResult ? (
        <form onSubmit={handleSubmitRuling} className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label={t('verdictLabel')}>
            {['accurate', 'misleading', 'false'].map((v) => {
              const isSelected = verdict === v;
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setVerdict(v)}
                  className={[
                    'min-h-11 rounded-control border-2 px-3.5 py-2.5 text-sm sm:text-base font-semibold transition-colors duration-150 motion-reduce:transition-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                  ].join(' ')}
                >
                  {t(`verdict_${v}`)}
                </button>
              );
            })}
          </div>

          <Input
            as="select"
            id="greenwash-reason"
            label={t('reasonLabel')}
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value)}
          >
            <option value="">-- {t('selectReason')} --</option>
            {reasonOptions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </Input>

          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          <Button type="submit" variant="primary" disabled={!verdict || !reasonCode || busy}>
            {t('submitRuling')}
          </Button>
        </form>
      ) : (
        <Alert
          tone={rulingResult.verdictCorrect && rulingResult.reasonCorrect ? 'success' : 'warning'}
          title={`${rulingResult.verdictCorrect ? `✅ ${t('verdictCorrect')}` : `❌ ${t('verdictWrong')}`} · ${rulingResult.reasonCorrect ? `✅ ${t('reasonCorrect')}` : `❌ ${t('reasonWrong')}`}`}
        >
          <p className="m-0 mb-3 text-sm sm:text-base">
            {pickText(rulingResult.explanation, lang)}
          </p>
          <Button variant="primary" onClick={handleNext}>
            {index >= cases.length - 1 ? t('finishSample') : t('nextCase')}
          </Button>
        </Alert>
      )}
    </div>
  );
}

export default GreenwashBuster;
