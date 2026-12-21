import React, { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCircle,
  ClipboardCheck,
  Home,
  LogOut,
  MessageSquare,
  Puzzle,
  Trophy,
  User,
} from 'lucide-react';
import UserContext from '../context/UserContext.jsx';
import { AppShell } from '../components/layout/AppShell';
import { Alert, Badge, Button, Card, PageHeader, Skeleton, Spinner } from '../components/ui';

export default function StudyTasksPage() {
  const { studentData, isLoading } = useContext(UserContext);
  const { t } = useTranslation('common');
  const [studyTaskCompleted, setStudyTaskCompleted] = useState(false);

  const studentBand = studentData?.band || 'explorer';

  const handleLogout = () => {
    if (window.confirm('Are you sure you want to logout?')) {
      localStorage.removeItem('token');
      localStorage.removeItem('userToken');
      window.location.href = '/login';
    }
  };

  const navItems = [
    { to: '/student-dashboard', label: 'Dashboard', icon: <Home size={18} /> },
    { to: '/student/tasks', label: 'Tasks', icon: <ClipboardCheck size={18} /> },
    { to: '/student/study', label: 'Study', icon: <BookOpen size={18} /> },
    { to: '/chat', label: 'EcoGuide', icon: <MessageSquare size={18} /> },
    { to: '/student/leaderboard', label: 'Leaderboard', icon: <Trophy size={18} /> },
    { to: '/notifications', label: 'Notifications', icon: <Bell size={18} /> },
    { to: '/profile', label: 'Profile', icon: <User size={18} /> },
    { label: 'Logout', icon: <LogOut size={18} />, onClick: handleLogout, variant: 'danger' },
  ];

  if (isLoading && !studentData) {
    return (
      <AppShell pageTitle="Study Tasks" brandTo="/student-dashboard" navItems={[]}>
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6" aria-busy="true">
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <Spinner size="md" label="Loading study tasks" />
              <p className="m-0 text-base font-semibold text-text">Loading study tasks...</p>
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
      pageTitle="Study Tasks"
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <PageHeader
          title="Study Tasks"
          subtitle="Focused reading and concept guides for your learning band."
          actions={
            <Link
              to="/student-dashboard"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-sm font-semibold text-text no-underline transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          }
        />

        <Card as="section" id="study-section" aria-labelledby="study-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="study-heading" className="m-0 flex items-center gap-2 text-xl font-bold text-text">
              <BookOpen size={22} aria-hidden="true" className="text-accent" />
              <span>Today&apos;s Study Task</span>
            </h2>
            <Badge tone="primary" className="capitalize">
              {t('bandLabel')}: {studentBand}
            </Badge>
          </div>

          <div className="space-y-4 rounded-control border border-border-subtle bg-bg p-4 sm:p-5">
            <h3 className="m-0 text-lg font-bold text-text">Understanding Carbon Footprints</h3>
            <p className="m-0 text-sm sm:text-base text-text-muted">
              Learn about carbon footprints and how individual actions impact the environment. This comprehensive guide covers measurement techniques, reduction strategies, and personal action plans.
            </p>
            {!studyTaskCompleted ? (
              <Button variant="primary" onClick={() => setStudyTaskCompleted(true)}>
                <CheckCircle size={18} aria-hidden="true" />
                <span>Mark as Completed</span>
              </Button>
            ) : (
              <Alert tone="success">Completed! Great job! 🎉</Alert>
            )}
          </div>
        </Card>

        <Card as="section" aria-labelledby="study-next-heading" className="space-y-4">
          <h2 id="study-next-heading" className="m-0 text-lg font-bold text-text">
            Apply What You Studied
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/student/play/eco-quiz"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm sm:text-base font-semibold text-on-primary no-underline transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Puzzle size={18} aria-hidden="true" />
              <span>Take Eco Quiz</span>
            </Link>
            <Link
              to="/chat"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2.5 text-sm sm:text-base font-semibold text-text no-underline transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MessageSquare size={18} aria-hidden="true" />
              <span>Ask EcoGuide AI</span>
            </Link>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
