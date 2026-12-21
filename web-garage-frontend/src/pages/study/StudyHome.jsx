import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BookOpen, CheckCircle2, Clock, Sparkles } from 'lucide-react';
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
import { fetchStudyChapters, fetchStudyProgress } from './studyApi';
import { buildChapterSourceLine, buildStudyNavItems, performLogout } from './studyNav';

const STATUS_BADGE_TONE = {
  done: 'success',
  in_progress: 'info',
  not_started: 'neutral',
};

export default function StudyHome() {
  const { studentData } = useContext(UserContext) || {};
  const { t } = useTranslation('common');
  const navigate = useNavigate();

  const [chaptersData, setChaptersData] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [forbidden, setForbidden] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    setForbidden(false);
    try {
      const [chRes, progRes] = await Promise.all([
        fetchStudyChapters(),
        fetchStudyProgress(),
      ]);
      setChaptersData(chRes);
      setProgressData(progRes);
    } catch (err) {
      if (err?.response?.status === 403) {
        setForbidden(true);
        setErrorMsg(t('studyStudentOnlyError'));
      } else {
        setErrorMsg(t('studyLoadError'));
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const navItems = useMemo(() => buildStudyNavItems(performLogout), []);

  const groupedChapters = useMemo(() => {
    const chapters = chaptersData?.chapters || [];
    const groups = new Map();
    for (const ch of chapters) {
      const subjectKey = ch.subject?.trim() || t('studySubjectGeneral');
      if (!groups.has(subjectKey)) groups.set(subjectKey, []);
      groups.get(subjectKey).push(ch);
    }
    return Array.from(groups.entries());
  }, [chaptersData, t]);

  const studentBand = chaptersData?.band || studentData?.band || 'explorer';
  const continueChapter = progressData?.continueChapter || null;

  return (
    <AppShell
      pageTitle={t('studyTitle')}
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <PageHeader
          title={t('studyTitle')}
          subtitle={t('studySubtitle')}
          actions={
            <Button
              variant="secondary"
              onClick={() => navigate('/student-dashboard')}
            >
              {t('studyBackToDashboard')}
            </Button>
          }
        />

        {loading && (
          <div className="space-y-4" aria-busy="true">
            <Card className="space-y-3">
              <Skeleton variant="heading" />
              <Skeleton variant="line" className="w-2/3" />
              <Skeleton variant="line" className="w-1/2" />
            </Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="space-y-3">
                <Skeleton variant="heading" />
                <Skeleton variant="line" />
                <Skeleton variant="line" className="w-3/4" />
              </Card>
              <Card className="space-y-3">
                <Skeleton variant="heading" />
                <Skeleton variant="line" />
                <Skeleton variant="line" className="w-3/4" />
              </Card>
            </div>
          </div>
        )}

        {!loading && errorMsg && (
          <Alert tone="danger" title={t('studyTitle')}>
            <div className="space-y-3">
              <p className="m-0">{errorMsg}</p>
              {!forbidden ? (
                <Button variant="secondary" onClick={loadData}>
                  {t('studyRetry')}
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => navigate('/')}>
                  {t('studyBackToDashboard')}
                </Button>
              )}
            </div>
          </Alert>
        )}

        {!loading && !errorMsg && continueChapter && (
          <Card className="border-primary/40 bg-primary-soft/60">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">
                    <Sparkles size={14} aria-hidden="true" className="mr-1 inline" />
                    {t('studyContinueHeading')}
                  </Badge>
                </div>
                <h2 className="m-0 text-xl font-bold text-text">{continueChapter.title}</h2>
                <Meter
                  value={continueChapter.completedCount}
                  max={Math.max(continueChapter.cardCount, 1)}
                  label={`${continueChapter.completedCount}/${continueChapter.cardCount} ${t('studyCardsCompletedStat')}`}
                  valueText={`${continueChapter.percent}%`}
                  tone="primary"
                />
              </div>

              <Button
                variant="primary"
                onClick={() =>
                  navigate(
                    `/student/study/${encodeURIComponent(continueChapter.documentId)}/card/${continueChapter.nextOrder}`
                  )
                }
              >
                <span>{t('studyContinueBtn', { order: continueChapter.nextOrder })}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Button>
            </div>
          </Card>
        )}

        {!loading && !errorMsg && groupedChapters.length === 0 && (
          <EmptyState
            icon={<BookOpen size={28} aria-hidden="true" />}
            title={t('studyEmptyTitle')}
            description={t('studyEmptyDesc')}
            action={
              <Button variant="secondary" onClick={() => navigate('/student-dashboard')}>
                {t('studyBackToDashboard')}
              </Button>
            }
          />
        )}

        {!loading && !errorMsg && groupedChapters.length > 0 && (
          <div className="space-y-8">
            {groupedChapters.map(([subject, chapters]) => (
              <section key={subject} className="space-y-4">
                <h2 className="m-0 text-xl font-bold text-text">{subject}</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {chapters.map((ch) => {
                    const statusKey =
                      ch.progressStatus === 'done'
                        ? 'studyStatusDone'
                        : ch.progressStatus === 'in_progress'
                          ? 'studyStatusInProgress'
                          : 'studyStatusNotStarted';
                    const ctaKey =
                      ch.progressStatus === 'done'
                        ? 'studyReviewChapter'
                        : ch.progressStatus === 'in_progress'
                          ? 'studyContinueChapter'
                          : 'studyStartChapter';
                    const sourceLine = buildChapterSourceLine(ch, t);

                    return (
                      <Card key={ch.documentId} className="flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {ch.isOwnClass && (
                              <Badge tone="primary">{t('studyYourClassTag')}</Badge>
                            )}
                            {ch.classLevel && (
                              <Badge tone="neutral">
                                {t('studyClassTag', { level: ch.classLevel })}
                              </Badge>
                            )}
                            <Badge tone={STATUS_BADGE_TONE[ch.progressStatus] || 'neutral'}>
                              {ch.progressStatus === 'done' && (
                                <CheckCircle2 size={13} aria-hidden="true" className="mr-1 inline" />
                              )}
                              {t(statusKey)}
                            </Badge>
                            {chaptersData?.allowDraftPreview && ch.status !== 'published' && (
                              <Badge tone="warning">{t('studyDraftBadge')}</Badge>
                            )}
                          </div>

                          <div>
                            <h3 className="m-0 text-lg font-bold text-text">
                              <Link
                                to={`/student/study/${encodeURIComponent(ch.documentId)}`}
                                className="rounded-sm text-text no-underline hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {ch.title}
                              </Link>
                            </h3>
                            {sourceLine && (
                              <p className="m-0 mt-1 text-xs font-medium text-text-muted">
                                {sourceLine}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-sm text-text-muted">
                            <span className="inline-flex items-center gap-1.5">
                              <BookOpen size={16} aria-hidden="true" />
                              {t('studyCardCount', { count: ch.cardCount })}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock size={16} aria-hidden="true" />
                              {t('studyMinutes', { minutes: ch.estimatedMinutes })}
                            </span>
                          </div>

                          <Meter
                            value={ch.completedCount}
                            max={Math.max(ch.cardCount, 1)}
                            valueText={`${ch.completedCount}/${ch.cardCount} (${ch.percent}%)`}
                            tone={ch.progressStatus === 'done' ? 'success' : 'primary'}
                          />
                        </div>

                        <div className="flex flex-wrap gap-3 pt-1">
                          <Button
                            variant="primary"
                            onClick={() =>
                              navigate(`/student/study/${encodeURIComponent(ch.documentId)}`)
                            }
                          >
                            <span>{t(ctaKey)}</span>
                            <ArrowRight size={16} aria-hidden="true" />
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
