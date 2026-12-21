import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { Alert, Badge, Button } from '../../components/ui';

function pickText(obj, lang = 'en') {
  if (typeof obj === 'string') return obj;
  return obj?.[lang] || obj?.en || '';
}

export function EcoMatch({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games', 'a11y']);
  const [packs, setPacks] = useState([]);
  const [selectedPackId, setSelectedPackId] = useState('animals-habitats');
  const [memoryMode, setMemoryMode] = useState(false);
  const [session, setSession] = useState(null);
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [selectedRight, setSelectedRight] = useState(null);
  const [matchedLeftIds, setMatchedLeftIds] = useState(() => new Set());
  const [matchedRightIds, setMatchedRightIds] = useState(() => new Set());
  const [matchedFacts, setMatchedFacts] = useState([]);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [ruleHint, setRuleHint] = useState(null);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadPacks() {
      setBusy(true);
      try {
        const res = await api.get('/eco-match/packs');
        if (!active) return;
        const list = res.data.packs || [];
        setPacks(list);
        if (list.length > 0) setSelectedPackId(list[0].id);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err.response?.data?.error || t('submitError'));
      } finally {
        if (active) setBusy(false);
      }
    }
    loadPacks();
    return () => {
      active = false;
    };
  }, [t]);

  const startSession = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/eco-match/start', { packId: selectedPackId, level });
      setSession(res.data);
      setRuleHint(res.data.ruleHint || null);
      setSelectedLeft(null);
      setSelectedRight(null);
      setMatchedLeftIds(new Set());
      setMatchedRightIds(new Set());
      setMatchedFacts([]);
      setAttempts(0);
      setFeedback(null);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setBusy(false);
    }
  };

  const checkPair = async (leftItem, rightItem) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.post('/eco-match/attempt', {
        sessionId: session.sessionId,
        leftItemId: leftItem.itemId,
        rightItemId: rightItem.itemId,
      });
      const data = res.data;
      setAttempts(data.attempts);

      if (data.matched) {
        const nextLeft = new Set(matchedLeftIds).add(leftItem.itemId);
        const nextRight = new Set(matchedRightIds).add(rightItem.itemId);
        const factEntry = {
          title: `${leftItem.icon} ${pickText(leftItem.label, lang)} ↔ ${pickText(rightItem.label, lang)}`,
          text: pickText(data.explanation, lang),
        };
        const nextFacts = [...matchedFacts, factEntry];
        setMatchedLeftIds(nextLeft);
        setMatchedRightIds(nextRight);
        setMatchedFacts(nextFacts);
        setFeedback({ matched: true, text: factEntry.text });
        setSelectedLeft(null);
        setSelectedRight(null);

        if (data.completed) {
          const efficiency = Math.round(
            (data.totalPairs / Math.max(data.totalPairs, data.attempts)) * 100
          );
          onFinish({
            sessionId: session.sessionId,
            correct: data.totalPairs,
            total: data.attempts,
            efficiency,
            topic: session.pack.topic,
            debrief: nextFacts,
          });
        }
      } else {
        setFeedback({
          matched: false,
          text: pickText(data.mismatchNote, lang),
        });
        setSelectedLeft(null);
        setSelectedRight(null);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
      setSelectedLeft(null);
      setSelectedRight(null);
    } finally {
      setBusy(false);
    }
  };

  const handleSelectLeft = (item) => {
    if (busy || matchedLeftIds.has(item.itemId)) return;
    setSelectedLeft(item);
    if (selectedRight) {
      checkPair(item, selectedRight);
    }
  };

  const handleSelectRight = (item) => {
    if (busy || matchedRightIds.has(item.itemId)) return;
    setSelectedRight(item);
    if (selectedLeft) {
      checkPair(selectedLeft, item);
    }
  };

  if (!session) {
    return (
      <div className="space-y-4">
        {level === 1 ? (
          <>
            <h3 className="m-0 text-base font-bold text-text">{t('matchChoosePack')}</h3>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('matchChoosePack')}>
              {packs.map((pack) => {
                const isSelected = selectedPackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedPackId(pack.id)}
                    className={[
                      'flex min-h-11 flex-col gap-1 rounded-control border-2 p-3.5 text-left transition-colors duration-150 motion-reduce:transition-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'border-primary bg-primary-soft text-on-primary-soft'
                        : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                    ].join(' ')}
                  >
                    <strong className="text-sm sm:text-base">{pickText(pack.title, lang)}</strong>
                    <span className="text-xs sm:text-sm opacity-90">
                      {pickText(pack.description, lang)}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <Alert tone="info">
            {t('levelLabel', { level })}:{' '}
            {level === 5 ? t('games:match.level5Intro') : t('games:match.levelCuratedIntro')}
          </Alert>
        )}

        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm sm:text-base font-medium text-text">
          <input
            type="checkbox"
            checked={memoryMode}
            onChange={(e) => setMemoryMode(e.target.checked)}
            className="h-5 w-5 rounded border-border accent-primary"
          />
          <span>{t('matchMemoryToggle')}</span>
        </label>

        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

        <div className="flex flex-wrap gap-3">
          <Button
            variant="primary"
            onClick={startSession}
            disabled={busy || packs.length === 0}
          >
            {busy ? t('loadingGame') : t('start')}
          </Button>
          <Button variant="secondary" onClick={onExit}>
            {t('exit')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">{ruleHint?.[lang] || ruleHint?.en}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-base font-bold text-text">{pickText(session.pack.title, lang)}</span>
        <Badge tone="primary">
          {matchedLeftIds.size} / {session.totalPairs} · {t('matchAttempts')}: {attempts}
        </Badge>
      </div>

      {feedback && (
        <Alert
          tone={feedback.matched ? 'success' : 'danger'}
          title={feedback.matched ? `✅ ${t('correct')}` : `❌ ${t('incorrect')}`}
        >
          {feedback.text}
        </Alert>
      )}

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2.5" role="group" aria-label={t('a11y:games.ecoMatchItems')}>
          {session.leftItems.map((item) => {
            const isMatched = matchedLeftIds.has(item.itemId);
            const isSelected = selectedLeft?.itemId === item.itemId;
            const showLabel = !memoryMode || isMatched || isSelected;
            return (
              <button
                key={item.itemId}
                type="button"
                aria-pressed={isSelected}
                disabled={busy || isMatched}
                onClick={() => handleSelectLeft(item)}
                className={[
                  'min-h-11 rounded-control border-2 px-3.5 py-2.5 text-left text-sm sm:text-base font-semibold transition-colors duration-150 motion-reduce:transition-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isMatched
                    ? 'border-success/50 bg-success-soft text-on-success-soft opacity-80'
                    : isSelected
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                ].join(' ')}
              >
                <span aria-hidden="true">{item.icon}</span>{' '}
                <span>{showLabel ? pickText(item.label, lang) : `❔ ${t('games:match.tapToFlip')}`}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5" role="group" aria-label={t('a11y:games.ecoMatchMatches')}>
          {session.rightItems.map((item) => {
            const isMatched = matchedRightIds.has(item.itemId);
            const isSelected = selectedRight?.itemId === item.itemId;
            const showLabel = !memoryMode || isMatched || isSelected;
            return (
              <button
                key={item.itemId}
                type="button"
                aria-pressed={isSelected}
                disabled={busy || isMatched}
                onClick={() => handleSelectRight(item)}
                className={[
                  'min-h-11 rounded-control border-2 px-3.5 py-2.5 text-left text-sm sm:text-base font-semibold transition-colors duration-150 motion-reduce:transition-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isMatched
                    ? 'border-success/50 bg-success-soft text-on-success-soft opacity-80'
                    : isSelected
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                ].join(' ')}
              >
                <span>{showLabel ? pickText(item.label, lang) : `❔ ${t('games:match.tapToFlip')}`}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default EcoMatch;
