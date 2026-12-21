import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function RiverForensic({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games', 'a11y']);
  const [session, setSession] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedParam, setSelectedParam] = useState('do');
  const [budget, setBudget] = useState(0);
  const [findings, setFindings] = useState([]);
  const [sagCurve, setSagCurve] = useState(null);
  const [suspectId, setSuspectId] = useState('');
  const [mechanismId, setMechanismId] = useState('');
  const [indictFeedback, setIndictFeedback] = useState('');
  const [wrongCount, setWrongCount] = useState(0);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/river-forensic/start', { level });
        if (!active) return;
        setSession(res.data);
        setBudget(res.data.budget);
        setSelectedNodeId(res.data.nodes?.[0]?.id || null);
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

  const runDiagnostic = async () => {
    if (!session || !selectedNodeId || budget <= 0 || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/river-forensic/test', {
        sessionId: session.sessionId,
        nodeId: selectedNodeId,
        param: selectedParam,
      });
      setBudget(res.data.budgetRemaining);
      if (res.data.sagCurve) setSagCurve(res.data.sagCurve);
      setFindings((prev) => [
        { nodeId: selectedNodeId, ...res.data },
        ...prev.filter((f) => !(f.nodeId === selectedNodeId && f.param === selectedParam)),
      ]);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const submitIndictment = async (e) => {
    e.preventDefault();
    if (!session || !suspectId || !mechanismId || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/river-forensic/indict', {
        sessionId: session.sessionId,
        sourceId: suspectId,
        mechanism: mechanismId,
      });
      const data = res.data;
      setWrongCount(data.wrongIndictments);

      if (data.solved || data.locked) {
        onFinish({
          sessionId: session.sessionId,
          correct: data.solved ? 1 : 0,
          total: 1,
          efficiency: Math.round((budget / (session.budget || 4)) * 100),
          topic: 'water',
          debrief: [
            {
              title: data.solved
                ? t('games:river.solvedTitle')
                : t('games:river.lockedTitle'),
              text: pickText(data.explanation, lang),
            },
            ...findings.slice(0, 4).map((f) => ({
              title: `${session.nodes.find((n) => n.id === f.nodeId)?.label}: ${f.label}`,
              text: f.reading !== null ? `${f.reading} ${f.unit} — ${f.visualClue}` : f.visualClue,
            })),
          ],
        });
      } else {
        setIndictFeedback(
          `${t('games:river.wrongAttempt', { count: data.attemptsRemaining })} ${
            data.sourceMatch
              ? t('games:river.sourceMatches')
              : t('games:river.sourceCheck')
          } ${
            data.mechanismMatch
              ? t('games:river.mechanismMatches')
              : t('games:river.mechanismCheck')
          }`
        );
      }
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
    <div className="space-y-5">
      {(session.ruleHint?.[lang] || session.ruleHint?.en) && (
        <Alert tone="info">{session.ruleHint?.[lang] || session.ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-base font-bold text-text">{pickText(session.riverName, lang)}</span>
        <div className="flex flex-wrap gap-2">
          <Badge tone="primary">{t('games:river.testsLeft', { count: budget })}</Badge>
          <Badge tone={wrongCount > 0 ? 'danger' : 'neutral'}>
            {t('games:river.strikes', { count: wrongCount })}
          </Badge>
        </div>
      </div>

      {session.dilutionNote && (
        <Alert tone="info">
          {t('games:river.seasonFlowPrefix')} <strong>{session.dilutionNote}</strong>
        </Alert>
      )}

      <div
        className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        role="group"
        aria-label={t('a11y:games.riverNodes')}
      >
        {session.nodes.map((node) => {
          const sus = session.suspects.find((s) => s.nodeId === node.id);
          const isSelected = selectedNodeId === node.id;
          return (
            <button
              key={node.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedNodeId(node.id)}
              className={[
                'flex min-h-11 flex-col items-start gap-1 rounded-control border-2 p-3 text-left transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'border-primary bg-primary-soft text-on-primary-soft'
                  : node.hasFishKill
                    ? 'border-danger/60 bg-danger-soft/50 text-text hover:border-danger'
                    : 'border-border-subtle bg-surface text-text hover:border-primary/60',
              ].join(' ')}
            >
              <strong className="text-sm">{node.label}</strong>
              {sus && <span className="text-xs opacity-90">{pickText(sus.name, lang)}</span>}
              {node.hasFishKill && (
                <Badge tone="danger" className="mt-1">
                  <span aria-hidden="true">🐟</span> {t('games:river.fishKill')}
                </Badge>
              )}
            </button>
          );
        })}
      </div>

      <Card tone="muted" padding="sm" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Input
            as="select"
            id="rf-param-select"
            label={t('games:river.runDiagnosticLabel')}
            value={selectedParam}
            onChange={(e) => setSelectedParam(e.target.value)}
            containerClassName="flex-1"
          >
            {session.parameters.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Input>
          <Button variant="primary" onClick={runDiagnostic} disabled={busy || budget <= 0}>
            {t('games:river.sampleWaterBtn')}
          </Button>
        </div>
      </Card>

      {sagCurve && (
        <Alert tone="info" title={t('games:river.sagCurveTitle')}>
          {sagCurve.map((pt) => `${pt.label.split(' ')[0]}: ${pt.value}`).join(' → ')}
        </Alert>
      )}

      {findings.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-live="polite">
          {findings.map((f) => (
            <li
              key={`${f.nodeId}-${f.param}`}
              className={[
                'rounded-control border p-3 text-sm',
                f.isAlert
                  ? 'border-danger/40 bg-danger-soft text-on-danger-soft'
                  : 'border-border-subtle bg-surface text-text',
              ].join(' ')}
            >
              <strong>
                {session.nodes.find((n) => n.id === f.nodeId)?.label} · {f.label}:
              </strong>{' '}
              {f.reading !== null && <span>{f.reading} {f.unit} — </span>}
              <span>{f.visualClue}</span>
            </li>
          ))}
        </ul>
      )}

      <Card as="form" onSubmit={submitIndictment} className="space-y-4">
        <h3 className="m-0 text-base font-bold text-text">
          {t('games:river.fileIndictmentHeading')}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            as="select"
            id="rf-suspect"
            label={t('games:river.sourceLabel')}
            value={suspectId}
            onChange={(e) => setSuspectId(e.target.value)}
            required
          >
            <option value="">{t('games:river.sourcePlaceholder')}</option>
            {session.suspects.map((s) => (
              <option key={s.id} value={s.id}>
                {pickText(s.name, lang)}
              </option>
            ))}
          </Input>

          <Input
            as="select"
            id="rf-mechanism"
            label={t('games:river.mechanismLabel')}
            value={mechanismId}
            onChange={(e) => setMechanismId(e.target.value)}
            required
          >
            <option value="">{t('games:river.mechanismPlaceholder')}</option>
            {session.mechanisms.map((m) => (
              <option key={m.id} value={m.id}>
                {pickText(m.label, lang)}
              </option>
            ))}
          </Input>
        </div>

        {indictFeedback && <Alert tone="warning">{indictFeedback}</Alert>}
        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

        <Button type="submit" variant="primary" disabled={busy || !suspectId || !mechanismId}>
          {t('games:river.submitIndictmentBtn')}
        </Button>
      </Card>
    </div>
  );
}

export default RiverForensic;
