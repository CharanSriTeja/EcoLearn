import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import { Alert, Badge, Button, Card, Input, Modal } from '../ui';
import { PrivatePhotoViewer } from '../../pages/tasks/PrivatePhotoViewer';
import { TASK_TYPE_LABELS, formatLocalDateTimeWithTz } from '../../pages/tasks/tasksApi';

const SCORE_PERCENT_OPTIONS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0];

const STATUS_TONE = {
  submitted: 'info',
  pending: 'info',
  returned: 'warning',
  rejected: 'warning',
  approved: 'success',
  reviewed: 'success',
};

const SubmissionModal = ({
  submission,
  onClose,
  onApprove,
  onReturn,
  hasNext = false,
  onNext,
}) => {
  const [scorePercent, setScorePercent] = useState(100);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!submission) return;
    setScorePercent(submission.scorePercent ?? 100);
    setFeedback(submission.teacherFeedback || submission.feedback || '');
    setErrorMsg('');
  }, [submission]);

  if (!submission) return null;

  const task = submission.task || {};
  const taskPoints = task.points ?? 0;
  const answerType = submission.answerType || task.answerType || 'text';
  const payload = submission.payload || {};
  const attempts = Array.isArray(submission.attempts) ? submission.attempts : [];
  const isApproved = submission.status === 'approved' || submission.status === 'reviewed';
  const computedPoints = Math.round((taskPoints * Number(scorePercent)) / 100);

  const handleApproveClick = async (pctOverride = null) => {
    const pct = pctOverride !== null ? pctOverride : Number(scorePercent);
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onApprove(submission._id, { scorePercent: pct, feedback: feedback.trim() });
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || 'Could not approve submission.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnClick = async () => {
    if (!feedback.trim()) {
      setErrorMsg('Written feedback is required when returning a submission.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onReturn(submission._id, feedback.trim());
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || 'Could not return submission.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      closeOnEscape
      size="xl"
      title={`Review Submission: ${submission.student?.name || 'Student'}`}
      description={task.title || ''}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Close
          </Button>
          <div className="flex flex-wrap gap-2">
            {hasNext && onNext && (
              <Button variant="secondary" onClick={onNext} disabled={submitting}>
                Skip to Next
              </Button>
            )}
            {!isApproved && (
              <>
                <Button
                  variant="danger"
                  loading={submitting}
                  onClick={handleReturnClick}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>Return with Feedback</span>
                </Button>
                <Button
                  variant="primary"
                  loading={submitting}
                  onClick={() => handleApproveClick(100)}
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>Approve Full ({taskPoints} pts)</span>
                </Button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[submission.status] || 'neutral'}>
            {submission.status}
          </Badge>
          <Badge tone="primary">{TASK_TYPE_LABELS[answerType] || answerType}</Badge>
          {submission.isLate && <Badge tone="warning">Submitted Late</Badge>}
          <Badge tone="neutral">
            <Clock size={12} aria-hidden="true" className="mr-1 inline" />
            {formatLocalDateTimeWithTz(submission.submittedDate || submission.createdAt)}
          </Badge>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Task instructions side */}
          <Card tone="muted" className="space-y-2">
            <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-text-muted">
              Task Instructions
            </h3>
            <p className="m-0 text-base font-bold text-text">{task.title}</p>
            <p className="m-0 whitespace-pre-line text-sm text-text-muted">
              {task.instructions || task.description}
            </p>
            {task.dueDate && (
              <p className="m-0 pt-2 text-xs text-text-muted">
                Due: {formatLocalDateTimeWithTz(task.dueDate)} · Max {taskPoints} pts
              </p>
            )}
          </Card>

          {/* Student answer side */}
          <Card className="space-y-3">
            <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-text-muted">
              Student Submission
            </h3>

            {answerType === 'photo' && (
              <PrivatePhotoViewer
                photos={payload.photos || []}
                caption={payload.caption || ''}
              />
            )}

            {answerType === 'text' && (
              <div className="space-y-2">
                <p className="m-0 whitespace-pre-line rounded-control border border-border-subtle bg-surface-muted p-3 text-sm text-text">
                  {payload.text || submission.content || '—'}
                </p>
                <p className="m-0 text-xs text-text-muted">
                  Words: {String(payload.text || submission.content || '').trim().split(/\s+/).filter(Boolean).length}
                </p>
              </div>
            )}

            {answerType === 'number' && (
              <div className="rounded-control border border-border-subtle bg-surface-muted p-4">
                <div className="text-2xl font-extrabold text-primary">
                  {payload.number ?? submission.content} {task.config?.unit || ''}
                </div>
              </div>
            )}

            {answerType === 'choice' && (
              <div className="rounded-control border border-border-subtle bg-surface-muted p-3 text-sm text-text">
                Selected option:{' '}
                <strong>
                  {task.config?.options?.[payload.selectedIndex] ?? submission.content}
                </strong>
              </div>
            )}

            {answerType === 'study' && (
              <div className="rounded-control border border-border-subtle bg-surface-muted p-3 text-sm text-text">
                {submission.content || 'Study chapter completed.'}
              </div>
            )}
          </Card>
        </div>

        {/* Attempt History */}
        {attempts.length > 0 && (
          <Card tone="muted" className="space-y-2">
            <h3 className="m-0 text-sm font-bold text-text">
              Attempt History ({attempts.length})
            </h3>
            <ul className="m-0 list-none space-y-2 p-0 text-xs text-text-muted">
              {attempts.map((att, idx) => (
                <li
                  key={idx}
                  className="rounded-control border border-border-subtle bg-surface p-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-text">
                      Attempt #{idx + 1} · {att.action}
                      {att.isLate ? ' (Late)' : ''}
                    </span>
                    <span>{formatLocalDateTimeWithTz(att.reviewedAt || att.submittedAt)}</span>
                  </div>
                  {att.teacherFeedback && (
                    <p className="m-0 text-text">Feedback: {att.teacherFeedback}</p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* Teacher Partial Score + Written Feedback */}
        {!isApproved ? (
          <Card className="space-y-4">
            <h3 className="m-0 text-sm font-bold text-text">Grade & Feedback</h3>

            <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
              <Input
                as="select"
                id="partial-score-pct"
                label="Score Percentage (steps of 10%)"
                value={scorePercent}
                onChange={(e) => setScorePercent(Number(e.target.value))}
              >
                {SCORE_PERCENT_OPTIONS.map((pct) => (
                  <option key={pct} value={pct}>
                    {pct}% ({Math.round((taskPoints * pct) / 100)} / {taskPoints} pts)
                  </option>
                ))}
              </Input>

              <Button
                variant="secondary"
                loading={submitting}
                onClick={() => handleApproveClick(Number(scorePercent))}
              >
                Approve Partial ({scorePercent}% · {computedPoints} pts)
              </Button>
            </div>

            <Input
              as="textarea"
              id="teacher-review-feedback"
              label="Feedback (required if returning)"
              rows={3}
              value={feedback}
              onChange={(e) => {
                setErrorMsg('');
                setFeedback(e.target.value);
              }}
              placeholder="Write helpful guidance or explain what needs improvement..."
            />
          </Card>
        ) : (
          <Alert tone="success" title="Submission Approved">
            Awarded {submission.pointsAwarded ?? submission.score ?? 0} pts ({submission.scorePercent ?? 100}%).
            {submission.teacherFeedback ? ` Feedback: ${submission.teacherFeedback}` : ''}
          </Alert>
        )}
      </div>
    </Modal>
  );
};

export default SubmissionModal;
