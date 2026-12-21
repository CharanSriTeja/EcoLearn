import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Gamepad2,
  Lightbulb,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import UserContext from '../../context/UserContext.jsx';
import { AppShell } from '../../components/layout/AppShell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Meter,
  PageHeader,
  Skeleton,
} from '../../components/ui';
import { ResultCelebration } from '../../games/ResultCelebration';
import { getGameById } from '../../games/registry';
import { ChapterComplete } from './ChapterComplete';
import {
  completeStudyCard,
  fetchStudyChapter,
  pickLocalizedText,
  submitStudyAnswer,
} from './studyApi';
import {
  buildChapterSourceLine,
  buildStudyNavItems,
  formatSourceLine,
  performLogout,
} from './studyNav';

function draftStorageKey(cardId) {
  return `ecolearn_study_draft_${cardId}`;
}

function readDraftSelections(cardId) {
  if (typeof window === 'undefined' || !cardId) return {};
  try {
    const raw = window.localStorage.getItem(draftStorageKey(cardId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeDraftSelection(cardId, qIdx, selectedIndex) {
  if (typeof window === 'undefined' || !cardId) return;
  try {
    const curr = readDraftSelections(cardId);
    curr[qIdx] = selectedIndex;
    window.localStorage.setItem(draftStorageKey(cardId), JSON.stringify(curr));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

function clearDraftSelection(cardId, qIdx) {
  if (typeof window === 'undefined' || !cardId) return;
  try {
    const curr = readDraftSelections(cardId);
    delete curr[qIdx];
    if (Object.keys(curr).length === 0) {
      window.localStorage.removeItem(draftStorageKey(cardId));
    } else {
      window.localStorage.setItem(draftStorageKey(cardId), JSON.stringify(curr));
    }
  } catch {
    // Ignore
  }
}

export default function CardReader({ forceChapterComplete = false }) {
  const { chapterId, order } = useParams();
  const navigate = useNavigate();
  const { studentData, lang, refreshStudentData } = useContext(UserContext) || {};
  const { t } = useTranslation('common');

  const stepHeadingRef = useRef(null);

  const [chapterData, setChapterData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Step state: 'hook' | 'key_idea' | 'local_example' | 'check' | 'complete' | 'chapter_complete'
  const [step, setStep] = useState(forceChapterComplete ? 'chapter_complete' : 'hook');
  const [mcqIdx, setMcqIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [pendingAction, setPendingAction] = useState(null); // 'answer' | 'complete' | null
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [completionResult, setCompletionResult] = useState(null);
  const [expandedSources, setExpandedSources] = useState({});

  const parsedOrder = Number.parseInt(order || '1', 10);
  const cards = useMemo(() => chapterData?.cards || [], [chapterData]);
  const chapter = chapterData?.chapter || null;

  const activeCard = useMemo(() => {
    if (forceChapterComplete) return null;
    if (!Number.isInteger(parsedOrder) || parsedOrder < 1) return null;
    return cards.find((c) => c.order === parsedOrder) || null;
  }, [cards, forceChapterComplete, parsedOrder]);

  const loadChapter = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchStudyChapter(chapterId);
      setChapterData(res);
    } catch (err) {
      if (err?.response?.status === 403) {
        setLoadError(t('studyStudentOnlyError'));
      } else {
        setLoadError(t('studyLoadError'));
      }
    } finally {
      setLoading(false);
    }
  }, [chapterId, t]);

  useEffect(() => {
    loadChapter();
  }, [loadChapter]);

  // Reset per-card UI step cleanly when navigating to another card order
  useEffect(() => {
    if (forceChapterComplete) {
      setStep('chapter_complete');
      return;
    }
    setStep('hook');
    setMcqIdx(0);
    setSubmitError('');
    setPendingAction(null);
    setCompletionResult(null);
    setExpandedSources({});
  }, [chapterId, parsedOrder, forceChapterComplete]);

  // Sync local draft selection when viewing a Check question + persist last visited card order
  useEffect(() => {
    if (!activeCard) return;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`ecolearn_study_last_${chapterId}`, String(activeCard.order));
    }
    const mcq = activeCard.mcqs?.[mcqIdx];
    if (mcq?.userAnswer) {
      setSelectedOption(mcq.userAnswer.selectedIndex);
    } else {
      const savedDrafts = readDraftSelections(activeCard.cardId);
      setSelectedOption(typeof savedDrafts[mcqIdx] === 'number' ? savedDrafts[mcqIdx] : null);
    }
  }, [activeCard, chapterId, mcqIdx]);

  // Focus moves cleanly to the new step heading on reading/check steps (celebration focuses primary CTA)
  useEffect(() => {
    if (!loading && step !== 'complete' && step !== 'chapter_complete' && stepHeadingRef.current) {
      stepHeadingRef.current.focus();
    }
  }, [loading, step, mcqIdx, parsedOrder]);

  const navItems = useMemo(() => buildStudyNavItems(performLogout), []);
  const studentBand = chapter?.band || studentData?.band || 'explorer';

  const localExampleText = pickLocalizedText(activeCard?.localExample, lang).trim();
  const hasLocalExample = localExampleText.length > 0;
  const totalMcqs = activeCard?.mcqs?.length || 0;
  const currentMcq = activeCard?.mcqs?.[mcqIdx] || null;
  const currentAnswer = currentMcq?.userAnswer || null;
  const allMcqsAnswered = Boolean(activeCard?.mcqs?.length) && activeCard.mcqs.every((m) => Boolean(m.userAnswer));

  const relatedGame = useMemo(() => {
    if (!activeCard?.gameId) return null;
    const game = getGameById(activeCard.gameId);
    return game && game.bands.includes(studentBand) ? game : null;
  }, [activeCard?.gameId, studentBand]);

  const handleSelectOption = (idx) => {
    if (currentAnswer || isSubmitting || !activeCard) return;
    setSelectedOption(idx);
    writeDraftSelection(activeCard.cardId, mcqIdx, idx);
    setSubmitError('');
  };

  const handleSubmitAnswer = async () => {
    if (!activeCard || selectedOption === null || currentAnswer || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError('');
    setPendingAction('answer');

    try {
      const res = await submitStudyAnswer(activeCard.cardId, mcqIdx, selectedOption);
      clearDraftSelection(activeCard.cardId, mcqIdx);
      setPendingAction(null);

      setChapterData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          cards: prev.cards.map((c) => {
            if (c.cardId !== activeCard.cardId) return c;
            return {
              ...c,
              mcqs: c.mcqs.map((m, idx) =>
                idx === mcqIdx
                  ? {
                      ...m,
                      userAnswer: {
                        selectedIndex: res.selectedIndex,
                        correct: res.correct,
                        correctIndex: res.correctIndex,
                        explanation: res.explanation,
                      },
                    }
                  : m
              ),
            };
          }),
        };
      });

      setLiveAnnouncement(
        `${res.correct ? t('studyAnswerCorrect') : t('studyAnswerIncorrect')} ${res.explanation}`
      );
    } catch {
      setSubmitError(t('studyOfflineQueuedMsg'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteCard = async () => {
    if (!activeCard || !allMcqsAnswered || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError('');
    setPendingAction('complete');

    try {
      const res = await completeStudyCard(activeCard.cardId);
      setPendingAction(null);
      setCompletionResult(res);
      setStep('complete');

      const accPct = Math.round((res.accuracy ?? 0) * 100);
      setLiveAnnouncement(
        res.alreadyCompleted
          ? t('studyAlreadyCompletedMsg')
          : t('studyFirstCompleteMsg', { accuracy: accPct, points: res.pointsAwarded })
      );

      // Refresh chapter progress + UserContext points silently
      try {
        const refreshed = await fetchStudyChapter(chapterId);
        setChapterData(refreshed);
      } catch {
        // Keep completion screen usable even if refresh fails
      }
      refreshStudentData?.();
    } catch {
      setSubmitError(t('studyOfflineQueuedMsg'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const retryPending = () => {
    if (pendingAction === 'answer') handleSubmitAnswer();
    else if (pendingAction === 'complete') handleCompleteCard();
  };

  const cardIndex = activeCard ? cards.findIndex((c) => c.order === activeCard.order) + 1 : 0;
  const accuracyPct = Math.round(
    ((completionResult?.accuracy ?? activeCard?.progress?.accuracy ?? 0)) * 100
  );

  return (
    <AppShell
      pageTitle={chapter?.title || t('studyTitle')}
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="sr-only" aria-live="polite" role="status">
          {liveAnnouncement}
        </div>

        <PageHeader
          title={chapter?.title || t('studyTitle')}
          subtitle={buildChapterSourceLine(chapter, t)}
          actions={
            <Button
              variant="secondary"
              onClick={() => navigate(`/student/study/${encodeURIComponent(chapterId)}`)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{t('studyBackToChapter')}</span>
            </Button>
          }
        />

        {loading && (
          <Card className="space-y-4" aria-busy="true">
            <Skeleton variant="heading" />
            <Skeleton variant="line" />
            <Skeleton variant="line" className="w-3/4" />
          </Card>
        )}

        {!loading && loadError && (
          <Alert tone="danger" title={t('studyTitle')}>
            <div className="space-y-3">
              <p className="m-0">{loadError}</p>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={loadChapter}>
                  {t('studyRetry')}
                </Button>
                <Button variant="ghost" onClick={() => navigate('/student/study')}>
                  {t('studyBackToStudy')}
                </Button>
              </div>
            </div>
          </Alert>
        )}

        {!loading && !loadError && step === 'chapter_complete' && chapter && (
          <ChapterComplete
            chapter={chapter}
            cards={cards}
            chapterBonus={completionResult?.chapterBonus || chapter.chapterBonusAwarded || 0}
            newTotalPoints={completionResult?.newTotalPoints ?? studentData?.ecoPoints ?? null}
            studentBand={studentBand}
            lang={lang}
          />
        )}

        {!loading && !loadError && step !== 'chapter_complete' && !activeCard && (
          <EmptyState
            icon={<BookOpen size={28} aria-hidden="true" />}
            title={t('studyInvalidCardTitle')}
            description={t('studyInvalidCardDesc')}
            action={
              <Button
                variant="primary"
                onClick={() => navigate(`/student/study/${encodeURIComponent(chapterId)}`)}
              >
                {t('studyBackToChapter')}
              </Button>
            }
          />
        )}

        {!loading && !loadError && step !== 'chapter_complete' && activeCard && (
          <>
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">
                    {t('studyCardProgressLabel', { current: cardIndex, total: cards.length })}
                  </Badge>
                  {chapterData?.allowDraftPreview && (
                    <Badge tone={activeCard.reviewed ? 'success' : 'warning'}>
                      {activeCard.reviewed ? t('studyReviewedBadge') : t('studyDraftBadge')}
                    </Badge>
                  )}
                </div>
                <span className="text-sm font-bold text-text">
                  {pickLocalizedText(activeCard.title, lang)}
                </span>
              </div>

              <Meter
                value={cardIndex}
                min={0}
                max={Math.max(cards.length, 1)}
                valueText={t('studyCardProgressLabel', { current: cardIndex, total: cards.length })}
                tone="primary"
              />
            </Card>

            {submitError && (
              <Alert tone="warning" title={t('studyRetrySubmit')}>
                <div className="space-y-2">
                  <p className="m-0">{submitError}</p>
                  {pendingAction && (
                    <Button variant="secondary" loading={isSubmitting} onClick={retryPending}>
                      {t('studyRetrySubmit')}
                    </Button>
                  )}
                </div>
              </Alert>
            )}

            {step === 'hook' && (
              <Card className="space-y-5">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                    <Lightbulb size={18} aria-hidden="true" />
                    <span>{t('studyStepHook')}</span>
                  </div>
                  <h2
                    ref={stepHeadingRef}
                    tabIndex={-1}
                    className="m-0 rounded-sm text-2xl font-extrabold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {pickLocalizedText(activeCard.title, lang)}
                  </h2>
                </div>

                <p className="m-0 rounded-card border border-primary/25 bg-primary-soft/50 p-5 text-lg font-medium leading-relaxed text-text">
                  {pickLocalizedText(activeCard.hook, lang)}
                </p>

                <div className="flex flex-wrap gap-3">
                  <Button variant="primary" onClick={() => setStep('key_idea')}>
                    <span>{t('studyNextToKeyIdea')}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            )}

            {step === 'key_idea' && (
              <Card className="space-y-5">
                <div className="space-y-1">
                  <span className="text-sm font-bold text-primary">{t('studyStepKeyIdea')}</span>
                  <h2
                    ref={stepHeadingRef}
                    tabIndex={-1}
                    className="m-0 rounded-sm text-2xl font-extrabold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {pickLocalizedText(activeCard.title, lang)}
                  </h2>
                </div>

                <p className="m-0 text-base leading-relaxed text-text">
                  {pickLocalizedText(activeCard.keyIdea, lang)}
                </p>

                {Array.isArray(activeCard.sources) && activeCard.sources.length > 0 && (
                  <div className="space-y-1 rounded-control border border-border-subtle bg-surface-muted px-3 py-2 text-xs text-text-muted">
                    <div className="font-bold text-text">{t('studySourceHeading')}</div>
                    <ul className="m-0 list-disc space-y-0.5 pl-4">
                      {activeCard.sources.slice(0, 2).map((src, i) => {
                        const fullLine = formatSourceLine(src, t);
                        const words = fullLine.trim().split(/\s+/).filter(Boolean);
                        const isLong = words.length > 6 || fullLine.length > 48;
                        const isExpanded = Boolean(expandedSources[i]);
                        const toggleSource = () =>
                          setExpandedSources((prev) => ({ ...prev, [i]: !prev[i] }));

                        return (
                          <li key={i} className="leading-snug">
                            {isLong && !isExpanded ? (
                              <div className="flex items-baseline gap-1 min-w-0">
                                <span className="min-w-0 truncate">{fullLine}</span>
                                <button
                                  type="button"
                                  aria-expanded={false}
                                  aria-label="Show full textbook source"
                                  onClick={toggleSource}
                                  className="shrink-0 cursor-pointer rounded border-0 bg-transparent px-1 font-bold text-primary underline decoration-dotted hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  ...
                                </button>
                              </div>
                            ) : (
                              <>
                                <span>{fullLine}</span>
                                {isLong && (
                                  <button
                                    type="button"
                                    aria-expanded={true}
                                    aria-label="Collapse textbook source"
                                    onClick={toggleSource}
                                    className="ml-1 cursor-pointer rounded border-0 bg-transparent px-1 font-bold text-primary underline decoration-dotted hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  >
                                    (less)
                                  </button>
                                )}
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <Button variant="secondary" onClick={() => setStep('hook')}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>{t('back')}</span>
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => setStep(hasLocalExample ? 'local_example' : 'check')}
                  >
                    <span>
                      {hasLocalExample ? t('studyNextToExample') : t('studyNextToCheck')}
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            )}

            {step === 'local_example' && hasLocalExample && (
              <Card className="space-y-5">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                    <MapPin size={18} aria-hidden="true" />
                    <span>{t('studyStepLocalExample')}</span>
                  </div>
                  <h2
                    ref={stepHeadingRef}
                    tabIndex={-1}
                    className="m-0 rounded-sm text-2xl font-extrabold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {pickLocalizedText(activeCard.title, lang)}
                  </h2>
                </div>

                <div className="rounded-card border border-border-subtle bg-surface-muted p-5 text-base leading-relaxed text-text">
                  {localExampleText}
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button variant="secondary" onClick={() => setStep('key_idea')}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>{t('back')}</span>
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setMcqIdx(0);
                      setStep('check');
                    }}
                  >
                    <span>{t('studyNextToCheck')}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            )}

            {step === 'check' && currentMcq && (
              <Card className="space-y-5">
                <div className="space-y-1">
                  <span className="text-sm font-bold text-primary">
                    {t('studyStepCheck', { current: mcqIdx + 1, total: totalMcqs })}
                  </span>
                  <h2
                    ref={stepHeadingRef}
                    tabIndex={-1}
                    className="m-0 rounded-sm text-xl font-bold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {currentMcq.question}
                  </h2>
                </div>

                <fieldset className="m-0 border-0 p-0">
                  <legend className="sr-only">{currentMcq.question}</legend>
                  <div role="radiogroup" className="space-y-2.5">
                    {currentMcq.options.map((opt, idx) => {
                      const isSelected = selectedOption === idx;
                      const isCorrectOption = currentAnswer && currentAnswer.correctIndex === idx;
                      const isChosenWrong =
                        currentAnswer && !currentAnswer.correct && currentAnswer.selectedIndex === idx;

                      let optionStyle =
                        'border-border bg-surface text-text hover:bg-surface-muted';
                      if (currentAnswer) {
                        if (isCorrectOption) {
                          optionStyle =
                            'border-success bg-success-soft text-on-success-soft font-semibold';
                        } else if (isChosenWrong) {
                          optionStyle =
                            'border-danger bg-danger-soft text-on-danger-soft';
                        } else {
                          optionStyle = 'border-border-subtle bg-surface text-text-muted opacity-80';
                        }
                      } else if (isSelected) {
                        optionStyle =
                          'border-primary bg-primary-soft text-on-primary-soft font-semibold';
                      }

                      return (
                        <label
                          key={idx}
                          className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border px-4 py-3 text-base transition-colors focus-within:ring-2 focus-within:ring-ring ${optionStyle} ${currentAnswer ? 'cursor-default' : ''}`}
                        >
                          <input
                            type="radio"
                            name={`study-mcq-${activeCard.cardId}-${mcqIdx}`}
                            value={idx}
                            checked={isSelected}
                            disabled={Boolean(currentAnswer) || isSubmitting}
                            onChange={() => handleSelectOption(idx)}
                            className="h-4 w-4 accent-primary"
                          />
                          <span className="flex-1">{opt}</span>
                          {isCorrectOption && (
                            <CheckCircle2 size={18} aria-hidden="true" className="shrink-0 text-success" />
                          )}
                          {isChosenWrong && (
                            <XCircle size={18} aria-hidden="true" className="shrink-0 text-danger" />
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {currentAnswer && (
                  <Alert
                    tone={currentAnswer.correct ? 'success' : 'warning'}
                    title={
                      currentAnswer.correct
                        ? t('studyAnswerCorrect')
                        : t('studyAnswerIncorrect')
                    }
                  >
                    <div className="space-y-1">
                      <p className="m-0">{currentAnswer.explanation}</p>
                      <p className="m-0 text-xs opacity-80">{t('studyAlreadyGradedNote')}</p>
                    </div>
                  </Alert>
                )}

                <div className="flex flex-wrap gap-3">
                  {mcqIdx > 0 ? (
                    <Button variant="secondary" onClick={() => setMcqIdx((i) => i - 1)}>
                      <ArrowLeft size={16} aria-hidden="true" />
                      <span>{t('back')}</span>
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => setStep(hasLocalExample ? 'local_example' : 'key_idea')}
                    >
                      <ArrowLeft size={16} aria-hidden="true" />
                      <span>{t('back')}</span>
                    </Button>
                  )}

                  {!currentAnswer ? (
                    <Button
                      variant="primary"
                      disabled={selectedOption === null}
                      loading={isSubmitting}
                      onClick={handleSubmitAnswer}
                    >
                      {t('studySubmitAnswer')}
                    </Button>
                  ) : mcqIdx < totalMcqs - 1 ? (
                    <Button variant="primary" onClick={() => setMcqIdx((i) => i + 1)}>
                      <span>{t('studyNextQuestion')}</span>
                      <ArrowRight size={18} aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      disabled={!allMcqsAnswered}
                      loading={isSubmitting}
                      onClick={handleCompleteCard}
                    >
                      <span>{t('studyFinishCard')}</span>
                      <ArrowRight size={18} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </Card>
            )}

            {step === 'complete' && (
              <Card className="space-y-5">
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="sr-only"
                >
                  {t('studyStepComplete')}
                </h2>

                <ResultCelebration
                  customStudy={{
                    key: `card:${activeCard.cardId}:${accuracyPct}:${completionResult?.pointsAwarded ?? 0}`,
                    passed: accuracyPct >= 60,
                    stars: accuracyPct >= 95 ? 3 : accuracyPct >= 60 ? 2 : 0,
                    badgeLabel: chapter.title,
                    tierBadgeLabel: t('studyCardProgressLabel', {
                      current: cardIndex,
                      total: cards.length,
                    }),
                    title: pickLocalizedText(activeCard.title, lang),
                    headingText: t('studyStepComplete'),
                    statusText: completionResult?.alreadyCompleted
                      ? t('studyAlreadyCompletedMsg')
                      : t('studyFirstCompleteMsg', {
                          accuracy: accuracyPct,
                          points: completionResult?.pointsAwarded ?? 0,
                        }),
                    pointsAwarded: completionResult?.pointsAwarded ?? 0,
                    bonusPoints: completionResult?.chapterBonus ?? 0,
                    bonusText: t('studyChapterBonusText', {
                      points: completionResult?.chapterBonus ?? 0,
                    }),
                    newTotalPoints:
                      completionResult?.newTotalPoints ?? studentData?.ecoPoints ?? 0,
                    accuracyPercent: accuracyPct,
                    actions: (primaryBtnRef) => (
                      <>
                        {completionResult?.chapterCompleted && (
                          <Button
                            ref={primaryBtnRef}
                            variant="primary"
                            onClick={() => setStep('chapter_complete')}
                          >
                            <span>{t('studyViewChapterSummary')}</span>
                            <ArrowRight size={18} aria-hidden="true" />
                          </Button>
                        )}
                        {!completionResult?.chapterCompleted &&
                          completionResult?.nextCard && (
                            <Button
                              ref={primaryBtnRef}
                              variant="primary"
                              onClick={() =>
                                navigate(
                                  `/student/study/${encodeURIComponent(chapterId)}/card/${completionResult.nextCard.order}`
                                )
                              }
                            >
                              <span>{t('studyNextCard')}</span>
                              <ArrowRight size={18} aria-hidden="true" />
                            </Button>
                          )}
                        {relatedGame && (
                          <Button
                            ref={
                              !completionResult?.chapterCompleted &&
                              !completionResult?.nextCard
                                ? primaryBtnRef
                                : undefined
                            }
                            variant={
                              !completionResult?.chapterCompleted &&
                              !completionResult?.nextCard
                                ? 'primary'
                                : 'secondary'
                            }
                            onClick={() => navigate(`/student/play/${relatedGame.id}`)}
                          >
                            <Gamepad2 size={18} aria-hidden="true" />
                            <span>{t('studyPlayRelatedGame')}</span>
                          </Button>
                        )}
                        <Button
                          ref={
                            !completionResult?.chapterCompleted &&
                            !completionResult?.nextCard &&
                            !relatedGame
                              ? primaryBtnRef
                              : undefined
                          }
                          variant="secondary"
                          onClick={() =>
                            navigate(`/student/study/${encodeURIComponent(chapterId)}`)
                          }
                        >
                          {t('studyBackToChapter')}
                        </Button>
                      </>
                    ),
                  }}
                />
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
