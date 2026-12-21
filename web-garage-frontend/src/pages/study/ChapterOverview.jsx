import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Gamepad2 } from 'lucide-react';
import UserContext from '../../context/UserContext.jsx';
import { AppShell } from '../../components/layout/AppShell';
import {
  Alert,
  Badge,
  Button,
  Card,
  Meter,
  PageHeader,
  Skeleton,
} from '../../components/ui';
import { getGameById } from '../../games/registry';
import { fetchStudyChapter, pickLocalizedText } from './studyApi';
import { buildChapterSourceLine, buildStudyNavItems, performLogout } from './studyNav';

export default function ChapterOverview() {
  const { chapterId } = useParams();
  const navigate = useNavigate();
  const { studentData, lang } = useContext(UserContext) || {};
  const { t } = useTranslation('common');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadChapter = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchStudyChapter(chapterId);
      setData(res);
    } catch (err) {
      if (err?.response?.status === 403) {
        setErrorMsg(t('studyStudentOnlyError'));
      } else {
        setErrorMsg(t('studyLoadError'));
      }
    } finally {
      setLoading(false);
    }
  }, [chapterId, t]);

  useEffect(() => {
    loadChapter();
  }, [loadChapter]);

  const navItems = useMemo(() => buildStudyNavItems(performLogout), []);
  const studentBand = data?.chapter?.band || studentData?.band || 'explorer';

  const chapter = data?.chapter;
  const cards = data?.cards || [];
  const nextOrder = Math.min(data?.progress?.lastCardOrder || 1, Math.max(cards.length, 1));
  const suggestedGames = useMemo(() => {
    const ids = chapter?.suggestedGames || [];
    return ids
      .map((id) => getGameById(id))
      .filter((game) => game && game.bands.includes(studentBand));
  }, [chapter?.suggestedGames, studentBand]);

  return (
    <AppShell
      pageTitle={chapter?.title || t('studyTitle')}
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <PageHeader
          title={chapter?.title || t('studyTitle')}
          subtitle={buildChapterSourceLine(chapter, t)}
          actions={
            <Button variant="secondary" onClick={() => navigate('/student/study')}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{t('studyBackToStudy')}</span>
            </Button>
          }
        />

        {loading && (
          <Card className="space-y-4" aria-busy="true">
            <Skeleton variant="heading" />
            <Skeleton variant="line" />
            <Skeleton variant="line" />
            <Skeleton variant="line" className="w-2/3" />
          </Card>
        )}

        {!loading && errorMsg && (
          <Alert tone="danger" title={t('studyTitle')}>
            <div className="space-y-3">
              <p className="m-0">{errorMsg}</p>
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

        {!loading && !errorMsg && chapter && (
          <>
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {chapter.classLevel && (
                    <Badge tone="neutral">{t('studyClassTag', { level: chapter.classLevel })}</Badge>
                  )}
                  <Badge tone="primary">
                    {t('studyCardCount', { count: chapter.cardCount })}
                  </Badge>
                  <Badge tone="neutral">
                    {t('studyMinutes', { minutes: chapter.estimatedMinutes })}
                  </Badge>
                </div>

                <Button
                  variant="primary"
                  onClick={() =>
                    navigate(`/student/study/${encodeURIComponent(chapter.documentId)}/card/${nextOrder}`)
                  }
                >
                  <span>
                    {chapter.progressStatus === 'done'
                      ? t('studyReviewChapter')
                      : chapter.progressStatus === 'in_progress'
                        ? t('studyContinueBtn', { order: nextOrder })
                        : t('studyStartChapter')}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </div>

              <Meter
                value={chapter.completedCount}
                max={Math.max(chapter.cardCount, 1)}
                label={`${chapter.completedCount}/${chapter.cardCount} ${t('studyCardsCompletedStat')}`}
                valueText={`${chapter.percent}%`}
                tone={chapter.progressStatus === 'done' ? 'success' : 'primary'}
              />
            </Card>

            <section className="space-y-3" aria-labelledby="chapter-cards-heading">
              <h2 id="chapter-cards-heading" className="m-0 text-xl font-bold text-text">
                {t('studyCardsSectionTitle')}
              </h2>
              <ol className="m-0 list-none space-y-2.5 p-0">
                {cards.map((c) => {
                  const done = Boolean(c.progress?.completedAt);
                  const inProg = !done && (c.progress?.answeredCount || 0) > 0;
                  const cardTitle = pickLocalizedText(c.title, lang);

                  return (
                    <li key={c.cardId}>
                      <Link
                        to={`/student/study/${encodeURIComponent(chapter.documentId)}/card/${c.order}`}
                        className="flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-card border border-border-subtle bg-surface p-4 text-text no-underline shadow-eco-sm transition-colors hover:border-primary/50 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={done ? 'text-success' : 'text-text-muted'}
                          >
                            {done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-text">
                              {c.order}. {cardTitle}
                            </div>
                            {done && typeof c.progress?.accuracy === 'number' && (
                              <div className="text-xs text-text-muted">
                                {t('studyAccuracy')}: {Math.round(c.progress.accuracy * 100)}%
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {data?.allowDraftPreview && !c.reviewed && (
                            <Badge tone="warning">{t('studyDraftBadge')}</Badge>
                          )}
                          <Badge tone={done ? 'success' : inProg ? 'info' : 'neutral'}>
                            {done
                              ? t('studyStatusDone')
                              : inProg
                                ? t('studyStatusInProgress')
                                : t('studyStatusNotStarted')}
                          </Badge>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>

            {suggestedGames.length > 0 && (
              <Card className="space-y-3">
                <div className="flex items-center gap-2">
                  <Gamepad2 size={20} aria-hidden="true" className="text-primary" />
                  <h2 className="m-0 text-lg font-bold text-text">{t('studySuggestedGames')}</h2>
                </div>
                <div className="flex flex-wrap gap-3">
                  {suggestedGames.map((game) => (
                    <Button
                      key={game.id}
                      variant="secondary"
                      onClick={() => navigate(`/student/play/${game.id}`)}
                    >
                      <span aria-hidden="true">{game.icon}</span>
                      <span>
                        {t('studyPlayGame', {
                          title: pickLocalizedText(game.title, lang) || game.id,
                        })}
                      </span>
                    </Button>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
