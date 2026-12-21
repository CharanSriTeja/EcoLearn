import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, ArrowLeft, Zap, AlertTriangle, Calendar } from 'lucide-react';
import api from '../../utils/api';
import UserContext from '../../context/UserContext';
import { formatDate } from '../../i18n/formatters';
import { AppShell } from '../layout/AppShell';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton, Spinner } from '../ui';
import { buildStudyNavItems, performLogout } from '../../pages/study/studyNav';

const NotificationsPage = () => {
  const { studentData, lang } = useContext(UserContext);
  const { t } = useTranslation(['dashboard', 'nav']);
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!studentData?._id) {
      setLoading(false);
      return;
    }

    const fetchNotifications = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await api.get(`/tasks/student/${studentData._id}`);

        const assignedTasks = Array.isArray(response.data) ? response.data : [];
        // Filter tasks due today or overdue
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const urgentTasks = assignedTasks.filter((task) => {
          const d = new Date(task.dueDate);
          d.setHours(0, 0, 0, 0);
          return d.getTime() <= today.getTime();
        });

        setNotifications(urgentTasks);
      } catch (err) {
        console.error('Error fetching tasks for notifications:', err);
        setError(t('dashboard:notifications.errorMessage'));
      } finally {
        setLoading(false);
      }
    };
    fetchNotifications();
  }, [studentData, t]);

  const studentNav = buildStudyNavItems(
    () => performLogout(t('dashboard:student.logoutConfirm')),
    { t }
  );

  return (
    <AppShell
      pageTitle={t('dashboard:notifications.pageTitle')}
      brandTo="/student-dashboard"
      navItems={studentNav}
    >
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          title={t('dashboard:notifications.heading')}
          subtitle={t('dashboard:notifications.subtitle')}
          backAction={
            <Button variant="ghost" size="sm" onClick={() => navigate('/student-dashboard')}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>{t('nav:public.backToDashboard')}</span>
            </Button>
          }
        />

        {error && (
          <Alert tone="danger" title={t('dashboard:notifications.errorTitle')}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Card className="space-y-4" aria-busy="true">
            <div className="flex items-center gap-3">
              <Spinner size="md" label={t('dashboard:notifications.loadingLabel')} />
              <p className="m-0 text-base font-semibold">{t('dashboard:notifications.loading')}</p>
            </div>
            <Skeleton variant="card" />
          </Card>
        ) : notifications.length > 0 ? (
          <div className="space-y-4">
            {notifications.map((task) => {
              const dueDate = new Date(task.dueDate);
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              dueDate.setHours(0, 0, 0, 0);
              const isOverdue = dueDate < today;

              return (
                <Card
                  key={task._id}
                  className={[
                    'flex flex-col justify-between gap-4 border-l-4 sm:flex-row sm:items-center',
                    isOverdue ? 'border-l-danger' : 'border-l-warning',
                  ].join(' ')}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={isOverdue ? 'danger' : 'warning'}
                        icon={<AlertTriangle size={14} />}
                      >
                        {isOverdue
                          ? t('dashboard:notifications.overdueBadge')
                          : t('dashboard:notifications.dueTodayBadge')}
                      </Badge>
                      <Badge tone="neutral" icon={<Calendar size={14} />}>
                        {formatDate(dueDate, lang)}
                      </Badge>
                      <Badge tone="primary" icon={<Zap size={14} />}>
                        {t('dashboard:notifications.pointsAtStake', { count: task.points })}
                      </Badge>
                    </div>
                    <h2 className="m-0 text-lg font-bold text-text">{task.title}</h2>
                    <p className="m-0 text-sm sm:text-base text-text-muted">{task.description}</p>
                  </div>

                  <Button
                    variant="primary"
                    onClick={() => navigate('/student-dashboard')}
                    className="shrink-0"
                  >
                    {t('dashboard:notifications.completeAction')}
                  </Button>
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Bell size={26} />}
            title={t('dashboard:notifications.emptyTitle')}
            description={t('dashboard:notifications.emptyDescription')}
            action={
              <Button variant="primary" onClick={() => navigate('/student-dashboard')}>
                {t('dashboard:notifications.returnAction')}
              </Button>
            }
          />
        )}
      </div>
    </AppShell>
  );
};

export default NotificationsPage;
