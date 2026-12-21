import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BookOpen, CheckCircle2, Gamepad2, RotateCcw } from 'lucide-react';
import { Badge, Button, Card } from '../../components/ui';
import { ResultCelebration } from '../../games/ResultCelebration';
import { getGameById } from '../../games/registry';
import { pickLocalizedText } from './studyApi';

export function ChapterComplete({
  chapter,
  cards = [],
  chapterBonus = 0,
  newTotalPoints = null,
  studentBand = 'explorer',
  lang = 'en',
}) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const completedCards = cards.filter((c) => c.progress?.completedAt);
    const accuracies = completedCards
      .map((c) => c.progress?.accuracy)
      .filter((a) => typeof a === 'number');
    const overallAccuracy =
      accuracies.length > 0
        ? Math.round((accuracies.reduce((s, a) => s + a, 0) / accuracies.length) * 100)
        : 100;
    const totalStudyPoints =
      completedCards.reduce((s, c) => s + (c.progress?.pointsAwarded || 0), 0) +
      (chapterBonus || chapter?.chapterBonusAwarded || 0);
    const weakCards = cards.filter(
      (c) => typeof c.progress?.accuracy === 'number' && c.progress.accuracy < 1
    );
    return {
      completedCount: completedCards.length || cards.length,
      overallAccuracy,
      totalStudyPoints,
      weakCards,
    };
  }, [cards, chapter?.chapterBonusAwarded, chapterBonus]);

  const suggestedGames = useMemo(() => {
    const ids = chapter?.suggestedGames || [];
    return ids
      .map((id) => getGameById(id))
      .filter((game) => game && game.bands.includes(studentBand));
  }, [chapter?.suggestedGames, studentBand]);

  const bonusEarned = chapterBonus || chapter?.chapterBonusAwarded || 0;
  const stars = stats.overallAccuracy >= 90 ? 3 : stats.overallAccuracy >= 70 ? 2 : 1;

  return (
    <div className="space-y-6">
      <ResultCelebration
        customStudy={{
          key: `chapter:${chapter.documentId}:${stats.overallAccuracy}`,
          passed: true,
          stars,
          badgeLabel: t('studyTitle'),
          tierBadgeLabel: t('studyStatusDone'),
          title: chapter.title,
          headingText: t('studyChapterCompleteTitle'),
          statusText: t('studyChapterCompleteStatus', {
            count: cards.length,
            title: chapter.title,
          }),
          pointsAwarded: stats.totalStudyPoints - bonusEarned,
          bonusPoints: bonusEarned,
          bonusText: t('studyChapterBonusText', { points: bonusEarned }),
          newTotalPoints: newTotalPoints ?? undefined,
          accuracyPercent: stats.overallAccuracy,
          actions: (primaryBtnRef) => (
            <>
              {suggestedGames[0] ? (
                <Button
                  ref={primaryBtnRef}
                  variant="primary"
                  onClick={() => navigate(`/student/play/${suggestedGames[0].id}`)}
                >
                  <Gamepad2 size={18} aria-hidden="true" />
                  <span>
                    {t('studyPlayGame', {
                      title: pickLocalizedText(suggestedGames[0].title, lang),
                    })}
                  </span>
                </Button>
              ) : (
                <Button
                  ref={primaryBtnRef}
                  variant="primary"
                  onClick={() => navigate('/student/play/eco-quiz')}
                >
                  <Gamepad2 size={18} aria-hidden="true" />
                  <span>{t('studyPlayEcoQuiz')}</span>
                </Button>
              )}
              <Button variant="secondary" onClick={() => navigate('/student/study')}>
                <BookOpen size={16} aria-hidden="true" />
                <span>{t('studyBackToStudy')}</span>
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  navigate(`/student/study/${encodeURIComponent(chapter.documentId)}`)
                }
              >
                {t('studyBackToChapter')}
              </Button>
            </>
          ),
        }}
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-lg font-bold text-text">{t('studyWeakTopicsHeading')}</h3>
          <Badge tone="neutral">
            {stats.completedCount}/{cards.length} {t('studyCardsCompletedStat')}
          </Badge>
        </div>

        {stats.weakCards.length === 0 ? (
          <div className="flex items-start gap-2.5 rounded-control border border-success/30 bg-success-soft p-3.5 text-sm font-medium text-on-success-soft">
            <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
            <p className="m-0">{t('studyAllMastered')}</p>
          </div>
        ) : (
          <ul className="m-0 list-none space-y-2 p-0">
            {stats.weakCards.map((wc) => (
              <li
                key={wc.cardId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border-subtle bg-surface-muted px-4 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-text">
                    {wc.order}. {pickLocalizedText(wc.title, lang)}
                  </div>
                  <div className="text-xs text-text-muted">
                    {t('studyAccuracy')}: {Math.round((wc.progress?.accuracy || 0) * 100)}%
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() =>
                    navigate(
                      `/student/study/${encodeURIComponent(chapter.documentId)}/card/${wc.order}`
                    )
                  }
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>{t('studyReviewChapter')}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {suggestedGames.length > 1 && (
        <Card className="space-y-3">
          <h3 className="m-0 text-lg font-bold text-text">{t('studySuggestedGames')}</h3>
          <div className="flex flex-wrap gap-3">
            {suggestedGames.map((g) => (
              <Button
                key={g.id}
                variant="secondary"
                onClick={() => navigate(`/student/play/${g.id}`)}
              >
                <span>{pickLocalizedText(g.title, lang) || g.id}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export default ChapterComplete;
