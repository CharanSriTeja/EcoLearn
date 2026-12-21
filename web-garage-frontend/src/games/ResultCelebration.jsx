import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, RotateCcw, Sparkles, Star, Volume2, VolumeX } from 'lucide-react';
import { Badge, Button } from '../components/ui';
import { ResultDebrief } from './ResultDebrief';
import {
  getSoundMuted,
  playSoftRetryTone,
  playWinJingle,
  setSoundMuted,
  triggerStarHaptic,
} from './sound';

const CONFETTI_COUNTS = {
  retry: 0,
  pass: 12,
  two: 20,
  three: 30,
};

const CONFETTI_COLORS = [
  'bg-primary',
  'bg-warning',
  'bg-info',
  'bg-success',
  'bg-accent',
];

const CONFETTI_SHAPES = [
  'h-2.5 w-2.5 rounded-full',
  'h-3 w-1.5 rounded-sm',
  'h-2 w-2 rounded-sm',
];

const CONFETTI_PARTICLES = Array.from({ length: 30 }, (_, idx) => ({
  id: idx,
  x: 4 + ((idx * 37) % 92),
  delay: (idx % 6) * 65,
  colorClass: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
  shapeClass: CONFETTI_SHAPES[idx % CONFETTI_SHAPES.length],
}));

const TIER_STYLES = {
  retry: {
    container: 'border-warning/40 bg-warning-soft text-on-warning-soft',
    badgeTone: 'warning',
    emoji: '🌱',
  },
  pass: {
    container: 'border-success/40 bg-success-soft text-on-success-soft',
    badgeTone: 'success',
    emoji: '🌿',
  },
  two: {
    container: 'border-primary/40 bg-primary-soft text-on-primary-soft',
    badgeTone: 'success',
    emoji: '🌟',
  },
  three: {
    container: 'border-warning/60 bg-primary-soft text-on-primary-soft shadow-eco-md',
    badgeTone: 'success',
    emoji: '🏆',
  },
};

const STAR_DELAY_CLASSES = [
  '',
  'motion-safe:animate-star-pop',
  'motion-safe:animate-star-pop [animation-delay:5000ms]',
  'motion-safe:animate-star-pop [animation-delay2000ms]',
];

function detectReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function getCelebrationTier(passed, stars = 0) {
  if (!passed) return 'retry';
  if (stars >= 3) return 'three';
  if (stars === 2) return 'two';
  return 'pass';
}

export function ResultCelebration({
  game,
  localizedTitle,
  response,
  lastResult,
  selectedLevel = 1,
  highestUnlocked = 1,
  onStartLevel,
  onBackToLevels,
  onBackToGames,
  customStudy = null,
}) {
  const { t } = useTranslation('common');
  const primaryBtnRef = useRef(null);
  const playedResultKeyRef = useRef('');

  const [muted, setMuted] = useState(() => getSoundMuted());
  const reducedMotion = detectReducedMotion();

  const isStudyMode = Boolean(customStudy);
  const resultLevel = isStudyMode ? 1 : response?.level || selectedLevel;
  const passed = isStudyMode ? Boolean(customStudy.passed) : Boolean(response?.passed);
  const stars = isStudyMode ? (customStudy.stars ?? (passed ? 2 : 0)) : response?.stars || 0;
  const tier = getCelebrationTier(passed, stars);
  const tierStyle = TIER_STYLES[tier];
  const unlockedLevel = isStudyMode ? 1 : response?.unlockedLevel || highestUnlocked;
  const canPlayNextLevel = !isStudyMode && passed && resultLevel < 5 && resultLevel + 1 <= unlockedLevel;
  const unlockedNewNext =
    !isStudyMode && passed && unlockedLevel > resultLevel && Boolean(response?.firstClear);

  const totalEarnedPoints = isStudyMode
    ? (customStudy.pointsAwarded || 0) + (customStudy.bonusPoints || 0)
    : (response?.pointsAwarded || 0) + (response?.bonusPoints || 0);
  const [displayPoints, setDisplayPoints] = useState(() =>
    reducedMotion ? totalEarnedPoints : 0
  );

  const confettiCount = !reducedMotion && passed ? CONFETTI_COUNTS[tier] || 0 : 0;
  const confettiItems = confettiCount > 0 ? CONFETTI_PARTICLES.slice(0, confettiCount) : [];

  useEffect(() => {
    primaryBtnRef.current?.focus();
  }, [resultLevel, passed, stars, isStudyMode]);

  useEffect(() => {
    const key = isStudyMode
      ? `study:${customStudy.key || 'card'}:${passed}:${stars}:${totalEarnedPoints}`
      : `${game?.id || 'game'}:${resultLevel}:${passed}:${stars}:${totalEarnedPoints}`;
    if (playedResultKeyRef.current === key) return;
    playedResultKeyRef.current = key;

    if (!muted) {
      if (passed) {
        playWinJingle(stars, { unlockedNext: unlockedNewNext });
        if (!reducedMotion) {
          triggerStarHaptic(stars);
        }
      } else {
        playSoftRetryTone();
      }
    }
  }, [
    customStudy?.key,
    game?.id,
    isStudyMode,
    muted,
    passed,
    reducedMotion,
    resultLevel,
    stars,
    totalEarnedPoints,
    unlockedNewNext,
  ]);

  useEffect(() => {
    if (reducedMotion || totalEarnedPoints <= 0) {
      setDisplayPoints(totalEarnedPoints);
      return undefined;
    }
    let rafId = null;
    const durationMs = 550;
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      setDisplayPoints(Math.round(totalEarnedPoints * progress));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [reducedMotion, totalEarnedPoints]);

  const toggleMute = () => {
    const nextMuted = !muted;
    setSoundMuted(nextMuted);
    setMuted(nextMuted);
  };

  const practiceHints = Array.isArray(lastResult?.debrief)
    ? lastResult.debrief.slice(0, 2)
    : [];

  const statusAnnouncement = isStudyMode
    ? customStudy.statusText
    : passed
      ? t('celebrationStatusCleared', {
          level: resultLevel,
          stars,
          points: totalEarnedPoints,
        })
      : t('celebrationStatusRetry', { level: resultLevel });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">
              {isStudyMode ? customStudy.badgeLabel : game.topic}
            </Badge>
            <Badge tone={tierStyle.badgeTone}>
              {isStudyMode ? customStudy.tierBadgeLabel : t('levelLabel', { level: resultLevel })}
            </Badge>
          </div>
          <h2 className="m-0 text-2xl font-bold text-text">
            {isStudyMode ? customStudy.title : localizedTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? t('celebrationUnmuteSounds') : t('celebrationMuteSounds')}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-sm font-semibold text-text transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          <span className="sr-only">
            {muted ? t('celebrationUnmuteSounds') : t('celebrationMuteSounds')}
          </span>
        </button>
      </div>

      <div
        role="status"
        aria-live="polite"
        data-tier={tier}
        className={`relative overflow-hidden rounded-card border p-5 space-y-4 ${tierStyle.container}`}
      >
        {confettiItems.length > 0 && (
          <div
            aria-hidden="true"
            data-confetti-container="true"
            className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
          >
            {confettiItems.map((p) => (
              <span
                key={p.id}
                data-confetti-particle="true"
                style={{ '--cx': `${p.x}%`, '--cd': `${p.delay}ms` }}
                className={`absolute top-0 left-[var(--cx)] ${p.colorClass} ${p.shapeClass} motion-safe:animate-confetti-fall [animation-delay:var(--cd)]`}
              />
            ))}
          </div>
        )}

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="text-3xl leading-none">
              {tierStyle.emoji}
            </span>
            <div className="space-y-1">
              <h3 className="m-0 text-xl font-extrabold">
                {isStudyMode ? customStudy.headingText : t(`celebrationTier_${tier}`)}
              </h3>
              <p className="m-0 text-sm font-medium">{statusAnnouncement}</p>
              {isStudyMode && customStudy.bonusPoints > 0 && (
                <p className="m-0 text-sm font-bold">
                  {customStudy.bonusText}
                </p>
              )}
              {!isStudyMode && response?.bonusPoints > 0 && (
                <p className="m-0 text-sm font-bold">
                  {t('firstClearBonus', { points: response.bonusPoints })}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5" aria-label={`${stars} of 3 stars`}>
            {[1, 2, 3].map((n) => {
              const earned = n <= stars;
              return (
                <Star
                  key={n}
                  size={28}
                  aria-hidden="true"
                  className={
                    earned
                      ? `fill-warning text-warning ${STAR_DELAY_CLASSES[n]}`
                      : 'text-text-muted/30'
                  }
                />
              );
            })}
            <span className="sr-only">{stars} of 3 stars</span>
          </div>
        </div>

        {unlockedNewNext && (
          <div className="relative z-10 flex items-center gap-2 rounded-control bg-surface/95 px-3.5 py-2.5 text-sm font-bold text-primary shadow-eco-sm motion-safe:animate-banner-slide">
            <Sparkles size={18} aria-hidden="true" />
            <span>{t('levelUnlockedBanner', { level: unlockedLevel })}</span>
          </div>
        )}

        {!isStudyMode && Array.isArray(response?.newBadges) && response.newBadges.length > 0 && (
          <div className="relative z-10 flex flex-wrap gap-2">
            {response.newBadges.map((b) => (
              <span
                key={b.id}
                className="inline-flex items-center gap-1.5 rounded-badge bg-surface/95 px-3 py-1 text-xs font-bold text-text shadow-eco-sm motion-safe:animate-banner-slide"
              >
                <Award size={14} aria-hidden="true" className="text-warning" />
                <span>{t('newBadgeEarned', { label: b.label })}</span>
              </span>
            ))}
          </div>
        )}

        {!passed && !isStudyMode && (
          <div className="relative z-10 rounded-control border border-border-subtle bg-surface/85 p-3.5 text-text space-y-1.5">
            <h4 className="m-0 text-sm font-bold">{t('celebrationPracticeHeading')}</h4>
            {practiceHints.length > 0 ? (
              <ul className="m-0 list-disc space-y-1 pl-4 text-sm text-text-muted">
                {practiceHints.map((hint, idx) => (
                  <li key={idx}>
                    {hint.title ? `${hint.title}: ` : ''}
                    {hint.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-sm text-text-muted">{t('celebrationPracticeFallback')}</p>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-control border border-border-subtle bg-surface-muted p-4 text-center">
          <div className="text-2xl font-extrabold text-primary">+{displayPoints}</div>
          <div className="text-sm font-medium text-text-muted">{t('pointsAwarded')}</div>
        </div>
        <div className="rounded-control border border-border-subtle bg-surface-muted p-4 text-center">
          <div className="text-2xl font-extrabold text-text">
            {isStudyMode ? (customStudy.newTotalPoints ?? 0) : (response?.newTotalPoints ?? 0)}
          </div>
          <div className="text-sm font-medium text-text-muted">{t('newTotal')}</div>
        </div>
        {isStudyMode ? (
          <div className="rounded-control border border-border-subtle bg-surface-muted p-4 text-center">
            <div className="text-2xl font-extrabold text-text">
              {customStudy.accuracyPercent ?? 0}%
            </div>
            <div className="text-sm font-medium text-text-muted">{t('studyAccuracy')}</div>
          </div>
        ) : (
          typeof lastResult?.total === 'number' && lastResult.total > 0 && (
            <div className="rounded-control border border-border-subtle bg-surface-muted p-4 text-center">
              <div className="text-2xl font-extrabold text-text">
                {lastResult.correct ?? 0}/{lastResult.total}
              </div>
              <div className="text-sm font-medium text-text-muted">{t('correct')}</div>
            </div>
          )
        )}
      </div>

      {!isStudyMode && <ResultDebrief debrief={lastResult?.debrief} />}

      {isStudyMode ? (
        customStudy.actions ? (
          <div className="flex flex-wrap gap-3 pt-1">{customStudy.actions(primaryBtnRef)}</div>
        ) : null
      ) : (
        <div className="flex flex-wrap gap-3 pt-1">
          {canPlayNextLevel && (
            <Button
              ref={primaryBtnRef}
              variant="primary"
              onClick={() => onStartLevel(resultLevel + 1)}
            >
              {t('nextLevel', { level: resultLevel + 1 })}
            </Button>
          )}
          <Button
            ref={canPlayNextLevel ? undefined : primaryBtnRef}
            variant={canPlayNextLevel ? 'secondary' : 'primary'}
            onClick={() => onStartLevel(resultLevel)}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>{t('retryLevel')}</span>
          </Button>
          <Button variant="secondary" onClick={onBackToLevels}>
            {t('backToLevels')}
          </Button>
          <Button variant="ghost" onClick={onBackToGames}>
            {t('backToGames')}
          </Button>
        </div>
      )}
    </div>
  );
}

export default ResultCelebration;
