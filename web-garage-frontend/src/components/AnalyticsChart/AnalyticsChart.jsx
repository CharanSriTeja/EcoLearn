import React from 'react';
import { Badge, Card, Meter } from '../ui';

const BAR_TONE_CLASSES = {
  Pending: 'bg-warning',
  Reviewed: 'bg-success',
  'Not Submitted': 'bg-border',
};

const AnalyticsChart = ({ submissions, students, tasks }) => {
  const isSubmitted = (s) => s.status === 'submitted' || s.status === 'pending';
  const isApproved = (s) => s.status === 'approved' || s.status === 'reviewed';
  const totalStudents = students.length;
  const totalSubmissions = submissions.length;
  const pendingSubmissions = submissions.filter(isSubmitted).length;
  const reviewedSubmissions = submissions.filter(isApproved).length;
  const averageScore =
    reviewedSubmissions > 0
      ? Math.round(
          submissions
            .filter((s) => isApproved(s) && (s.pointsAwarded ?? s.score))
            .reduce((sum, s) => sum + (s.pointsAwarded ?? s.score ?? 0), 0) / reviewedSubmissions
        )
      : 0;

  const submissionRate =
    totalStudents > 0 ? Math.round((totalSubmissions / totalStudents) * 100) : 0;

  const chartData = [
    { label: 'Pending', value: pendingSubmissions },
    { label: 'Reviewed', value: reviewedSubmissions },
    { label: 'Not Submitted', value: Math.max(0, totalStudents - totalSubmissions) },
  ];

  const maxValue = Math.max(...chartData.map((d) => d.value), 1);

  const taskStats = tasks.map((task) => {
    const tid = String(task._id || task.id || '');
    const taskSubmissions = submissions.filter(
      (s) => String(s.task?._id || s.task || s.taskId || '') === tid
    );
    const taskReviewed = taskSubmissions.filter(isApproved);
    return {
      taskTitle: task.title,
      submitted: taskSubmissions.length,
      reviewed: taskReviewed.length,
      pending: taskSubmissions.filter(isSubmitted).length,
      notSubmitted: Math.max(0, totalStudents - taskSubmissions.length),
    };
  });

  const getRecentActivity = () => {
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);

    return submissions
      .filter((s) => new Date(s.submittedDate) >= lastWeek)
      .sort((a, b) => new Date(b.submittedDate) - new Date(a.submittedDate))
      .slice(0, 5);
  };

  const recentActivity = getRecentActivity();

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="sm" className="text-center">
          <div className="text-2xl font-extrabold text-primary">{totalStudents}</div>
          <div className="text-sm font-medium text-text-muted">Total Students</div>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="text-2xl font-extrabold text-text">{totalSubmissions}</div>
          <div className="text-sm font-medium text-text-muted">Total Submissions</div>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="text-2xl font-extrabold text-accent">{submissionRate}%</div>
          <div className="text-sm font-medium text-text-muted">Submission Rate</div>
        </Card>
        <Card padding="sm" className="text-center">
          <div className="text-2xl font-extrabold text-text">{averageScore}</div>
          <div className="text-sm font-medium text-text-muted">Average Score</div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Submission Status Chart */}
        <Card className="space-y-4">
          <h3 className="m-0 text-lg font-bold text-text">Submission Status Overview</h3>
          <div
            className="grid h-44 grid-cols-3 items-end gap-4 rounded-control border border-border-subtle bg-surface-muted p-4"
            role="img"
            aria-label={`Submission status overview: Pending ${pendingSubmissions}, Reviewed ${reviewedSubmissions}, Not Submitted ${Math.max(0, totalStudents - totalSubmissions)}`}
          >
            {chartData.map((item) => {
              const pct = Math.round((item.value / maxValue) * 100);
              const barClass = BAR_TONE_CLASSES[item.label] || 'bg-primary';
              return (
                <div key={item.label} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="text-xs font-bold text-text">{item.value}</span>
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      style={{ '--bar-h': `${pct}%` }}
                      className={`w-10 max-w-full h-[var(--bar-h)] rounded-t-control transition-[height] duration-200 motion-reduce:transition-none forced-colors:bg-Highlight ${barClass}`}
                    />
                  </div>
                  <span className="text-center text-xs font-semibold text-text-muted">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>

          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
            {chartData.map((item) => {
              const dotClass = BAR_TONE_CLASSES[item.label] || 'bg-primary';
              const share = totalStudents > 0 ? Math.round((item.value / totalStudents) * 100) : 0;
              return (
                <li key={item.label} className="flex items-center gap-2 text-text">
                  <span aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-sm ${dotClass}`} />
                  <span>
                    <strong>{item.label}:</strong> {item.value} students ({share}%)
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* Task Performance */}
        <Card className="space-y-4">
          <h3 className="m-0 text-lg font-bold text-text">Task Performance</h3>
          {taskStats.length === 0 ? (
            <p className="m-0 text-sm text-text-muted">No tasks assigned yet.</p>
          ) : (
            <div className="space-y-4">
              {taskStats.map((task, index) => (
                <div
                  key={index}
                  className="space-y-2 rounded-control border border-border-subtle bg-surface-muted p-3.5"
                >
                  <div className="font-semibold text-text">{task.taskTitle}</div>
                  <div className="flex flex-wrap gap-3 text-xs font-medium text-text-muted">
                    <span>Reviewed: {task.reviewed}</span>
                    <span>Pending: {task.pending}</span>
                    <span>Not Submitted: {task.notSubmitted}</span>
                  </div>
                  <Meter
                    label="Submitted"
                    value={task.submitted}
                    max={Math.max(1, totalStudents)}
                    valueText={`${task.submitted} / ${totalStudents}`}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="space-y-4">
        <h3 className="m-0 text-lg font-bold text-text">Recent Activity (Last 7 Days)</h3>
        {recentActivity.length === 0 ? (
          <p className="m-0 text-sm text-text-muted">No recent submissions.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {recentActivity.map((activity, index) => (
              <li
                key={index}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface-muted px-4 py-3"
              >
                <div className="text-sm text-text">
                  <strong>{activity.studentName}</strong>{' '}
                  <span className="text-text-muted">submitted a task · </span>
                  <span className="text-text-muted">
                    {new Date(activity.submittedDate).toLocaleDateString()}
                  </span>
                </div>
                <Badge tone={activity.status === 'pending' ? 'warning' : 'success'}>
                  {activity.status === 'pending' ? 'Needs Review' : 'Reviewed'}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Performance Insights */}
      <Card className="space-y-4">
        <h3 className="m-0 text-lg font-bold text-text">Performance Insights</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-1">
            <div className="text-sm font-bold text-text">
              <span aria-hidden="true">📊 </span>Class Participation
            </div>
            <p className="m-0 text-sm text-text-muted">
              {submissionRate >= 80
                ? 'Excellent participation rate!'
                : submissionRate >= 60
                  ? 'Good participation, room for improvement'
                  : 'Low participation - consider sending reminders'}
            </p>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-1">
            <div className="text-sm font-bold text-text">
              <span aria-hidden="true">🎯 </span>Average Performance
            </div>
            <p className="m-0 text-sm text-text-muted">
              {averageScore >= 90
                ? 'Outstanding work quality!'
                : averageScore >= 75
                  ? 'Good quality submissions'
                  : averageScore >= 60
                    ? 'Average work, provide more guidance'
                    : 'Consider providing additional resources'}
            </p>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-1">
            <div className="text-sm font-bold text-text">
              <span aria-hidden="true">⚡ </span>Review Status
            </div>
            <p className="m-0 text-sm text-text-muted">
              {pendingSubmissions === 0
                ? 'All submissions reviewed!'
                : pendingSubmissions <= 3
                  ? 'Only a few submissions pending review'
                  : 'Multiple submissions need attention'}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default AnalyticsChart;
