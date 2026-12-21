import React, { useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, Input, Skeleton } from '../../components/ui';
import SubmissionModal from '../../components/SubmissionModal/SubmissionModal';
import {
  TASK_TYPE_LABELS,
  approveSubmission,
  formatLocalDateTimeWithTz,
  returnSubmission,
} from './tasksApi';

const STATUS_TONE = {
  submitted: 'info',
  pending: 'info',
  returned: 'warning',
  rejected: 'warning',
  approved: 'success',
  reviewed: 'success',
};

export function TeacherReviewQueue({
  submissions = [],
  classes = [],
  tasks = [],
  loading = false,
  error = '',
  initialTaskFilter = '',
  onRefresh,
}) {
  const [statusFilter, setStatusFilter] = useState('submitted');
  const [classFilter, setClassFilter] = useState('all');
  const [taskFilter, setTaskFilter] = useState(initialTaskFilter || 'all');
  const [activeSubmissionId, setActiveSubmissionId] = useState(null);
  const [banner, setBanner] = useState(null);

  const filtered = useMemo(() => {
    return submissions
      .filter((s) => {
        const normalized =
          s.status === 'pending'
            ? 'submitted'
            : s.status === 'reviewed'
              ? 'approved'
              : s.status === 'rejected'
                ? 'returned'
                : s.status;
        if (statusFilter !== 'all' && normalized !== statusFilter) return false;
        const cid = String(s.class?._id || s.class || '');
        if (classFilter !== 'all' && cid !== classFilter) return false;
        const tid = String(s.task?._id || s.task || '');
        if (taskFilter !== 'all' && tid !== taskFilter) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.submittedDate || a.createdAt) - new Date(b.submittedDate || b.createdAt)
      );
  }, [submissions, statusFilter, classFilter, taskFilter]);

  const activeIndex = filtered.findIndex((s) => String(s._id) === String(activeSubmissionId));
  const activeSubmission = activeIndex >= 0 ? filtered[activeIndex] : null;
  const nextSubmission = activeIndex >= 0 && activeIndex + 1 < filtered.length ? filtered[activeIndex + 1] : null;

  const advanceOrClose = async () => {
    const nextId = nextSubmission?._id || null;
    await onRefresh?.();
    setActiveSubmissionId(nextId);
  };

  const handleApprove = async (subId, opts) => {
    const res = await approveSubmission(subId, opts);
    setBanner({
      tone: 'success',
      text: `Approved! ${res.pointsAwarded} points awarded.`,
    });
    await advanceOrClose();
  };

  const handleReturn = async (subId, feedback) => {
    await returnSubmission(subId, feedback);
    setBanner({
      tone: 'info',
      text: 'Returned submission with written feedback.',
    });
    await advanceOrClose();
  };

  return (
    <div className="space-y-4">
      {banner && (
        <Alert tone={banner.tone} onDismiss={() => setBanner(null)}>
          {banner.text}
        </Alert>
      )}
      {error && <Alert tone="danger">{error}</Alert>}

      <Card className="grid gap-3 sm:grid-cols-3">
        <Input
          as="select"
          id="queue-status-filter"
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="submitted">To Review (Submitted)</option>
          <option value="returned">Returned</option>
          <option value="approved">Approved</option>
          <option value="all">All Statuses</option>
        </Input>

        <Input
          as="select"
          id="queue-class-filter"
          label="Class"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
        >
          <option value="all">All Classes</option>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </Input>

        <Input
          as="select"
          id="queue-task-filter"
          label="Task"
          value={taskFilter}
          onChange={(e) => setTaskFilter(e.target.value)}
        >
          <option value="all">All Tasks</option>
          {tasks.map((t) => (
            <option key={t._id} value={t._id}>
              {t.title}
            </option>
          ))}
        </Input>
      </Card>

      {loading ? (
        <Card className="space-y-3" aria-busy="true">
          <Skeleton variant="line" />
          <Skeleton variant="line" />
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No submissions match these filters"
          description="Submitted student answers waiting for review appear oldest-first here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((sub) => {
            const answerType = sub.answerType || sub.task?.answerType || 'text';
            return (
              <Card
                key={sub._id}
                className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-text">
                      {sub.student?.name || 'Unknown Student'}
                    </span>
                    <Badge tone={STATUS_TONE[sub.status] || 'neutral'}>{sub.status}</Badge>
                    <Badge tone="primary">{TASK_TYPE_LABELS[answerType] || answerType}</Badge>
                    {sub.isLate && <Badge tone="warning">Late</Badge>}
                  </div>
                  <p className="m-0 text-sm font-semibold text-text">
                    {sub.task?.title || 'Task'} · {sub.class?.name || ''}
                  </p>
                  <p className="m-0 text-xs text-text-muted">
                    <Clock size={12} aria-hidden="true" className="mr-1 inline" />
                    {formatLocalDateTimeWithTz(sub.submittedDate || sub.createdAt)}
                  </p>
                </div>

                <Button
                  variant={sub.status === 'submitted' || sub.status === 'pending' ? 'primary' : 'secondary'}
                  onClick={() => setActiveSubmissionId(sub._id)}
                  className="shrink-0"
                >
                  {sub.status === 'submitted' || sub.status === 'pending' ? 'Review' : 'Inspect'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {activeSubmission && (
        <SubmissionModal
          submission={activeSubmission}
          onClose={() => setActiveSubmissionId(null)}
          onApprove={handleApprove}
          onReturn={handleReturn}
          hasNext={Boolean(nextSubmission)}
          onNext={() => setActiveSubmissionId(nextSubmission?._id || null)}
        />
      )}
    </div>
  );
}

export default TeacherReviewQueue;
