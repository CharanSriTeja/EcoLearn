import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Hash,
  ListChecks,
  RotateCcw,
} from 'lucide-react';
import UserContext from '../../context/UserContext.jsx';
import { AppShell } from '../../components/layout/AppShell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Skeleton,
  Tabs,
} from '../../components/ui';
import { buildStudyNavItems, performLogout } from '../study/studyNav';
import {
  TASK_TYPE_LABELS,
  fetchStudentTasks,
  formatLocalDateTimeWithTz,
} from './tasksApi';

const TYPE_ICONS = {
  photo: Camera,
  text: FileText,
  number: Hash,
  choice: ListChecks,
  study: BookOpen,
};

const DUE_BADGE_TONE = {
  overdue: 'danger',
  due_soon: 'warning',
  upcoming: 'neutral',
};

const DUE_BADGE_KEY = {
  overdue: 'tasksDueOverdue',
  due_soon: 'tasksDueSoon',
  upcoming: 'tasksDueUpcoming',
};

function normalizeSubmissionStatus(sub) {
  if (!sub) return null;
  if (sub.status === 'pending') return 'submitted';
  if (sub.status === 'reviewed') return 'approved';
  if (sub.status === 'rejected') return 'returned';
  return sub.status;
}

export default function StudentTasksPage() {
  const { studentData } = useContext(UserContext) || {};
  const { t } = useTranslation('common');
  const navigate = useNavigate();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [activeTab, setActiveTab] = useState('todo');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    setForbidden(false);
    try {
      const list = await fetchStudentTasks();
      setTasks(list);
    } catch (err) {
      if (err?.response?.status === 403) {
        setForbidden(true);
        setErrorMsg('Tasks are available for student accounts only.');
      } else {
        setErrorMsg('Could not load your tasks. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const navItems = useMemo(() => buildStudyNavItems(performLogout), []);
  const studentBand = studentData?.band || 'explorer';

  const buckets = useMemo(() => {
    const todo = [];
    const submitted = [];
    const done = [];
    for (const task of tasks) {
      const st = normalizeSubmissionStatus(task.mySubmission);
      if (st === 'approved') done.push(task);
      else if (st === 'submitted') submitted.push(task);
      else todo.push(task);
    }
    return { todo, submitted, done };
  }, [tasks]);

  const renderTaskGrid = (list, emptyTitle) => {
    if (loading) {
      return (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
          <Card className="space-y-3"><Skeleton variant="heading" /><Skeleton variant="line" /></Card>
          <Card className="space-y-3"><Skeleton variant="heading" /><Skeleton variant="line" /></Card>
        </div>
      );
    }

    if (list.length === 0) {
      return (
        <EmptyState
          icon={<ClipboardCheck size={28} aria-hidden="true" />}
          title={emptyTitle}
        />
      );
    }

    return (
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((task) => {
          const Icon = TYPE_ICONS[task.answerType || 'text'] || FileText;
          const st = normalizeSubmissionStatus(task.mySubmission);
          const isReturned = st === 'returned';
          const isApproved = st === 'approved';
          const isClosed = task.status === 'closed';

          return (
            <Card key={task._id} className="flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="primary">
                      <Icon size={13} aria-hidden="true" className="mr-1 inline" />
                      {TASK_TYPE_LABELS[task.answerType || 'text']}
                    </Badge>
                    {!isApproved && task.dueState && (
                      <Badge tone={DUE_BADGE_TONE[task.dueState] || 'neutral'}>
                        {t(DUE_BADGE_KEY[task.dueState] || 'tasksDueUpcoming')}
                      </Badge>
                    )}
                    {isReturned && (
                      <Badge tone="warning">
                        <RotateCcw size={12} aria-hidden="true" className="mr-1 inline" />
                        Returned — edit needed
                      </Badge>
                    )}
                    {st === 'submitted' && <Badge tone="info">{t('subStatusSubmitted')}</Badge>}
                    {isApproved && (
                      <Badge tone="success">
                        <CheckCircle2 size={12} aria-hidden="true" className="mr-1 inline" />
                        {t('subStatusApproved')}
                      </Badge>
                    )}
                    {isClosed && <Badge tone="neutral">{t('taskStatusClosed')}</Badge>}
                  </div>
                  <Badge tone="neutral">
                    {isApproved
                      ? `${task.mySubmission?.pointsAwarded ?? 0}/${task.points} pts`
                      : `${task.points} pts`}
                  </Badge>
                </div>

                <h2 className="m-0 text-lg font-bold text-text">{task.title}</h2>
                <p className="m-0 line-clamp-2 text-sm text-text-muted">
                  {task.instructions || task.description}
                </p>

                <p className="m-0 flex items-center gap-1.5 text-xs text-text-muted">
                  <Calendar size={14} aria-hidden="true" />
                  <span>Due: {formatLocalDateTimeWithTz(task.dueDate)}</span>
                </p>
              </div>

              <div>
                <Button
                  variant={isReturned || !st ? 'primary' : 'secondary'}
                  onClick={() => navigate(`/student/tasks/${task._id}`)}
                >
                  <span>
                    {isReturned
                      ? 'Edit & Resubmit'
                      : isApproved || st === 'submitted'
                        ? 'View Submission'
                        : 'Open Task'}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <AppShell
      pageTitle={t('tasksTitle')}
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <PageHeader
          title={t('tasksTitle')}
          subtitle={t('tasksSubtitle')}
          actions={
            <Button variant="secondary" onClick={() => navigate('/student-dashboard')}>
              {t('studyBackToDashboard')}
            </Button>
          }
        />

        {errorMsg && (
          <Alert tone="danger" title={t('tasksTitle')}>
            <div className="space-y-3">
              <p className="m-0">{errorMsg}</p>
              {!forbidden && (
                <Button variant="secondary" onClick={loadTasks}>
                  {t('retry')}
                </Button>
              )}
            </div>
          </Alert>
        )}

        {!errorMsg && (
          <Tabs
            label="Task filter tabs"
            activeId={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: 'todo',
                label: `${t('tasksTabTodo')} (${buckets.todo.length})`,
                content: renderTaskGrid(buckets.todo, t('tasksEmptyTodo')),
              },
              {
                id: 'submitted',
                label: `${t('tasksTabSubmitted')} (${buckets.submitted.length})`,
                content: renderTaskGrid(buckets.submitted, t('tasksEmptySubmitted')),
              },
              {
                id: 'done',
                label: `${t('tasksTabDone')} (${buckets.done.length})`,
                content: renderTaskGrid(buckets.done, t('tasksEmptyDone')),
              },
            ]}
          />
        )}
      </div>
    </AppShell>
  );
}
