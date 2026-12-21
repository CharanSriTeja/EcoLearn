import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Copy,
  Edit2,
  FileText,
  Hash,
  ListChecks,
  Plus,
  Send,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, Modal, Skeleton, Table, Tabs } from '../../components/ui';
import {
  TASK_TYPE_LABELS,
  closeTask,
  deleteTask,
  duplicateTask,
  fetchTaskCompletion,
  formatLocalDateTimeWithTz,
  publishTask,
} from './tasksApi';

const TYPE_ICONS = {
  photo: Camera,
  text: FileText,
  number: Hash,
  choice: ListChecks,
  study: BookOpen,
};

const COMPLETION_STATUS_TONE = {
  approved: 'success',
  submitted: 'info',
  returned: 'warning',
  not_submitted: 'neutral',
};

export function TeacherTasksPanel({
  tasks = [],
  classes = [],
  loading = false,
  error = '',
  onCreateNew,
  onEditTask,
  onOpenReviewForTask,
  onTasksChanged,
}) {
  const [statusTab, setStatusTab] = useState('published');
  const [actionBusyId, setActionBusyId] = useState(null);
  const [actionError, setActionError] = useState('');

  const [completionModalTask, setCompletionModalTask] = useState(null);
  const [completionRows, setCompletionRows] = useState([]);
  const [completionLoading, setCompletionLoading] = useState(false);

  const classMap = useMemo(() => new Map(classes.map((c) => [String(c._id), c.name])), [classes]);

  const grouped = useMemo(() => {
    const published = [];
    const draft = [];
    const closed = [];
    for (const t of tasks) {
      if (t.status === 'draft') draft.push(t);
      else if (t.status === 'closed') closed.push(t);
      else published.push(t);
    }
    return { published, draft, closed };
  }, [tasks]);

  const openCompletionTable = async (task) => {
    setCompletionModalTask(task);
    setCompletionLoading(true);
    try {
      const res = await fetchTaskCompletion(task._id);
      setCompletionRows(res.rows || []);
    } catch {
      setCompletionRows([]);
    } finally {
      setCompletionLoading(false);
    }
  };

  const handleAction = async (fn, taskId) => {
    setActionError('');
    setActionBusyId(taskId);
    try {
      await fn(taskId);
      await onTasksChanged?.();
    } catch (err) {
      setActionError(err?.response?.data?.error || 'Could not update task.');
    } finally {
      setActionBusyId(null);
    }
  };

  const renderTaskList = (list, emptyLabel) => {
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
          title={emptyLabel}
          description="Create a task to assign photo, writing, numeric, quiz choice, or study chapter work."
          action={
            <Button variant="primary" onClick={onCreateNew}>
              <Plus size={16} aria-hidden="true" />
              <span>Create New Task</span>
            </Button>
          }
        />
      );
    }

    return (
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((task) => {
          const Icon = TYPE_ICONS[task.answerType || 'text'] || FileText;
          const counts = task.counts || { submitted: 0, returned: 0, approved: 0, notSubmitted: 0 };
          const busy = actionBusyId === task._id;

          return (
            <Card key={task._id} className="flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary">
                      <Icon size={13} aria-hidden="true" className="mr-1 inline" />
                      {TASK_TYPE_LABELS[task.answerType || 'text']}
                    </Badge>
                    <Badge tone="neutral">{classMap.get(String(task.classId)) || 'Class'}</Badge>
                  </div>
                  <Badge tone="neutral">{task.points} pts</Badge>
                </div>

                <h3 className="m-0 text-lg font-bold text-text">{task.title}</h3>
                <p className="m-0 line-clamp-2 text-sm text-text-muted">
                  {task.instructions || task.description}
                </p>

                <p className="m-0 text-xs text-text-muted">
                  Due: {formatLocalDateTimeWithTz(task.dueDate)}
                  {task.allowLate ? ' · Late allowed' : ''}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-1 text-xs">
                  <Badge tone="info">To review: {counts.submitted}</Badge>
                  <Badge tone="success">Approved: {counts.approved}</Badge>
                  <Badge tone="warning">Returned: {counts.returned}</Badge>
                  <Badge tone="neutral">Pending: {counts.notSubmitted}</Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openCompletionTable(task)}
                >
                  <Users size={15} aria-hidden="true" />
                  <span>Roster</span>
                </Button>

                {counts.submitted > 0 && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onOpenReviewForTask?.(task._id)}
                  >
                    <span>Review ({counts.submitted})</span>
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEditTask?.(task)}
                  aria-label={`Edit ${task.title}`}
                >
                  <Edit2 size={15} aria-hidden="true" />
                </Button>

                {task.status === 'draft' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => handleAction(publishTask, task._id)}
                  >
                    <Send size={14} aria-hidden="true" />
                    <span>Publish</span>
                  </Button>
                )}

                {task.status === 'published' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => handleAction(closeTask, task._id)}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    <span>Close</span>
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => handleAction(duplicateTask, task._id)}
                  aria-label={`Duplicate ${task.title}`}
                >
                  <Copy size={15} aria-hidden="true" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Delete task "${task.title}"?`)) {
                      handleAction(deleteTask, task._id);
                    }
                  }}
                  aria-label={`Delete ${task.title}`}
                  className="text-danger hover:bg-danger-soft"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    );
  };

  const completionColumns = [
    { key: 'name', label: 'Student' },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={COMPLETION_STATUS_TONE[r.status] || 'neutral'}>
            {r.status === 'not_submitted' ? 'Not submitted' : r.status}
          </Badge>
          {r.isLate && <Badge tone="warning">Late</Badge>}
        </div>
      ),
    },
    {
      key: 'submittedAt',
      label: 'Submitted',
      render: (r) => formatLocalDateTimeWithTz(r.submittedAt),
    },
    {
      key: 'pointsAwarded',
      label: 'Points',
      render: (r) => (
        <span className="font-bold">
          {r.pointsAwarded} pts{r.scorePercent !== null ? ` (${r.scorePercent}%)` : ''}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-bold text-text">Assigned Tasks</h2>
        <Button variant="primary" onClick={onCreateNew}>
          <Plus size={18} aria-hidden="true" />
          <span>Create New Task</span>
        </Button>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {actionError && (
        <Alert tone="danger" onDismiss={() => setActionError('')}>
          {actionError}
        </Alert>
      )}

      <Tabs
        label="Task status filter"
        activeId={statusTab}
        onChange={setStatusTab}
        items={[
          {
            id: 'published',
            label: `Active (${grouped.published.length})`,
            content: renderTaskList(grouped.published, 'No active tasks yet'),
          },
          {
            id: 'draft',
            label: `Drafts (${grouped.draft.length})`,
            content: renderTaskList(grouped.draft, 'No draft tasks saved'),
          },
          {
            id: 'closed',
            label: `Closed (${grouped.closed.length})`,
            content: renderTaskList(grouped.closed, 'No closed tasks'),
          },
        ]}
      />

      {completionModalTask && (
        <Modal
          open
          onClose={() => setCompletionModalTask(null)}
          closeOnEscape
          size="xl"
          title={`Completion Roster: ${completionModalTask.title}`}
          description={`Max ${completionModalTask.points} pts · Due ${formatLocalDateTimeWithTz(completionModalTask.dueDate)}`}
          footer={
            <Button variant="secondary" onClick={() => setCompletionModalTask(null)}>
              Close
            </Button>
          }
        >
          {completionLoading ? (
            <div className="space-y-3" aria-busy="true">
              <Skeleton variant="line" />
              <Skeleton variant="line" />
              <Skeleton variant="line" />
            </div>
          ) : (
            <Table
              caption="Student completion table"
              captionHidden
              columns={completionColumns}
              rows={completionRows}
              rowKey={(r) => r.studentId}
              emptyState={
                <EmptyState
                  icon={<CheckCircle2 size={24} />}
                  title="No students found"
                  description="Students enrolled in this class will appear here."
                />
              }
            />
          )}
        </Modal>
      )}
    </div>
  );
}

export default TeacherTasksPanel;
