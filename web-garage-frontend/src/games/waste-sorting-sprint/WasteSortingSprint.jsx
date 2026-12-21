import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import allItems from './items.json';
import { Alert, Button, Meter } from '../../components/ui';

const EXPLORER_BINS = [
  { id: 'recycle', icon: '♻️', labelKey: 'binRecycle' },
  { id: 'compost', icon: '🌱', labelKey: 'binCompost' },
  { id: 'trash', icon: '🗑️', labelKey: 'binTrash' },
];

const ADVANCED_BINS = [
  { id: 'paper', icon: '📄', labelKey: 'binPaper' },
  { id: 'plastic', icon: '🧴', labelKey: 'binPlastic' },
  { id: 'glass', icon: '🍾', labelKey: 'binGlass' },
  { id: 'metal', icon: '🥫', labelKey: 'binMetal' },
  { id: 'compost', icon: '🌱', labelKey: 'binCompost' },
  { id: 'e-waste', icon: '🔌', labelKey: 'binEwaste' },
  { id: 'hazardous', icon: '☣️', labelKey: 'binHazardous' },
  { id: 'trash', icon: '🗑️', labelKey: 'binTrash' },
];

function buildRoundItems(band, roundSize = 10) {
  const eligible = allItems.filter((item) => item.bands.includes(band));
  const shuffled = [...eligible].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(roundSize, shuffled.length));
}

function buildDebrief(mistakes, t) {
  if (mistakes.length === 0) {
    return [{ title: t('perfectScoreTitle'), text: t('wastePerfectText') }];
  }
  const confusions = {};
  for (const m of mistakes) {
    const key = `${m.expectedBin} vs ${m.chosenBin}`;
    confusions[key] = (confusions[key] || 0) + 1;
  }
  return Object.entries(confusions).map(([pair, count]) => ({
    title: `${t('confusedCategory')}: ${pair} (${count})`,
    text: mistakes
      .filter((m) => `${m.expectedBin} vs ${m.chosenBin}` === pair)
      .map((m) => `${m.itemName}: ${m.reason}`)
      .join(' '),
  }));
}

export function WasteSortingSprint({ config, level = 1, lang = 'en', onFinish }) {
  const { t } = useTranslation(['common', 'a11y']);
  const band = config?.band || 'explorer';

  const [roundItems, setRoundItems] = useState(() => buildRoundItems(band, config?.roundSize || 10));
  const [sessionId, setSessionId] = useState(null);
  const [binMode, setBinMode] = useState(() => (band === 'explorer' && level === 1 ? 'three-obvious' : 'expanded'));
  const [checkCondition, setCheckCondition] = useState(() => band === 'innovator' || level >= 4);
  const [ruleHint, setRuleHint] = useState(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [mistakes, setMistakes] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [chosenCondition, setChosenCondition] = useState('clean');
  const [reduceMotion, setReduceMotion] = useState(false);
  const touchStartRef = useRef(null);

  const useThreeObvious = binMode === 'three-obvious';
  const bins = useThreeObvious ? EXPLORER_BINS : ADVANCED_BINS;

  useEffect(() => {
    let active = true;
    api
      .post('/waste-sorting-sprint/start', { level })
      .then((res) => {
        if (!active) return;
        if (res.data?.sessionId) setSessionId(res.data.sessionId);
        if (res.data?.binMode) setBinMode(res.data.binMode);
        if (typeof res.data?.checkCondition === 'boolean') setCheckCondition(res.data.checkCondition);
        if (res.data?.ruleHint) setRuleHint(res.data.ruleHint);
        if (Array.isArray(res.data?.items) && res.data.items.length > 0) {
          setRoundItems(res.data.items);
          setIndex(0);
          setAnswers([]);
          setMistakes([]);
          setFeedback(null);
        }
      })
      .catch(() => {
        // Fallback to local round items if offline
      });
    return () => {
      active = false;
    };
  }, [level]);

  const currentItem = roundItems[index];
  const needsCondition = Boolean(checkCondition) && Boolean(currentItem?.condition);

  const expectedBin = useMemo(() => {
    if (!currentItem) return '';
    return useThreeObvious ? currentItem.explorerBin : currentItem.bin;
  }, [useThreeObvious, currentItem]);

  const handleSort = (binId) => {
    if (!currentItem || feedback) return;

    const binOk = binId === expectedBin;
    const condOk = !needsCondition || chosenCondition === currentItem.condition;
    const isCorrect = binOk && condOk;

    const answerEntry = {
      itemId: currentItem.id,
      chosenBin: binId,
      ...(needsCondition ? { chosenCondition } : {}),
    };
    const nextAnswers = [...answers, answerEntry];
    setAnswers(nextAnswers);

    const itemName = currentItem.name?.[lang] || currentItem.name?.en;
    const reason = currentItem.reason?.[lang] || currentItem.reason?.en;

    const nextMistakes = isCorrect
      ? mistakes
      : [
          ...mistakes,
          {
            itemName,
            expectedBin: needsCondition
              ? `${expectedBin} (${currentItem.condition})`
              : expectedBin,
            chosenBin: needsCondition ? `${binId} (${chosenCondition})` : binId,
            reason,
          },
        ];
    setMistakes(nextMistakes);
    setFeedback({ isCorrect, reason, nextAnswers, nextMistakes });
  };

  const handleNext = () => {
    if (!feedback) return;
    if (index >= roundItems.length - 1) {
      const correct = roundItems.length - feedback.nextMistakes.length;
      onFinish({
        correct,
        total: roundItems.length,
        topic: 'waste',
        level,
        ...(sessionId ? { sessionId } : {}),
        answers: feedback.nextAnswers,
        debrief: buildDebrief(feedback.nextMistakes, t),
      });
      return;
    }
    setIndex((i) => i + 1);
    setFeedback(null);
    setChosenCondition('clean');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Meter
          label={t('a11y:meter.progress')}
          value={index + 1}
          max={roundItems.length}
          valueText={`${index + 1} / ${roundItems.length}`}
          className="flex-1 min-w-44"
        />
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

      {(ruleHint?.[lang] || ruleHint?.en) && (
        <Alert tone="info">{ruleHint?.[lang] || ruleHint?.en}</Alert>
      )}

      <div
        className="flex min-h-36 items-center justify-center rounded-card border border-border-subtle bg-surface-muted p-6"
        onDragOver={(e) => e.preventDefault()}
        onTouchStart={(e) => {
          const touch = e.touches?.[0];
          touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(e) => {
          if (feedback || !useThreeObvious || !touchStartRef.current) return;
          const touch = e.changedTouches?.[0];
          if (!touch) return;
          const dx = touch.clientX - touchStartRef.current.x;
          const dy = touch.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) {
            handleSort(dx < 0 ? 'recycle' : 'trash');
          } else if (dy >= 56 && dy > Math.abs(dx)) {
            handleSort('compost');
          }
        }}
      >
        <div
          draggable={!feedback}
          onDragStart={(e) => e.dataTransfer?.setData('text/plain', currentItem?.id || '')}
          className={[
            'flex flex-col items-center gap-2 rounded-card border border-border-subtle bg-surface px-6 py-4 text-center shadow-eco-sm',
            !reduceMotion && !feedback ? 'motion-safe:animate-gentle-float' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span className="text-4xl leading-none" aria-hidden="true">
            {currentItem?.icon}
          </span>
          <span className="text-base sm:text-lg font-bold text-text">
            {currentItem?.name?.[lang] || currentItem?.name?.en}
          </span>
        </div>
      </div>

      {needsCondition && !feedback && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={t('itemCondition')}
        >
          <span className="text-sm font-bold text-text">{t('itemCondition')}:</span>
          {['clean', 'dirty'].map((cond) => (
            <button
              key={cond}
              type="button"
              onClick={() => setChosenCondition(cond)}
              className={[
                'min-h-11 rounded-control border px-4 py-2 text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                chosenCondition === cond
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border bg-surface text-text hover:bg-surface-muted',
              ].join(' ')}
            >
              {cond === 'clean' ? t('conditionClean') : t('conditionDirty')}
            </button>
          ))}
        </div>
      )}

      <div
        className={[
          'grid gap-3',
          useThreeObvious ? 'sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4',
        ].join(' ')}
      >
        {bins.map((bin) => (
          <button
            key={bin.id}
            type="button"
            disabled={Boolean(feedback)}
            onClick={() => handleSort(bin.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleSort(bin.id);
            }}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-control border-2 border-border-subtle bg-surface px-3 py-3 text-sm font-semibold text-text transition-colors duration-150 motion-reduce:transition-none hover:border-primary hover:bg-primary-soft hover:text-on-primary-soft disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span aria-hidden="true" className="text-2xl leading-none">
              {bin.icon}
            </span>
            <span>{t(bin.labelKey)}</span>
          </button>
        ))}
      </div>

      {feedback && (
        <Alert
          tone={feedback.isCorrect ? 'success' : 'danger'}
          title={feedback.isCorrect ? `✅ ${t('correct')}` : `❌ ${t('incorrect')}`}
        >
          <p className="m-0 mb-3 text-sm sm:text-base">{feedback.reason}</p>
          <Button variant="primary" onClick={handleNext}>
            {index >= roundItems.length - 1 ? t('finishSample') : t('nextItem')}
          </Button>
        </Alert>
      )}
    </div>
  );
}

export default WasteSortingSprint;
