import React, { useState, useEffect, useContext, useMemo } from 'react';
import {
  Trophy, Zap, BookOpen, Award, Leaf, Recycle, Calendar,
  Target, TrendingDown, Home, ClipboardCheck,
  User, LogOut, Bell, Puzzle, Flame, MessageSquare, Star
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import ChatBot from '../../components/ChatBot/ChatBot.jsx';
import UserContext from '../../context/UserContext.jsx';
import { formatDate, formatNumber } from '../../i18n/formatters';
import { getGamesForBand } from '../../games/registry';
import { AppShell } from '../layout/AppShell';
import { Alert, Badge, Button, Card, EmptyState, Meter, Skeleton, Spinner } from '../ui';
import { TASK_TYPE_LABELS, fetchStudentTasks } from '../../pages/tasks/tasksApi';
import { buildStudyNavItems, performLogout } from '../../pages/study/studyNav';

const badges = [];

const StudentDashboard = () => {
  const { studentData, isLoading, lang } = useContext(UserContext);
  const { t } = useTranslation(['common', 'dashboard', 'nav', 'games']);
  const location = useLocation();

  const [flashError, setFlashError] = useState(() => location.state?.flashError || '');

  const navigate = useNavigate();
  const [assignedTasks, setAssignedTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [gameProgressMap, setGameProgressMap] = useState({});
  const [studyProgress, setStudyProgress] = useState(null);

  const [flashSuccess, setFlashSuccess] = useState('');

  useEffect(() => {
    if (location.state?.flashError) {
      setFlashError(location.state.flashError);
    }
  }, [location.state]);

  useEffect(() => {
    if (studentData?._id) {
      const fetchTasks = async () => {
        setTasksLoading(true);
        try {
          const list = await fetchStudentTasks();
          setAssignedTasks(list);
        } catch (error) {
          console.error('Error fetching tasks:', error);
          if (error.response && error.response.status === 404) {
            setAssignedTasks([]);
          }
        } finally {
          setTasksLoading(false);
        }
      };

      fetchTasks();
      api
        .get('/game-progress')
        .then((res) => {
          const map = {};
          for (const g of res.data?.games || []) {
            map[g.gameId] = g;
          }
          setGameProgressMap(map);
        })
        .catch(() => {
          // Safe fallback if progress endpoint unavailable
        });

      api
        .get('/study/progress')
        .then((res) => {
          setStudyProgress(res.data || null);
        })
        .catch(() => {
          // Safe fallback if study progress unavailable
        });
    }
  }, [studentData]);

  // Compute Tasks Due & Notifications
  const pendingTodoTasks = useMemo(
    () =>
      assignedTasks.filter(
        (task) =>
          !task.mySubmission ||
          task.mySubmission.status === 'returned' ||
          task.mySubmission.status === 'rejected'
      ),
    [assignedTasks]
  );

  const dueTodayTasks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return assignedTasks.filter((task) => {
      const d = new Date(task.dueDate);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === today.getTime();
    });
  }, [assignedTasks]);

  // Compute Environmental Impact
  const impactStats = useMemo(() => {
    const points = studentData?.ecoPoints || 0;
    const co2 = (points * 0.15).toFixed(1);
    const plastic = (points * 0.05).toFixed(1);
    return {
      co2Saved: co2,
      treesPlanted: Math.floor(co2 / 20) || 1,
      plasticReduced: plastic,
      bottlesDiverted: Math.floor(plastic / 0.02) || 5,
      weeklyGoal: Math.min(100, Math.floor(((points % 100) / 100) * 100)) || 0,
    };
  }, [studentData?.ecoPoints]);

  const studentBand = studentData?.band || 'explorer';
  const availableGames = useMemo(() => {
    return getGamesForBand(studentBand);
  }, [studentBand]);

  const scrollToSection = (sectionId) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLogout = () => {
    performLogout(t('dashboard:student.logoutConfirm'));
  };

  const navItems = buildStudyNavItems(handleLogout, {
    t,
    tasksBadge: pendingTodoTasks.length,
    notificationsBadge: dueTodayTasks.length,
    onDashboardClick: () => scrollToSection('dashboard-top'),
  });

  if (isLoading || !studentData) {
    return (
      <AppShell pageTitle={t('dashboard:student.pageTitle')} brandTo="/student-dashboard" navItems={[]}>
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6" aria-busy="true">
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <Spinner size="md" label={t('dashboard:student.loadingLabel')} />
              <p className="m-0 text-base font-semibold text-text">{t('dashboard:student.loading')}</p>
            </div>
            <Skeleton variant="heading" />
            <Skeleton variant="card" />
          </Card>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      pageTitle={t('dashboard:student.pageTitle')}
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {flashSuccess && (
          <Alert tone="success" onDismiss={() => setFlashSuccess('')}>
            {flashSuccess}
          </Alert>
        )}

        {flashError && (
          <Alert
            tone="danger"
            onDismiss={() => {
              setFlashError('');
              navigate(location.pathname, { replace: true, state: {} });
            }}
          >
            {flashError}
          </Alert>
        )}

        {/* Welcome Header Card */}
        <section
          id="dashboard-top"
          aria-labelledby="welcome-heading"
          className="rounded-card border border-primary/20 bg-primary text-on-primary p-6 shadow-eco-md sm:p-8"
        >
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <h1 id="welcome-heading" className="m-0 text-2xl font-extrabold sm:text-3xl">
                {t('dashboard:student.welcome', { name: studentData.name })}{' '}
                <span aria-hidden="true">🌱</span>
              </h1>
              <p className="m-0 text-base opacity-90">{t('dashboard:student.subtitle')}</p>
              {studentData?.streak > 0 && (
                <div className="inline-flex items-center gap-2 rounded-badge bg-black/20 px-3.5 py-1.5 text-sm font-bold">
                  <Flame size={16} aria-hidden="true" />
                  <span>{t('dashboard:student.streak', { count: studentData.streak })}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col items-start gap-2 rounded-control bg-black/15 p-4 md:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold opacity-90">{t('ecoPoints')}</span>
                <span className="rounded-badge bg-surface/95 px-2.5 py-0.5 text-xs font-bold capitalize text-text">
                  {t('bandLabel')}: {t(`dashboard:bands.${studentBand}`, { defaultValue: studentBand })}
                </span>
              </div>
              <div className="text-2xl font-extrabold sm:text-3xl">
                {formatNumber(studentData.ecoPoints ?? 0, lang)} {t('points')}
              </div>
            </div>
          </div>
        </section>

        {/* Stats Cards */}
        <section aria-label={t('dashboard:student.summaryStatsLabel')} className="grid gap-4 sm:grid-cols-3">
          <Card className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-primary-soft text-on-primary-soft"
            >
              <Zap size={22} />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-text">
                {formatNumber(studentData.ecoPoints ?? 0, lang)}
              </div>
              <div className="text-sm font-medium text-text-muted">{t('dashboard:student.ecoPoints')}</div>
              {studyProgress?.cardsCompleted > 0 && (
                <div className="text-xs font-semibold text-primary">
                  {formatNumber(studyProgress.cardsCompleted, lang)} {t('studyCardsCompletedStat')}
                </div>
              )}
            </div>
          </Card>

          <Card className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-primary-soft text-on-primary-soft"
            >
              <Award size={22} />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-text">{formatNumber(badges.length, lang)}</div>
              <div className="text-sm font-medium text-text-muted">{t('dashboard:student.badgesEarned')}</div>
            </div>
          </Card>

          <Card className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-primary-soft text-on-primary-soft"
            >
              <Trophy size={22} />
            </div>
            <div>
              <div className="text-2xl font-extrabold capitalize text-text">
                {t(`dashboard:bands.${studentBand}`, { defaultValue: studentBand })}
              </div>
              <div className="text-sm font-medium text-text-muted">{t('bandLabel')}</div>
            </div>
          </Card>
        </section>

        {/* Quick Actions */}
        <Card as="section" aria-labelledby="quick-actions-heading" className="space-y-4">
          <h2 id="quick-actions-heading" className="m-0 flex items-center gap-2 text-xl font-bold">
            <Target size={22} aria-hidden="true" className="text-accent" />
            <span>{t('dashboard:student.quickActions.heading')}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to={
                studyProgress?.continueChapter
                  ? `/student/study/${encodeURIComponent(studyProgress.continueChapter.documentId)}/card/${studyProgress.continueChapter.nextOrder}`
                  : '/student/study'
              }
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-base font-semibold text-on-primary no-underline hover:bg-primary-hover"
            >
              <BookOpen size={18} aria-hidden="true" />
              <span className="text-center">
                {studyProgress?.continueChapter
                  ? `${t('studyContinueHeading')}: ${studyProgress.continueChapter.title}`
                  : t('studyQuickActionTitle')}
              </span>
            </Link>
            <Link
              to="/student/play/eco-quiz"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-3 text-base font-semibold text-text no-underline hover:bg-surface-muted"
            >
              <BookOpen size={18} aria-hidden="true" />
              <span>{t('dashboard:student.quickActions.takeQuiz')}</span>
            </Link>
            <Link
              to="/student/tasks"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-3 text-base font-semibold text-text no-underline hover:bg-surface-muted"
            >
              <ClipboardCheck size={18} aria-hidden="true" />
              <span>
                {t('navTasks')} ({t('tasksDueCountLabel', { count: pendingTodoTasks.length })})
              </span>
            </Link>
            <Link
              to="/student/leaderboard"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-3 text-base font-semibold text-text no-underline hover:bg-surface-muted"
            >
              <Trophy size={18} aria-hidden="true" />
              <span>{t('dashboard:student.quickActions.viewLeaderboard')}</span>
            </Link>
          </div>
        </Card>

        {/* Eco Games */}
        <Card as="section" aria-labelledby="eco-games-heading" className="space-y-4">
          <h2 id="eco-games-heading" className="m-0 flex items-center gap-2 text-xl font-bold">
            <Puzzle size={22} aria-hidden="true" className="text-primary" />
            <span>{t('ecoGames')}</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {availableGames.map((game) => {
              const localizedTitle = game.title?.[lang] || game.title?.en || game.id;
              const prog = gameProgressMap[game.id];
              const starsEarned = prog?.totalStars || 0;
              const maxStars = prog?.maxStars || 15;
              const highestLevel = prog?.highestUnlocked || 1;
              return (
                <Link
                  to={`/student/play/${game.id}`}
                  key={game.id}
                  className="group flex min-h-11 flex-col justify-between gap-3 rounded-card border border-border-subtle bg-bg p-4 text-text no-underline transition-all duration-150 motion-reduce:transition-none hover:border-primary hover:bg-surface hover:shadow-eco-sm"
                >
                  <div className="flex items-start gap-3">
                    <div
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-primary-soft text-2xl leading-none"
                    >
                      {game.icon}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <span className="block text-base font-bold text-text group-hover:text-primary">
                        {localizedTitle}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="primary">
                          {t(`games:topics.${game.topic}`, { defaultValue: game.topic })}
                        </Badge>
                        <Badge tone="neutral">{t('highestUnlockedLabel', { level: highestLevel })}</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-border-subtle pt-2 text-xs font-semibold text-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Star size={14} aria-hidden="true" className="fill-warning text-warning" />
                      <span>{t('starsEarnedLabel', { stars: starsEarned, max: maxStars })}</span>
                    </span>
                    <span className="text-primary">{t('selectLevel')}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>

        {/* Badges Section */}
        <Card as="section" aria-labelledby="badges-heading" className="space-y-4">
          <h2 id="badges-heading" className="m-0 flex items-center gap-2 text-xl font-bold">
            <Award size={22} aria-hidden="true" className="text-primary" />
            <span>{t('dashboard:student.badges.heading')}</span>
          </h2>
          {badges.length === 0 ? (
            <p className="m-0 text-sm sm:text-base text-text-muted">
              {t('dashboard:student.badges.empty')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {badges.map((badge) => (
                <Badge key={badge.id} tone="primary">
                  {badge.name}
                </Badge>
              ))}
            </div>
          )}
        </Card>

        {/* Teacher-Assigned Tasks Section */}
        <Card as="section" id="challenges-section" aria-labelledby="tasks-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="tasks-heading" className="m-0 flex items-center gap-2 text-xl font-bold">
              <Calendar size={22} aria-hidden="true" className="text-primary" />
              <span>{t('dashboard:student.tasks.heading')}</span>
            </h2>
            <Link
              to="/student/tasks"
              className="inline-flex min-h-11 items-center rounded-control border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-text no-underline hover:bg-surface-muted"
            >
              {t('dashboard:student.tasks.viewAll', { count: assignedTasks.length })}
            </Link>
          </div>
          {tasksLoading ? (
            <div className="space-y-3" aria-busy="true">
              <Skeleton variant="card" />
            </div>
          ) : assignedTasks.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {assignedTasks.map((task) => {
                const subStatus = task.mySubmission?.status || null;
                return (
                  <div
                    key={task._id}
                    className="flex flex-col justify-between gap-4 rounded-card border border-border-subtle bg-bg p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-on-primary-soft"
                      >
                        <Award size={20} />
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <h3 className="m-0 text-base font-bold text-text">{task.title}</h3>
                        <p className="m-0 text-sm text-text-muted">{task.instructions || task.description}</p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Badge tone="primary">
                            {TASK_TYPE_LABELS[task.answerType || 'text']}
                          </Badge>
                          <Badge tone="neutral" icon={<Calendar size={12} />}>
                            {formatDate(task.dueDate, lang)}
                          </Badge>
                          <Badge tone="primary" icon={<Zap size={12} />}>
                            {t('dashboard:student.tasks.pointsBadge', { points: task.points })}
                          </Badge>
                          {subStatus && (
                            <Badge tone={subStatus === 'approved' ? 'success' : subStatus === 'returned' ? 'warning' : 'info'}>
                              {subStatus}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      onClick={() => navigate(`/student/tasks/${task._id}`)}
                    >
                      {subStatus === 'returned'
                        ? t('dashboard:student.tasks.actionResubmit')
                        : subStatus
                          ? t('dashboard:student.tasks.actionView')
                          : t('dashboard:student.tasks.actionOpen')}
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Calendar size={24} />}
              title={t('dashboard:student.tasks.emptyTitle')}
              description={t('dashboard:student.tasks.emptyDescription')}
            />
          )}
        </Card>

        {/* Environmental Impact */}
        <Card as="section" aria-labelledby="impact-heading" className="space-y-4">
          <h2 id="impact-heading" className="m-0 flex items-center gap-2 text-xl font-bold">
            <TrendingDown size={22} aria-hidden="true" className="text-primary" />
            <span>{t('dashboard:student.impact.heading')}</span>
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2 rounded-control border border-border-subtle bg-bg p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-text-muted">
                <Leaf size={16} aria-hidden="true" className="text-primary" />
                <span>{t('dashboard:student.impact.co2Saved')}</span>
              </div>
              <div className="text-2xl font-extrabold text-text">
                {t('dashboard:student.impact.kgValue', { value: impactStats.co2Saved })}
              </div>
              <p className="m-0 text-sm text-text-muted">
                {t('dashboard:student.impact.treesEquiv', { count: impactStats.treesPlanted })}
              </p>
            </div>

            <div className="space-y-2 rounded-control border border-border-subtle bg-bg p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-text-muted">
                <Recycle size={16} aria-hidden="true" className="text-accent" />
                <span>{t('dashboard:student.impact.plasticReduced')}</span>
              </div>
              <div className="text-2xl font-extrabold text-text">
                {t('dashboard:student.impact.kgValue', { value: impactStats.plasticReduced })}
              </div>
              <p className="m-0 text-sm text-text-muted">
                {t('dashboard:student.impact.bottlesDiverted', { count: impactStats.bottlesDiverted })}
              </p>
            </div>

            <div className="space-y-3 rounded-control border border-border-subtle bg-bg p-4">
              <Meter
                label={t('dashboard:student.impact.weeklyGoal')}
                value={impactStats.weeklyGoal}
                valueText={`${impactStats.weeklyGoal}%`}
                tone="primary"
              />
              <p className="m-0 text-sm text-text-muted">
                {t('dashboard:student.impact.keepGoing')}
              </p>
            </div>
          </div>
        </Card>
      </div>

      <ChatBot />
    </AppShell>
  );
};

export default StudentDashboard;
