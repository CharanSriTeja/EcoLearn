import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function CarbonBudgetCity({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState(null);
  const [choices, setChoices] = useState({ powerId: '', transportId: '', buildingId: '' });
  const [yearNotes, setYearNotes] = useState([]);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function start() {
      setBusy(true);
      try {
        const res = await api.post('/carbon-budget-city/start', { level });
        if (!active) return;
        setSession(res.data);
        setStatus({
          yearIndex: 0,
          totalYears: res.data.totalYears,
          budgetRemainingMt: res.data.budgetRemainingMt,
          annualRateMt: res.data.annualRateMt,
          gridReliability: res.data.gridReliability,
        });
        setChoices({
          powerId: res.data.policies.power[0].id,
          transportId: res.data.policies.transport[0].id,
          buildingId: res.data.policies.buildings[0].id,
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
    if (!session || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/carbon-budget-city/step', {
        sessionId: session.sessionId,
        ...choices,
      });
      const data = res.data;
      setStatus(data);
      setYearNotes([
        ...(data.delayedNotes || []),
        ...(data.insights || []).map((i) => pickText(i, lang)),
      ]);

      const entry = {
        title: t('games:carbonCity.logTitle', {
          year: data.year,
          rate: data.annualRateMt,
          reliability: data.gridReliability,
        }),
        text: data.delayedNotes?.length
          ? t('games:carbonCity.logDelayedText', {
              notes: data.delayedNotes.join('; '),
              remaining: data.budgetRemainingMt,
            })
          : t('games:carbonCity.logText', { remaining: data.budgetRemainingMt }),
      };
      const nextLog = [...log, entry];
      setLog(nextLog);

      if (data.completed) {
        onFinish({
          sessionId: session.sessionId,
          correct: data.budgetRemainingMt >= 0 && !data.collapsed ? 1 : 0,
          total: 1,
          efficiency: data.gridReliability,
          topic: 'climate',
          debrief: [
            {
              title: data.collapsed
                ? t('games:carbonCity.collapseTitle', { year: data.year })
                : data.budgetRemainingMt >= 0
                  ? t('games:carbonCity.budgetProtectedTitle', {
                      years: status.totalYears,
                      remaining: data.budgetRemainingMt,
                    })
                  : t('games:carbonCity.budgetOvershotTitle', { remaining: data.budgetRemainingMt }),
              text: t('games:carbonCity.finalDebriefText', {
                rate: data.annualRateMt,
                reliability: data.gridReliability,
              }),
            },
            ...nextLog,
          ],
        });
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  if (!session || !status) {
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

  const lowReliability = status.gridReliability < 30;

  return (
    <div className="space-y-5">
      {(session.ruleHint?.[lang] || session.ruleHint?.en) && (
        <Alert tone="info">{session.ruleHint?.[lang] || session.ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="neutral">
          {t('games:carbonCity.yearProgress', {
            current: status.yearIndex + 1,
            total: status.totalYears,
          })}
        </Badge>
        <Badge tone={status.budgetRemainingMt < 0 ? 'danger' : 'primary'}>
          {t('games:carbonCity.co2Budget', { remaining: status.budgetRemainingMt })}
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
        <Card padding="sm" tone="muted">
          <strong className="block text-xl text-text">
            {t('games:carbonCity.annualRate', { rate: status.annualRateMt })}
          </strong>
          <span className="text-sm text-text-muted">{t('games:carbonCity.annualEmissions')}</span>
        </Card>
        <Card
          padding="sm"
          className={
            lowReliability
              ? 'border-warning/40 bg-warning-soft text-on-warning-soft'
              : 'bg-surface-muted border-border-subtle'
          }
        >
          <strong className="block text-xl">{status.gridReliability}%</strong>
          <span className="text-sm">
            {t('games:carbonCity.gridReliability')}{' '}
            {lowReliability ? t('games:carbonCity.lowReliabilityTag') : ''}
          </span>
        </Card>
      </div>

      {yearNotes.length > 0 && (
        <Alert tone="info">
          <div className="space-y-1">
            {yearNotes.slice(0, 2).map((n, i) => (
              <div key={i}>{n}</div>
            ))}
          </div>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { key: 'power', field: 'powerId', label: `⚡ ${t('games:carbonCity.sectors.power')}` },
          {
            key: 'transport',
            field: 'transportId',
            label: `🚌 ${t('games:carbonCity.sectors.transport')}`,
          },
          {
            key: 'buildings',
            field: 'buildingId',
            label: `🏢 ${t('games:carbonCity.sectors.buildings')}`,
          },
        ].map(({ key, field, label }) => (
          <Card key={key} padding="sm" tone="muted">
            <Input
              as="select"
              id={`cbc-${key}`}
              label={label}
              value={choices[field]}
              onChange={(e) => setChoices((prev) => ({ ...prev, [field]: e.target.value }))}
            >
              {(session.policies[key] || []).map((pol) => (
                <option key={pol.id} value={pol.id}>
                  {pickText(pol.label, lang)}
                </option>
              ))}
            </Input>
          </Card>
        ))}
      </div>

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      <Button variant="primary" onClick={advanceYear} disabled={busy}>
        {t('games:carbonCity.enactYearPlan', { year: status.yearIndex + 1 })}
      </Button>
    </div>
  );
}

export default CarbonBudgetCity;
