import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { TOPICS, MODES, buildQuizDebrief } from './quizHelpers';
import { Alert, Badge, Button, Input, Meter } from '../../components/ui';

export function EcoQuiz({ level = 1, lang = 'en', onFinish, onExit }) {
  const { t } = useTranslation(['common', 'games']);
  const [mode, setMode] = useState('practice');
  const [topic, setTopic] = useState('all');
  const [session, setSession] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [lives, setLives] = useState(3);
  const [missed, setMissed] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(20);

  const currentQuestion = session?.questions?.[currentIdx] || null;

  useEffect(() => {
    if (!session || answerFeedback || !timerEnabled || secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [session, answerFeedback, timerEnabled, secondsLeft]);

  const startSession = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get('/quiz/session', {
        params: { mode, level, ...(mode !== 'daily' ? { topic } : {}) },
      });
      setSession(res.data);
      setCurrentIdx(0);
      setSelectedIdx(null);
      setAnswerFeedback(null);
      setCorrectCount(0);
      setLives(res.data.livesRemaining || 3);
      setMissed([]);
      setSecondsLeft(20);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = async (optionIdx) => {
    if (!currentQuestion || answerFeedback || loading) return;
    setSelectedIdx(optionIdx);
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.post('/quiz/answer', {
        sessionId: session.sessionId,
        questionId: currentQuestion._id,
        selectedIndex: optionIdx,
      });
      const data = res.data;
      setAnswerFeedback(data);
      if (data.correct) {
        setCorrectCount((c) => c + 1);
      } else {
        setMissed((prev) => [
          ...prev,
          {
            question: currentQuestion.text?.[lang] || currentQuestion.text?.en,
            topic: currentQuestion.topic,
            explanation: data.explanation?.[lang] || data.explanation?.en,
            correctOption:
              currentQuestion.options?.[data.correctIndex]?.[lang] ||
              currentQuestion.options?.[data.correctIndex]?.en,
          },
        ]);
      }
      if (session.mode === 'lives') {
        setLives(data.livesRemaining);
      }
    } catch (err) {
      setSelectedIdx(null);
      setErrorMsg(err.response?.data?.error || t('submitError'));
    } finally {
      setLoading(false);
    }
  };

  const finishQuiz = (finalCorrect, finalMissed) => {
    onFinish({
      correct: finalCorrect,
      total: session.questions.length,
      sessionId: session.sessionId,
      topic: session.topic,
      debrief: buildQuizDebrief(finalMissed, t),
    });
  };

  const handleNext = () => {
    if (
      answerFeedback?.completed ||
      currentIdx >= session.questions.length - 1 ||
      (session.mode === 'lives' && lives <= 0)
    ) {
      finishQuiz(correctCount, missed);
      return;
    }
    setCurrentIdx((i) => i + 1);
    setSelectedIdx(null);
    setAnswerFeedback(null);
    setSecondsLeft(20);
  };

  if (!session) {
    return (
      <div className="space-y-5">
        <div className="space-y-2.5">
          <h3 className="m-0 text-base font-bold text-text">{t('chooseQuizMode')}</h3>
          <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t('chooseQuizMode')}>
            {MODES.map((m) => {
              const isSelected = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setMode(m.id)}
                  className={[
                    'flex min-h-11 flex-col gap-1 rounded-control border-2 p-3.5 text-left transition-colors duration-150 motion-reduce:transition-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border-subtle bg-surface text-text hover:border-primary/60',
                  ].join(' ')}
                >
                  <strong className="text-sm sm:text-base">{t(m.labelKey)}</strong>
                  <span className="text-xs sm:text-sm opacity-90">{t(m.descKey)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {mode !== 'daily' && (
          <Input
            as="select"
            id="quiz-topic-select"
            label={t('chooseTopic')}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            {TOPICS.map((tp) => (
              <option key={tp} value={tp}>
                {tp === 'all' ? t('allTopics') : t(`games:topics.${tp}`, { defaultValue: tp })}
              </option>
            ))}
          </Input>
        )}

        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm sm:text-base font-medium text-text">
          <input
            type="checkbox"
            checked={timerEnabled}
            onChange={(e) => setTimerEnabled(e.target.checked)}
            className="h-5 w-5 rounded border-border accent-primary"
          />
          <span>{t('visualTimerToggle')}</span>
        </label>

        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={startSession} loading={loading}>
            {loading ? t('loadingGame') : t('startQuiz')}
          </Button>
          <Button variant="secondary" onClick={onExit}>
            {t('exit')}
          </Button>
        </div>
      </div>
    );
  }

  const ruleHint = session?.ruleHint?.[lang] || session?.ruleHint?.en || '';
  const hintsAllowed = session?.hintsAllowed !== false;
  const totalQ = session.questions.length;

  return (
    <div className="space-y-4">
      {session.dailyAlreadyAwarded && <Alert tone="info">{t('dailyAlreadyClaimedNote')}</Alert>}
      {ruleHint && <Alert tone="info">{ruleHint}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-text-muted">
        <Meter
          label={
            hintsAllowed && currentQuestion?.topic
              ? `${currentIdx + 1} / ${totalQ} · ${t(`games:topics.${currentQuestion.topic}`, { defaultValue: currentQuestion.topic })}`
              : `${currentIdx + 1} / ${totalQ}`
          }
          value={currentIdx + 1}
          max={totalQ}
          valueText={`${Math.round(((currentIdx + 1) / totalQ) * 100)}%`}
          className="flex-1 min-w-44"
        />
        <div className="flex items-center gap-2">
          {session.mode === 'lives' && (
            <Badge tone="danger" aria-live="polite">
              <span aria-hidden="true">{'❤️'.repeat(Math.max(0, lives))}</span>
              <span>{t('games:quiz.livesBadge', { count: lives })}</span>
            </Badge>
          )}
          {timerEnabled && hintsAllowed && (
            <Badge tone={secondsLeft <= 5 ? 'warning' : 'neutral'}>
              <span aria-hidden="true">⏱</span>
              <span>
                {secondsLeft > 0 ? t('games:quiz.secondsShort', { count: secondsLeft }) : t('takeYourTime')}
              </span>
            </Badge>
          )}
        </div>
      </div>

      <h3 className="m-0 text-lg font-bold text-text sm:text-xl">
        {currentQuestion?.text?.[lang] || currentQuestion?.text?.en}
      </h3>

      <div className="grid gap-2.5">
        {(currentQuestion?.options || []).map((opt, idx) => {
          const isCorrectChoice = answerFeedback && idx === answerFeedback.correctIndex;
          const isWrongSelected =
            answerFeedback && idx === selectedIdx && !answerFeedback.correct;

          const stateClass = isCorrectChoice
            ? 'border-success bg-success-soft text-on-success-soft font-bold'
            : isWrongSelected
              ? 'border-danger bg-danger-soft text-on-danger-soft font-bold'
              : 'border-border-subtle bg-surface text-text hover:border-primary';

          return (
            <button
              key={idx}
              type="button"
              disabled={Boolean(answerFeedback) || loading}
              onClick={() => handleSelectOption(idx)}
              className={[
                'flex min-h-11 items-center justify-between gap-3 rounded-control border-2 px-4 py-3 text-left text-sm sm:text-base font-medium',
                'transition-colors duration-150 motion-reduce:transition-none disabled:cursor-default',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                stateClass,
              ].join(' ')}
            >
              <span>{opt?.[lang] || opt?.en}</span>
              {isCorrectChoice && <span aria-hidden="true">✓</span>}
              {isWrongSelected && <span aria-hidden="true">✗</span>}
            </button>
          );
        })}
      </div>

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      {answerFeedback && (
        <Alert
          tone={answerFeedback.correct ? 'success' : 'danger'}
          title={answerFeedback.correct ? `✅ ${t('correct')}` : `❌ ${t('incorrect')}`}
        >
          <p className="m-0 text-sm sm:text-base">
            {answerFeedback.explanation?.[lang] || answerFeedback.explanation?.en}
          </p>
          <div className="mt-3">
            <Button variant="primary" onClick={handleNext}>
              {answerFeedback.completed || currentIdx >= totalQ - 1
                ? t('finishSample')
                : t('nextQuestion')}
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
}

export default EcoQuiz;
