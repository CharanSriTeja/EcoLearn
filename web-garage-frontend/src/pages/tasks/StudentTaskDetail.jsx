import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import UserContext from '../../context/UserContext.jsx';
import { AppShell } from '../../components/layout/AppShell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Meter,
  Modal,
  PageHeader,
  Skeleton,
} from '../../components/ui';
import { ResultCelebration } from '../../games/ResultCelebration';
import { compressAndStripPhoto } from '../../utils/photoCompression';
import { buildStudyNavItems, performLogout } from '../study/studyNav';
import { PrivatePhotoViewer } from './PrivatePhotoViewer';
import {
  TASK_TYPE_LABELS,
  deleteTaskPhoto,
  fetchStudentTask,
  formatLocalDateTimeWithTz,
  resubmitStudentTask,
  submitStudentTask,
  uploadTaskPhoto,
} from './tasksApi';

function draftKey(taskId) {
  return `ecolearn_task_draft_${taskId}`;
}

function readDraft(taskId) {
  if (typeof window === 'undefined' || !taskId) return null;
  try {
    const raw = window.localStorage.getItem(draftKey(taskId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeDraft(taskId, data) {
  if (typeof window === 'undefined' || !taskId) return;
  try {
    window.localStorage.setItem(draftKey(taskId), JSON.stringify(data));
  } catch {
    // Ignore storage limits gracefully
  }
}

function clearDraft(taskId) {
  if (typeof window === 'undefined' || !taskId) return;
  try {
    window.localStorage.removeItem(draftKey(taskId));
  } catch {
    // Ignore
  }
}

function countWords(str) {
  const s = String(str || '').trim();
  return s ? s.split(/\s+/).length : 0;
}

export default function StudentTaskDetail() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { studentData, refreshStudentData } = useContext(UserContext) || {};
  const { t } = useTranslation('common');

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [textValue, setTextValue] = useState('');
  const [numberValue, setNumberValue] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [caption, setCaption] = useState('');
  // Photo queue items: { id, fileId, previewUrl, file, progress, status: 'uploading'|'uploaded'|'error', error }
  const [photoItems, setPhotoItems] = useState([]);

  const [isEditingReturn, setIsEditingReturn] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [liveStatus, setLiveStatus] = useState('');
  const [justSubmittedInfo, setJustSubmittedInfo] = useState(null);

  const loadTask = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchStudentTask(taskId);
      setTask(data);
      const sub = data?.mySubmission;
      const savedDraft = readDraft(taskId);

      if (sub && sub.status !== 'returned' && sub.status !== 'rejected') {
        setIsEditingReturn(false);
      } else if (savedDraft) {
        if (savedDraft.textValue !== undefined) setTextValue(savedDraft.textValue);
        if (savedDraft.numberValue !== undefined) setNumberValue(savedDraft.numberValue);
        if (savedDraft.selectedIndex !== undefined) setSelectedIndex(savedDraft.selectedIndex);
        if (savedDraft.caption !== undefined) setCaption(savedDraft.caption);
        if (Array.isArray(savedDraft.uploadedPhotoIds) && savedDraft.uploadedPhotoIds.length > 0) {
          setPhotoItems(
            savedDraft.uploadedPhotoIds.map((id) => ({
              id,
              fileId: id,
              previewUrl: null,
              file: null,
              progress: 100,
              status: 'uploaded',
              error: '',
            }))
          );
        }
      } else if (sub?.payload) {
        setTextValue(sub.payload.text || '');
        setNumberValue(
          sub.payload.number !== null && sub.payload.number !== undefined
            ? String(sub.payload.number)
            : ''
        );
        setCaption(sub.payload.caption || '');
        if (Array.isArray(sub.payload.photos)) {
          setPhotoItems(
            sub.payload.photos.map((p) => ({
              id: String(p.fileId),
              fileId: String(p.fileId),
              previewUrl: null,
              file: null,
              progress: 100,
              status: 'uploaded',
              error: '',
            }))
          );
        }
      }
    } catch (err) {
      if (err?.response?.status === 403 || err?.response?.status === 404) {
        setLoadError('This task could not be found or is not assigned to your class.');
      } else {
        setLoadError('Could not load this task. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  // Persist local draft continuously while editing so network drops never lose work
  useEffect(() => {
    if (!task) return;
    const sub = task.mySubmission;
    const canEdit = !sub || (isEditingReturn && (sub.status === 'returned' || sub.status === 'rejected'));
    if (!canEdit) return;
    writeDraft(taskId, {
      textValue,
      numberValue,
      selectedIndex,
      caption,
      uploadedPhotoIds: photoItems.filter((p) => p.status === 'uploaded' && p.fileId).map((p) => p.fileId),
    });
  }, [task, taskId, textValue, numberValue, selectedIndex, caption, photoItems, isEditingReturn]);

  const navItems = useMemo(() => buildStudyNavItems(performLogout), []);
  const studentBand = studentData?.band || 'explorer';

  const sub = task?.mySubmission || null;
  const normalizedSubStatus =
    sub?.status === 'pending'
      ? 'submitted'
      : sub?.status === 'reviewed'
        ? 'approved'
        : sub?.status === 'rejected'
          ? 'returned'
          : sub?.status || null;

  const isClosed = task?.status === 'closed';
  const isPastDue = task ? new Date() > new Date(task.dueDate) : false;
  const deadlineBlocked = isPastDue && !task?.allowLate;
  const canSubmitNew = Boolean(task && !sub && !isClosed && !deadlineBlocked);
  const canResubmit = Boolean(
    task &&
      normalizedSubStatus === 'returned' &&
      task.resubmitAllowed !== false &&
      !isClosed &&
      !deadlineBlocked
  );
  const showForm = canSubmitNew || (canResubmit && isEditingReturn);

  const processAndUploadFile = async (localItemId, file) => {
    setPhotoItems((prev) =>
      prev.map((item) =>
        item.id === localItemId ? { ...item, status: 'uploading', progress: 10, error: '' } : item
      )
    );

    try {
      const { blob } = await compressAndStripPhoto(file, { maxSide: 1600, quality: 0.8 });
      const res = await uploadTaskPhoto(task._id, blob, (pct) => {
        setPhotoItems((prev) =>
          prev.map((item) => (item.id === localItemId ? { ...item, progress: pct } : item))
        );
      });
      setPhotoItems((prev) =>
        prev.map((item) =>
          item.id === localItemId
            ? { ...item, fileId: String(res.fileId), status: 'uploaded', progress: 100, error: '' }
            : item
        )
      );
      setLiveStatus('Photo uploaded cleanly.');
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || 'Upload failed.';
      setPhotoItems((prev) =>
        prev.map((item) =>
          item.id === localItemId ? { ...item, status: 'error', error: msg } : item
        )
      );
      setLiveStatus(msg);
    }
  };

  const handleFilesChosen = async (fileList) => {
    if (!fileList || !task) return;
    setFormError('');
    const maxPhotos = task.config?.maxPhotos ?? 3;
    const files = Array.from(fileList);
    const availableSlots = Math.max(0, maxPhotos - photoItems.length);
    const chosen = files.slice(0, availableSlots);

    if (files.length > availableSlots) {
      setFormError(`You can attach up to ${maxPhotos} photos for this task.`);
    }

    for (const file of chosen) {
      const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const previewUrl = URL.createObjectURL(file);
      setPhotoItems((prev) => [
        ...prev,
        { id: localId, fileId: null, previewUrl, file, progress: 5, status: 'uploading', error: '' },
      ]);
      // Upload sequentially or directly per file cleanly
      processAndUploadFile(localId, file);
    }
  };

  const handleRemovePhoto = async (item) => {
    setFormError('');
    if (item.fileId) {
      try {
        await deleteTaskPhoto(item.fileId);
      } catch {
        // Keep UI recoverable if photo was already deleted or staged
      }
    }
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setPhotoItems((prev) => prev.filter((p) => p.id !== item.id));
  };

  const validateBeforeConfirm = () => {
    if (!task) return false;
    setFormError('');
    const cfg = task.config || {};
    const type = task.answerType || 'text';

    if (type === 'photo') {
      if (photoItems.some((p) => p.status === 'uploading')) {
        setFormError('Wait for all photos to finish uploading first.');
        return false;
      }
      const uploaded = photoItems.filter((p) => p.status === 'uploaded' && p.fileId);
      const minP = cfg.minPhotos ?? 1;
      const maxP = cfg.maxPhotos ?? 3;
      if (uploaded.length < minP || uploaded.length > maxP) {
        setFormError(`Please attach between ${minP} and ${maxP} uploaded photo(s).`);
        return false;
      }
      return true;
    }

    if (type === 'text') {
      const words = countWords(textValue);
      if (!textValue.trim()) {
        setFormError('Please enter your response before submitting.');
        return false;
      }
      if (cfg.minWords !== null && cfg.minWords !== undefined && words < cfg.minWords) {
        setFormError(`Please write at least ${cfg.minWords} words (currently ${words}).`);
        return false;
      }
      if (cfg.maxWords !== null && cfg.maxWords !== undefined && words > cfg.maxWords) {
        setFormError(`Response exceeds maximum of ${cfg.maxWords} words (currently ${words}).`);
        return false;
      }
      return true;
    }

    if (type === 'number') {
      if (numberValue === '' || Number.isNaN(Number(numberValue))) {
        setFormError('Please enter a valid measurement number.');
        return false;
      }
      const num = Number(numberValue);
      if (cfg.minValue !== null && cfg.minValue !== undefined && num < cfg.minValue) {
        setFormError(`Value must be at least ${cfg.minValue}.`);
        return false;
      }
      if (cfg.maxValue !== null && cfg.maxValue !== undefined && num > cfg.maxValue) {
        setFormError(`Value must be at most ${cfg.maxValue}.`);
        return false;
      }
      return true;
    }

    if (type === 'choice') {
      if (selectedIndex === null) {
        setFormError('Please choose an answer option.');
        return false;
      }
      return true;
    }

    return true;
  };

  const buildPayload = () => {
    const type = task?.answerType || 'text';
    if (type === 'photo') {
      return {
        photoIds: photoItems.filter((p) => p.status === 'uploaded' && p.fileId).map((p) => p.fileId),
        caption: caption.trim(),
      };
    }
    if (type === 'text') return { text: textValue.trim() };
    if (type === 'number') return { number: Number(numberValue) };
    if (type === 'choice') return { selectedIndex };
    if (type === 'study') return {};
    return {};
  };

  const handleConfirmSubmit = async () => {
    if (!task || submitting) return;
    setSubmitting(true);
    setFormError('');

    try {
      const payload = buildPayload();
      const res =
        isEditingReturn && sub
          ? await resubmitStudentTask(sub._id, payload)
          : await submitStudentTask(task._id, payload);

      clearDraft(taskId);
      setShowConfirmModal(false);
      setIsEditingReturn(false);
      setJustSubmittedInfo(res);
      setLiveStatus('Submission saved successfully!');
      await loadTask();
      refreshStudentData?.();
    } catch (err) {
      setShowConfirmModal(false);
      const msg =
        err?.response?.data?.error ||
        'Network error submitting your answer. Your draft is saved — please try again.';
      setFormError(msg);
      setLiveStatus(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const cfg = task?.config || {};
  const answerType = task?.answerType || 'text';
  const wordCount = countWords(textValue);

  return (
    <AppShell
      pageTitle={task?.title || t('tasksTitle')}
      brandTo="/student-dashboard"
      navItems={navItems}
      band={studentBand}
    >
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="sr-only" role="status" aria-live="polite">
          {liveStatus}
        </div>

        <PageHeader
          title={task?.title || t('tasksTitle')}
          subtitle={task ? TASK_TYPE_LABELS[answerType] : ''}
          actions={
            <Button variant="secondary" onClick={() => navigate('/student/tasks')}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>All Tasks</span>
            </Button>
          }
        />

        {loading && (
          <Card className="space-y-4" aria-busy="true">
            <Skeleton variant="heading" />
            <Skeleton variant="line" />
            <Skeleton variant="line" className="w-2/3" />
          </Card>
        )}

        {!loading && loadError && (
          <EmptyState
            icon={<AlertTriangle size={28} aria-hidden="true" />}
            title="Task unavailable"
            description={loadError}
            action={
              <Button variant="primary" onClick={() => navigate('/student/tasks')}>
                Back to My Tasks
              </Button>
            }
          />
        )}

        {!loading && !loadError && task && (
          <>
            {/* Task Header & Instructions */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">{TASK_TYPE_LABELS[answerType]}</Badge>
                  <Badge tone="neutral">{task.points} pts</Badge>
                  {isClosed && <Badge tone="neutral">Closed</Badge>}
                  {isPastDue && !normalizedSubStatus && (
                    <Badge tone="danger">Past due</Badge>
                  )}
                </div>
                <span className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                  <Calendar size={14} aria-hidden="true" />
                  <span>Due: {formatLocalDateTimeWithTz(task.dueDate)}</span>
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="m-0 text-lg font-bold text-text">Instructions</h2>
                <p className="m-0 whitespace-pre-line text-base leading-relaxed text-text">
                  {task.instructions || task.description}
                </p>
              </div>

              {isClosed && !sub && (
                <Alert tone="warning" title="Task Closed">
                  Your teacher has closed this assignment. It is no longer accepting submissions.
                </Alert>
              )}

              {!isClosed && deadlineBlocked && (!sub || normalizedSubStatus === 'returned') && (
                <Alert tone="danger" title="Deadline Passed">
                  The due date has passed and late submissions are not accepted for this task.
                </Alert>
              )}
            </Card>

            {/* Celebration when approved (auto-completed or teacher approved) */}
            {normalizedSubStatus === 'approved' && (
              <Card>
                <ResultCelebration
                  customStudy={{
                    key: `task:${task._id}:${sub.pointsAwarded}:${Boolean(justSubmittedInfo)}`,
                    passed: (sub.scorePercent ?? 100) >= 50,
                    stars:
                      (sub.scorePercent ?? 100) >= 90
                        ? 3
                        : (sub.scorePercent ?? 100) >= 60
                          ? 2
                          : 1,
                    badgeLabel: TASK_TYPE_LABELS[answerType],
                    tierBadgeLabel: t('subStatusApproved'),
                    title: task.title,
                    headingText:
                      sub.scorePercent === 100
                        ? 'Task Approved!'
                        : `Task Graded (${sub.scorePercent}%)`,
                    statusText:
                      justSubmittedInfo?.grading?.explanation ||
                      sub.teacherFeedback ||
                      `You earned +${sub.pointsAwarded ?? 0} Eco Points!`,
                    pointsAwarded: sub.pointsAwarded ?? 0,
                    bonusPoints: 0,
                    newTotalPoints:
                      justSubmittedInfo?.newTotalPoints ?? studentData?.ecoPoints ?? 0,
                    accuracyPercent: sub.scorePercent ?? 100,
                    actions: (primaryBtnRef) => (
                      <Button
                        ref={primaryBtnRef}
                        variant="primary"
                        onClick={() => navigate('/student/tasks')}
                      >
                        Back to My Tasks
                      </Button>
                    ),
                  }}
                />
              </Card>
            )}

            {/* Status Timeline & Feedback when submission exists and not actively editing */}
            {sub && !isEditingReturn && (
              <Card className="space-y-4">
                <h2 className="m-0 text-lg font-bold text-text">Submission Status</h2>
                <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
                  <li className="rounded-control border border-success/40 bg-success-soft p-3 text-sm text-on-success-soft">
                    <div className="flex items-center gap-1.5 font-bold">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>1. Submitted</span>
                    </div>
                    <div className="mt-1 text-xs">
                      {formatLocalDateTimeWithTz(sub.submittedDate || sub.createdAt)}
                      {sub.isLate ? ' (Late)' : ''}
                    </div>
                  </li>

                  <li
                    className={`rounded-control border p-3 text-sm ${
                      normalizedSubStatus === 'returned'
                        ? 'border-warning bg-warning-soft text-on-warning-soft'
                        : normalizedSubStatus === 'approved'
                          ? 'border-success/40 bg-success-soft text-on-success-soft'
                          : 'border-border-subtle bg-surface-muted text-text-muted'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      {normalizedSubStatus === 'approved' ? (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      ) : normalizedSubStatus === 'returned' ? (
                        <RotateCcw size={16} aria-hidden="true" />
                      ) : (
                        <Clock size={16} aria-hidden="true" />
                      )}
                      <span>2. Review</span>
                    </div>
                    <div className="mt-1 text-xs">
                      {normalizedSubStatus === 'returned'
                        ? 'Returned for edits'
                        : normalizedSubStatus === 'approved'
                          ? 'Reviewed'
                          : 'Waiting for teacher'}
                    </div>
                  </li>

                  <li
                    className={`rounded-control border p-3 text-sm ${
                      normalizedSubStatus === 'approved'
                        ? 'border-success/40 bg-success-soft text-on-success-soft'
                        : 'border-border-subtle bg-surface-muted text-text-muted'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <Clock size={16} aria-hidden="true" />
                      <span>3. Points Awarded</span>
                    </div>
                    <div className="mt-1 text-xs">
                      {normalizedSubStatus === 'approved'
                        ? `+${sub.pointsAwarded ?? 0} pts`
                        : 'Pending approval'}
                    </div>
                  </li>
                </ol>

                {normalizedSubStatus === 'returned' && (
                  <Alert tone="warning" title="Teacher Feedback — Edit & Resubmit">
                    <div className="space-y-3">
                      <p className="m-0">{sub.teacherFeedback || sub.feedback}</p>
                      {canResubmit && (
                        <Button
                          variant="primary"
                          onClick={() => setIsEditingReturn(true)}
                        >
                          <RotateCcw size={16} aria-hidden="true" />
                          <span>Edit and Resubmit</span>
                        </Button>
                      )}
                    </div>
                  </Alert>
                )}

                {answerType === 'choice' && task.config && (
                  <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-1.5">
                    <p className="m-0 text-sm font-bold text-text">
                      Your choice: {task.config.options?.[sub.payload?.selectedIndex] ?? sub.content}
                    </p>
                    {task.config.correctIndex !== undefined && (
                      <p className="m-0 text-xs text-text-muted">
                        Correct answer: {task.config.options?.[task.config.correctIndex]}
                      </p>
                    )}
                    {(sub.teacherFeedback || task.config.explanation) && (
                      <p className="m-0 text-sm text-text">
                        {sub.teacherFeedback || task.config.explanation}
                      </p>
                    )}
                  </div>
                )}

                {answerType === 'photo' && sub.payload?.photos?.length > 0 && (
                  <PrivatePhotoViewer
                    photos={sub.payload.photos}
                    caption={sub.payload.caption || ''}
                  />
                )}

                {answerType === 'text' && (
                  <div className="rounded-control border border-border-subtle bg-surface-muted p-4 text-sm text-text whitespace-pre-line">
                    {sub.payload?.text || sub.content}
                  </div>
                )}

                {answerType === 'number' && (
                  <div className="rounded-control border border-border-subtle bg-surface-muted p-4 text-xl font-bold text-primary">
                    {sub.payload?.number} {task.config?.unit || ''}
                  </div>
                )}

                {Array.isArray(sub.attempts) && sub.attempts.length > 1 && (
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <h3 className="m-0 text-sm font-bold text-text">
                      Attempt History ({sub.attempts.length})
                    </h3>
                    <ul className="m-0 list-none space-y-1.5 p-0 text-xs text-text-muted">
                      {sub.attempts.map((a, i) => (
                        <li key={i} className="flex flex-wrap justify-between gap-2">
                          <span>
                            Attempt #{i + 1} ({a.action})
                            {a.teacherFeedback ? ` — ${a.teacherFeedback}` : ''}
                          </span>
                          <span>{formatLocalDateTimeWithTz(a.reviewedAt || a.submittedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            )}

            {/* Interactive Submission Form (initial or returned edit) */}
            {showForm && (
              <Card className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="m-0 text-lg font-bold text-text">
                    {isEditingReturn ? 'Revise & Resubmit Your Answer' : 'Your Answer'}
                  </h2>
                  {isEditingReturn && (
                    <Button variant="ghost" size="sm" onClick={() => setIsEditingReturn(false)}>
                      Cancel Edit
                    </Button>
                  )}
                </div>

                {formError && (
                  <Alert tone="danger" title="Submission Check">
                    {formError}
                  </Alert>
                )}

                {answerType === 'photo' && (
                  <div className="space-y-4">
                    <Alert tone="info" title="Privacy Reminder">
                      {t('tasksPhotoNoFacesNotice')}
                    </Alert>

                    {cfg.prompt && (
                      <p className="m-0 text-sm font-semibold text-text">
                        What your photo must show: {cfg.prompt}
                      </p>
                    )}

                    <p className="m-0 text-xs text-text-muted">
                      Upload {cfg.minPhotos ?? 1} to {cfg.maxPhotos ?? 3} photo(s). Photos are compressed automatically and metadata/EXIF is stripped before upload.
                    </p>

                    <div className="flex flex-wrap gap-3">
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        aria-label="Take photo with camera"
                        onChange={(e) => {
                          handleFilesChosen(e.target.files);
                          e.target.value = '';
                        }}
                      />
                      <input
                        ref={galleryInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        aria-label="Choose photos from gallery"
                        onChange={(e) => {
                          handleFilesChosen(e.target.files);
                          e.target.value = '';
                        }}
                      />

                      <Button
                        type="button"
                        variant="secondary"
                        disabled={photoItems.length >= (cfg.maxPhotos ?? 3)}
                        onClick={() => cameraInputRef.current?.click()}
                      >
                        <Camera size={16} aria-hidden="true" />
                        <span>Take Photo</span>
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        disabled={photoItems.length >= (cfg.maxPhotos ?? 3)}
                        onClick={() => galleryInputRef.current?.click()}
                      >
                        <ImageIcon size={16} aria-hidden="true" />
                        <span>Choose from Gallery</span>
                      </Button>
                    </div>

                    {photoItems.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {photoItems.map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-control border border-border-subtle bg-surface-muted p-3 space-y-2"
                          >
                            {item.previewUrl ? (
                              <img
                                src={item.previewUrl}
                                alt={`Selected preview ${idx + 1}`}
                                className="h-32 w-full rounded object-cover"
                              />
                            ) : (
                              <PrivatePhotoViewer
                                photos={[{ fileId: item.fileId }]}
                              />
                            )}

                            {item.status === 'uploading' && (
                              <Meter
                                value={item.progress}
                                max={100}
                                label="Uploading..."
                                valueText={`${item.progress}%`}
                              />
                            )}

                            {item.status === 'error' && (
                              <div className="space-y-1">
                                <p className="m-0 text-xs font-semibold text-danger">
                                  {item.error}
                                </p>
                                {item.file && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => processAndUploadFile(item.id, item.file)}
                                  >
                                    Retry Upload
                                  </Button>
                                )}
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                tone={
                                  item.status === 'uploaded'
                                    ? 'success'
                                    : item.status === 'error'
                                      ? 'danger'
                                      : 'info'
                                }
                              >
                                {item.status}
                              </Badge>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRemovePhoto(item)}
                                aria-label={`Remove photo ${idx + 1}`}
                                className="text-danger"
                              >
                                <Trash2 size={15} aria-hidden="true" />
                                <span>Remove</span>
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <Input
                      id="photo-caption"
                      label="Caption (Optional)"
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Add a short note explaining your photo..."
                    />
                  </div>
                )}

                {answerType === 'text' && (
                  <div className="space-y-2">
                    {cfg.prompt && (
                      <p className="m-0 text-sm font-semibold text-text">{cfg.prompt}</p>
                    )}
                    <Input
                      as="textarea"
                      id="student-text-answer"
                      label="Your Written Response"
                      rows={5}
                      value={textValue}
                      onChange={(e) => setTextValue(e.target.value)}
                      placeholder="Write your paragraph here..."
                    />
                    <div className="flex flex-wrap justify-between text-xs text-text-muted">
                      <span>Word count: <strong>{wordCount}</strong></span>
                      {(cfg.minWords !== null && cfg.minWords !== undefined) ||
                      (cfg.maxWords !== null && cfg.maxWords !== undefined) ? (
                        <span>
                          Required: {cfg.minWords ?? 0}–{cfg.maxWords ?? 'unlimited'} words
                        </span>
                      ) : null}
                    </div>
                  </div>
                )}

                {answerType === 'number' && (
                  <div className="space-y-2">
                    <Input
                      id="student-number-answer"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      label={`Measurement (${cfg.unit || 'units'})`}
                      value={numberValue}
                      onChange={(e) => setNumberValue(e.target.value)}
                      placeholder={`Enter reading in ${cfg.unit || 'units'}`}
                    />
                    <p className="m-0 text-xs text-text-muted">
                      {cfg.minValue !== null && cfg.minValue !== undefined
                        ? `Min: ${cfg.minValue} ${cfg.unit || ''} · `
                        : ''}
                      {cfg.maxValue !== null && cfg.maxValue !== undefined
                        ? `Max: ${cfg.maxValue} ${cfg.unit || ''} · `
                        : ''}
                      {cfg.decimals !== null && cfg.decimals !== undefined
                        ? `Max ${cfg.decimals} decimal place(s)`
                        : ''}
                    </p>
                  </div>
                )}

                {answerType === 'choice' && (
                  <fieldset className="m-0 border-0 p-0 space-y-2">
                    <legend className="text-base font-bold text-text">{cfg.question}</legend>
                    <div role="radiogroup" className="space-y-2">
                      {(cfg.options || []).map((opt, idx) => (
                        <label
                          key={idx}
                          className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border px-4 py-3 text-base transition-colors focus-within:ring-2 focus-within:ring-ring ${
                            selectedIndex === idx
                              ? 'border-primary bg-primary-soft text-on-primary-soft font-semibold'
                              : 'border-border bg-surface text-text hover:bg-surface-muted'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`task-choice-${task._id}`}
                            checked={selectedIndex === idx}
                            onChange={() => setSelectedIndex(idx)}
                            className="h-4 w-4 accent-primary"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {answerType === 'study' && (
                  <div className="space-y-3 rounded-control border border-border-subtle bg-surface-muted p-4">
                    <p className="m-0 text-base font-bold text-text">
                      Assigned chapter: {cfg.chapterTitle || cfg.documentId}
                    </p>
                    <p className="m-0 text-sm text-text-muted">
                      {task.studyStatus?.chapterCompletedAt
                        ? `Chapter completed on ${formatLocalDateTimeWithTz(task.studyStatus.chapterCompletedAt)}.`
                        : `Cards completed so far: ${task.studyStatus?.completedCount ?? 0}. Finish all cards in the chapter to auto-complete this task.`}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() =>
                          navigate(`/student/study/${encodeURIComponent(cfg.documentId || cfg.chapterId)}`)
                        }
                      >
                        <BookOpen size={16} aria-hidden="true" />
                        <span>Open Study Chapter</span>
                      </Button>

                      {task.studyStatus?.chapterCompletedAt && (
                        <Button
                          type="button"
                          variant="secondary"
                          loading={submitting}
                          onClick={() => {
                            if (validateBeforeConfirm()) setShowConfirmModal(true);
                          }}
                        >
                          <span>Verify & Complete Task</span>
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {answerType !== 'study' && (
                  <div className="flex flex-wrap justify-end gap-3 pt-2">
                    <Button
                      type="button"
                      variant="primary"
                      loading={submitting}
                      onClick={() => {
                        if (validateBeforeConfirm()) setShowConfirmModal(true);
                      }}
                    >
                      <Send size={16} aria-hidden="true" />
                      <span>{isEditingReturn ? 'Resubmit Answer' : 'Submit Answer'}</span>
                    </Button>
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>

      <Modal
        open={showConfirmModal}
        onClose={() => !submitting && setShowConfirmModal(false)}
        closeOnEscape={!submitting}
        title={t('tasksConfirmSubmitTitle')}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => setShowConfirmModal(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" loading={submitting} onClick={handleConfirmSubmit}>
              Confirm & Submit
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm text-text-muted">{t('tasksConfirmSubmitBody')}</p>
      </Modal>
    </AppShell>
  );
}
