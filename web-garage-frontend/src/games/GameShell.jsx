import React, { Suspense, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Lock, Star } from 'lucide-react';
import UserContext from '../context/UserContext';
import api from '../utils/api';
import { getGameById } from './registry';
import { useGameResult } from './useGameResult';
import { ResultCelebration } from './ResultCelebration';
import { Alert, Badge, Button, Card, Spinner } from '../components/ui';

const LEVELS = [1, 2, 3, 4, 5];

function createRunId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `run-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function StarRow({ stars = 0, size = 16 }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          size={size}
          className={
            n <= stars
              ? 'fill-warning text-warning'
              : 'text-text-muted/30'
          }
        />
      ))}
    </span>
  );
}

export function GameShell() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation(['common', 'games', 'nav']);
  const { studentData, isLoading, refreshStudentData, lang } = useContext(UserContext);
  const { submit, status, response, error, reset } = useGameResult();

  const [phase, setPhase] = useState('intro'); // 'intro' | 'playing' | 'submitting' | 'result'
  const [runId, setRunId] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [gameProgress, setGameProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);

  const game = getGameById(gameId);
  const studentBand = studentData?.band || 'explorer';

  const loadProgress = useCallback(async () => {
    if (!studentData?._id || !gameId) return;
    setProgressLoading(true);
    try {
      const res = await api.get('/game-progress');
      const list = res.data?.games || [];
      const found = list.find((item) => item.gameId === gameId) || null;
      setGameProgress(found);
      if (found?.highestUnlocked) {
        setSelectedLevel((prev) =>
          prev > found.highestUnlocked ? found.highestUnlocked : prev
        );
        return found;
      }
    } catch {
      // Safe fallback to level 1 when offline or unauthenticated
    } finally {
      setProgressLoading(false);
    }
    return null;
  }, [gameId, studentData?._id]);

  useEffect(() => {
    const localized = game?.title?.[lang] || game?.title?.en || t('games:shell.defaultTitle');
    document.title = t('nav:pageTitle', { title: localized });
  }, [game, lang, t]);

  useEffect(() => {
    if (isLoading) return;
    if (!game) {
      navigate('/student-dashboard', {
        replace: true,
        state: { flashError: t('gameNotFound') },
      });
      return;
    }
    if (studentData && !game.bands.includes(studentBand)) {
      navigate('/student-dashboard', {
        replace: true,
        state: { flashError: t('bandNotAllowed', { band: studentBand }) },
      });
    }
  }, [game, isLoading, navigate, studentBand, studentData, t]);

  useEffect(() => {
    setPhase('intro');
    setRunId(null);
    setLastResult(null);
    reset();
    if (studentData?._id && gameId) {
      setProgressLoading(true);
      api
        .get('/game-progress')
        .then((res) => {
          const found = (res.data?.games || []).find((item) => item.gameId === gameId) || null;
          setGameProgress(found);
          setSelectedLevel(found?.highestUnlocked || 1);
        })
        .catch(() => {
          setGameProgress(null);
          setSelectedLevel(1);
        })
        .finally(() => {
          setProgressLoading(false);
        });
    } else {
      setGameProgress(null);
      setSelectedLevel(1);
    }
  }, [gameId, reset, studentData?._id]);

  if (isLoading || !game || (studentData && !game.bands.includes(studentBand))) {
    return (
      <div data-band={studentBand} className="min-h-dvh bg-bg px-4 py-8 text-text">
        <main className="mx-auto max-w-3xl">
          <Card className="flex items-center gap-3">
            <Spinner size="md" label={t('loadingGame')} />
            <p className="m-0 text-base text-text-muted">{t('loadingGame')}</p>
          </Card>
        </main>
      </div>
    );
  }

  const localizedTitle = game.title?.[lang] || game.title?.en || game.id;
  const localizedDescription = game.description?.[lang] || game.description?.en || '';
  const translatedGoalsObj = t(`games:registryGoals.${game.id}`, {
    returnObjects: true,
    defaultValue: null,
  });
  const localizedGoals =
    game.learningGoals?.[lang] && game.learningGoals[lang].length >= (game.learningGoals?.en?.length || 0)
      ? game.learningGoals[lang]
      : translatedGoalsObj && typeof translatedGoalsObj === 'object' && !Array.isArray(translatedGoalsObj)
        ? Object.values(translatedGoalsObj)
        : game.learningGoals?.en || [];
  const GameComponent = game.component;
  const highestUnlocked = gameProgress?.highestUnlocked || 1;
  const levelMap = new Map((gameProgress?.levels || []).map((l) => [l.level, l]));

  const startRun = (levelToStart = selectedLevel) => {
    const clampedLevel = Math.max(1, Math.min(highestUnlocked, levelToStart));
    setSelectedLevel(clampedLevel);
    reset();
    setLastResult(null);
    setRunId(createRunId());
    setPhase('playing');
  };

  const submitResult = async (resultToSubmit, activeRunId) => {
    setPhase('submitting');
    const {
      points: _ignoredClientPoints,
      stars: _ignoredClientStars,
      passed: _ignoredClientPassed,
      ...safeResult
    } = resultToSubmit || {};
    const outcome = await submit({
      gameId: game.id,
      runId: activeRunId,
      topic: game.topic,
      level: selectedLevel,
      ...safeResult,
    });

    if (outcome.ok) {
      await Promise.all([refreshStudentData(), loadProgress()]);
      setPhase('result');
    }
  };

  const handleFinish = (result) => {
    setLastResult(result || {});
    submitResult(result || {}, runId || createRunId());
  };

  const handleRetry = () => {
    if (!lastResult || !runId) return;
    submitResult(lastResult, runId);
  };

  const handleBackToLevels = () => {
    reset();
    setLastResult(null);
    setPhase('intro');
    loadProgress();
  };

  const handleBackToGames = () => {
    navigate('/student-dashboard');
  };

  return (
    <div data-band={studentBand} className="min-h-dvh bg-bg px-3 py-4 text-text sm:px-6 sm:py-6">
      <a
        href="#game-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-on-primary"
      >
        {t('games:shell.skipToGame')}
      </a>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border-subtle bg-surface px-4 py-3 shadow-eco-sm">
          <Button variant="secondary" size="sm" onClick={handleBackToGames}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{t('backToGames')}</span>
          </Button>
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-2xl leading-none" aria-hidden="true">
              {game.icon}
            </span>
            <h1 className="m-0 text-lg font-bold text-text sm:text-xl">{localizedTitle}</h1>
            <Badge tone="neutral">{t('levelShort', { level: selectedLevel })}</Badge>
          </div>
        </header>

        <main id="game-main" tabIndex={-1} className="focus:outline-none">
          <Card tone="elevated" className="space-y-5">
            {phase === 'intro' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary">
                      {t(`games:topics.${game.topic}`, { defaultValue: game.topic })}
                    </Badge>
                    {gameProgress && (
                      <Badge tone="neutral">
                        {t('starsEarnedLabel', {
                          stars: gameProgress.totalStars,
                          max: gameProgress.maxStars,
                        })}
                      </Badge>
                    )}
                  </div>
                  <h2 className="m-0 text-2xl font-bold text-text">{localizedTitle}</h2>
                  <p className="m-0 text-base text-text-muted">{localizedDescription}</p>
                </div>

                <section aria-labelledby="level-select-heading" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 id="level-select-heading" className="m-0 text-base font-bold text-text">
                      {t('selectLevel')}
                    </h3>
                    {progressLoading && (
                      <span className="text-xs text-text-muted">{t('loadingProgress')}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5" role="radiogroup" aria-labelledby="level-select-heading">
                    {LEVELS.map((lvl) => {
                      const rec = levelMap.get(lvl);
                      const stars = rec?.stars || 0;
                      const isLocked = lvl > highestUnlocked;
                      const isSelected = selectedLevel === lvl;
                      const isCurrentFrontier = lvl === highestUnlocked && !rec?.cleared;

                      const tileClasses = isLocked
                        ? 'border-border-subtle bg-surface-muted/60 text-text-muted opacity-70 cursor-not-allowed'
                        : isSelected
                          ? 'border-primary bg-primary-soft text-text ring-2 ring-primary/30'
                          : 'border-border-subtle bg-surface text-text hover:border-primary/60 hover:bg-surface-muted';

                      return (
                        <button
                          key={lvl}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={isLocked}
                          onClick={() => setSelectedLevel(lvl)}
                          aria-label={
                            isLocked
                              ? t('games:shell.levelLockedAria', {
                                  levelLabel: t('levelLabel', { level: lvl }),
                                  lockedNote: t('levelLockedNote', { prev: lvl - 1 }),
                                })
                              : t('games:shell.levelStarsAria', {
                                  count: stars,
                                  levelLabel: t('levelLabel', { level: lvl }),
                                  stars,
                                })
                          }
                          className={`flex min-h-11 flex-col items-center justify-center gap-1.5 rounded-control border p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tileClasses}`}
                        >
                          <div className="flex items-center gap-1 text-sm font-bold">
                            {isLocked && <Lock size={14} aria-hidden="true" />}
                            <span>{t('levelLabel', { level: lvl })}</span>
                          </div>

                          {isLocked ? (
                            <span className="text-xs text-text-muted">
                              {t('levelLockedNote', { prev: lvl - 1 })}
                            </span>
                          ) : (
                            <StarRow stars={stars} size={16} />
                          )}

                          {isCurrentFrontier && (
                            <span className="rounded-pill bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">
                              {t('currentLevelTag')}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {localizedGoals.length > 0 && (
                  <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-2">
                    <h3 className="m-0 text-base font-bold text-text">{t('whatYouWillLearn')}</h3>
                    <ul className="m-0 list-disc space-y-1.5 pl-5 text-sm sm:text-base text-text-muted">
                      {localizedGoals.map((goal, idx) => (
                        <li key={idx}>{goal}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-1">
                  <Button variant="primary" size="lg" onClick={() => startRun(selectedLevel)}>
                    {t('start')} {t('levelLabel', { level: selectedLevel })}
                  </Button>
                </div>
              </div>
            )}

            {phase === 'playing' && (
              <Suspense
                fallback={
                  <div className="flex items-center gap-3 rounded-control bg-surface-muted p-4">
                    <Spinner size="md" label={t('loadingGame')} />
                    <span>{t('loadingGame')}</span>
                  </div>
                }
              >
                <GameComponent
                  key={`${game.id}-${selectedLevel}-${runId}`}
                  config={{ ...(game.levelConfig?.[studentBand] || {}), level: selectedLevel }}
                  level={selectedLevel}
                  lang={lang}
                  onFinish={handleFinish}
                  onExit={handleBackToLevels}
                />
              </Suspense>
            )}

            {phase === 'submitting' && (
              <div className="space-y-4">
                {status === 'submitting' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-3 rounded-control border border-border-subtle bg-surface-muted p-4"
                  >
                    <Spinner size="md" label={t('submittingResult')} />
                    <span className="font-medium text-text">{t('submittingResult')}</span>
                  </div>
                )}

                {status === 'error' && (
                  <div className="space-y-4">
                    <Alert
                      tone={error?.status === 429 ? 'warning' : 'danger'}
                      title={
                        error?.status === 429
                          ? t('cooldownWait')
                          : error?.status === 409
                            ? t('alreadyClaimed')
                            : t('submitError')
                      }
                    >
                      {error?.message && <p className="m-0 mt-1 text-sm">{error.message}</p>}
                    </Alert>
                    <div className="flex flex-wrap gap-3">
                      <Button variant="primary" onClick={handleRetry}>
                        {t('retry')}
                      </Button>
                      <Button variant="secondary" onClick={handleBackToLevels}>
                        {t('backToLevels')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {phase === 'result' && response && (
              <ResultCelebration
                game={game}
                localizedTitle={localizedTitle}
                response={response}
                lastResult={lastResult}
                selectedLevel={selectedLevel}
                highestUnlocked={highestUnlocked}
                onStartLevel={startRun}
                onBackToLevels={handleBackToLevels}
                onBackToGames={handleBackToGames}
              />
            )}
          </Card>
        </main>
      </div>
    </div>
  );
}

export default GameShell;
