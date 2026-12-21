import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Eye, FileText, Hash, ListChecks, BookOpen, Plus, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Card, Input, Modal } from '../ui';
import {
  TASK_TYPE_LABELS,
  fetchStudyCatalog,
  formatLocalDateTimeWithTz,
  toLocalDateTimeInputValue,
} from '../../pages/tasks/tasksApi';

const TYPE_ICONS = {
  photo: Camera,
  text: FileText,
  number: Hash,
  choice: ListChecks,
  study: BookOpen,
};

const DEFAULT_CONFIG_BY_TYPE = {
  photo: { prompt: '', minPhotos: 1, maxPhotos: 3 },
  text: { prompt: '', minWords: '', maxWords: '' },
  number: { unit: '', minValue: '', maxValue: '', decimals: '' },
  choice: { question: '', options: ['', ''], correctIndex: 0, explanation: '' },
  study: { chapterId: '', documentId: '', chapterTitle: '' },
};

function normalizeStudentId(student) {
  return String(student?._id || student?.id || '');
}

const TaskForm = ({
  onSubmit,
  onClose,
  students = [],
  classes = [],
  selectedClassId = '',
  initialData = null,
}) => {
  const defaultDue = () => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    d.setHours(17, 0, 0, 0);
    return toLocalDateTimeInputValue(d);
  };

  const initialType = initialData?.answerType || 'text';
  const [formData, setFormData] = useState({
    title: initialData?.title || '',
    instructions: initialData?.instructions || initialData?.description || '',
    answerType: initialType,
    dueDate: initialData?.dueDate ? toLocalDateTimeInputValue(initialData.dueDate) : defaultDue(),
    points: initialData?.points ?? 50,
    allowLate: Boolean(initialData?.allowLate),
    resubmitAllowed: initialData?.resubmitAllowed !== false,
    classId: String(initialData?.classId || selectedClassId || classes[0]?._id || ''),
    assignScope:
      initialData?.assignScope ||
      (initialData?.assignedTo?.length > 0 ? 'selected' : 'class'),
  });

  const [configByType, setConfigByType] = useState(() => ({
    ...DEFAULT_CONFIG_BY_TYPE,
    [initialType]: {
      ...DEFAULT_CONFIG_BY_TYPE[initialType],
      ...(initialData?.config || {}),
    },
  }));

  const [assignedStudents, setAssignedStudents] = useState(() =>
    Array.isArray(initialData?.assignedTo)
      ? initialData.assignedTo.map((id) => String(id?._id || id))
      : []
  );

  const [studyChapters, setStudyChapters] = useState([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const errorSummaryRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    setChaptersLoading(true);
    fetchStudyCatalog()
      .then((list) => {
        if (mounted) setStudyChapters(list);
      })
      .catch(() => {
        if (mounted) setStudyChapters([]);
      })
      .finally(() => {
        if (mounted) setChaptersLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const currentTypeConfig = configByType[formData.answerType] || {};

  const activeStudents = useMemo(() => {
    const matchedClass = classes.find((c) => String(c._id) === String(formData.classId));
    return matchedClass?.students || students || [];
  }, [classes, formData.classId, students]);

  const handleFieldChange = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleConfigChange = (field, value) => {
    setConfigByType((prev) => ({
      ...prev,
      [formData.answerType]: {
        ...prev[formData.answerType],
        [field]: value,
      },
    }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleStudentSelect = (studentId) => {
    const sid = String(studentId);
    setAssignedStudents((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const handleSelectAll = () => {
    const allIds = activeStudents.map(normalizeStudentId).filter(Boolean);
    if (assignedStudents.length === allIds.length) {
      setAssignedStudents([]);
    } else {
      setAssignedStudents(allIds);
    }
  };

  const handleOptionChange = (idx, value) => {
    const next = [...(currentTypeConfig.options || ['', ''])];
    next[idx] = value;
    handleConfigChange('options', next);
  };

  const addChoiceOption = () => {
    const curr = currentTypeConfig.options || [];
    if (curr.length >= 6) return;
    handleConfigChange('options', [...curr, '']);
  };

  const removeChoiceOption = (idx) => {
    const curr = currentTypeConfig.options || [];
    if (curr.length <= 2) return;
    const next = curr.filter((_, i) => i !== idx);
    const nextCorrect =
      currentTypeConfig.correctIndex >= next.length
        ? 0
        : currentTypeConfig.correctIndex === idx
          ? 0
          : currentTypeConfig.correctIndex > idx
            ? currentTypeConfig.correctIndex - 1
            : currentTypeConfig.correctIndex;
    setConfigByType((prev) => ({
      ...prev,
      choice: { ...prev.choice, options: next, correctIndex: nextCorrect },
    }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!formData.title.trim()) nextErrors.title = 'Task title is required.';
    if (!formData.instructions.trim()) nextErrors.instructions = 'Instructions are required.';
    if (!formData.classId) nextErrors.classId = 'Please select a class.';
    if (!formData.dueDate) {
      nextErrors.dueDate = 'Due date and time are required.';
    } else if (Number.isNaN(new Date(formData.dueDate).getTime())) {
      nextErrors.dueDate = 'Enter a valid date and time.';
    }

    const pts = Number(formData.points);
    if (!Number.isInteger(pts) || pts < 1 || pts > 500) {
      nextErrors.points = 'Points must be a whole number between 1 and 500.';
    }

    if (formData.assignScope === 'selected' && assignedStudents.length === 0) {
      nextErrors.assignedTo = 'Select at least one student or assign to the whole class.';
    }

    const cfg = currentTypeConfig;
    if (formData.answerType === 'photo') {
      const minP = Number(cfg.minPhotos ?? 1);
      const maxP = Number(cfg.maxPhotos ?? 3);
      if (!Number.isInteger(minP) || minP < 1 || minP > 5) {
        nextErrors.minPhotos = 'Minimum photos must be between 1 and 5.';
      }
      if (!Number.isInteger(maxP) || maxP < minP || maxP > 5) {
        nextErrors.maxPhotos = 'Maximum photos must be between minimum and 5.';
      }
    } else if (formData.answerType === 'text') {
      const minW = cfg.minWords !== '' && cfg.minWords !== null && cfg.minWords !== undefined ? Number(cfg.minWords) : null;
      const maxW = cfg.maxWords !== '' && cfg.maxWords !== null && cfg.maxWords !== undefined ? Number(cfg.maxWords) : null;
      if (minW !== null && (!Number.isInteger(minW) || minW < 0)) {
        nextErrors.minWords = 'Min words must be a non-negative integer.';
      }
      if (maxW !== null && (!Number.isInteger(maxW) || maxW < 1 || (minW !== null && maxW < minW))) {
        nextErrors.maxWords = 'Max words must be at least equal to min words.';
      }
    } else if (formData.answerType === 'number') {
      if (!String(cfg.unit || '').trim()) {
        nextErrors.unit = 'Unit is required (for example: kWh, L, kg).';
      }
      const minV = cfg.minValue !== '' && cfg.minValue !== null && cfg.minValue !== undefined ? Number(cfg.minValue) : null;
      const maxV = cfg.maxValue !== '' && cfg.maxValue !== null && cfg.maxValue !== undefined ? Number(cfg.maxValue) : null;
      if (minV !== null && maxV !== null && maxV < minV) {
        nextErrors.maxValue = 'Maximum value must be greater than or equal to minimum value.';
      }
      if (cfg.decimals !== '' && cfg.decimals !== null && cfg.decimals !== undefined) {
        const d = Number(cfg.decimals);
        if (!Number.isInteger(d) || d < 0 || d > 6) {
          nextErrors.decimals = 'Decimals must be between 0 and 6.';
        }
      }
    } else if (formData.answerType === 'choice') {
      if (!String(cfg.question || '').trim()) {
        nextErrors.question = 'Multiple-choice question is required.';
      }
      const opts = cfg.options || [];
      if (opts.length < 2 || opts.some((o) => !String(o).trim())) {
        nextErrors.options = 'Provide at least 2 non-empty answer choices.';
      }
    } else if (formData.answerType === 'study') {
      if (!cfg.chapterId && !cfg.documentId) {
        nextErrors.chapterId = 'Select a study chapter for students to complete.';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildSubmissionPayload = (targetStatus) => {
    const cfg = { ...currentTypeConfig };
    if (formData.answerType === 'photo') {
      cfg.minPhotos = Number(cfg.minPhotos ?? 1);
      cfg.maxPhotos = Number(cfg.maxPhotos ?? 3);
    } else if (formData.answerType === 'text') {
      cfg.minWords = cfg.minWords === '' ? null : Number(cfg.minWords);
      cfg.maxWords = cfg.maxWords === '' ? null : Number(cfg.maxWords);
    } else if (formData.answerType === 'number') {
      cfg.minValue = cfg.minValue === '' ? null : Number(cfg.minValue);
      cfg.maxValue = cfg.maxValue === '' ? null : Number(cfg.maxValue);
      cfg.decimals = cfg.decimals === '' ? null : Number(cfg.decimals);
    }

    return {
      title: formData.title.trim(),
      instructions: formData.instructions.trim(),
      description: formData.instructions.trim(),
      answerType: formData.answerType,
      config: cfg,
      dueDate: new Date(formData.dueDate).toISOString(),
      points: Number.parseInt(formData.points, 10),
      allowLate: Boolean(formData.allowLate),
      resubmitAllowed: Boolean(formData.resubmitAllowed),
      classId: formData.classId,
      assignScope: formData.assignScope,
      assignedTo: formData.assignScope === 'selected' ? assignedStudents : [],
      status: targetStatus,
    };
  };

  const handleSave = async (targetStatus) => {
    if (!validateForm()) {
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(buildSubmissionPayload(targetStatus), initialData?._id || null);
    } finally {
      setSubmitting(false);
    }
  };

  const errorList = Object.values(errors).filter(Boolean);
  const SelectedIcon = TYPE_ICONS[formData.answerType] || FileText;

  return (
    <Modal
      open
      onClose={onClose}
      closeOnEscape
      title={initialData ? 'Edit Task' : 'Create New Task'}
      size="xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2 text-sm text-text-muted">
            <SelectedIcon size={18} aria-hidden="true" className="text-primary" />
            <span>{TASK_TYPE_LABELS[formData.answerType]}</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-pressed={showPreview}
            onClick={() => setShowPreview((p) => !p)}
          >
            <Eye size={16} aria-hidden="true" />
            <span>{showPreview ? 'Back to Editor' : 'Preview as Student'}</span>
          </Button>
        </div>

        {showPreview ? (
          <Card className="space-y-4 border-primary/30 bg-surface-muted">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">{TASK_TYPE_LABELS[formData.answerType]}</Badge>
              <Badge tone="neutral">{formData.points || 0} pts</Badge>
              {formData.dueDate && (
                <Badge tone="neutral">
                  Due {formatLocalDateTimeWithTz(new Date(formData.dueDate).toISOString())}
                </Badge>
              )}
              {formData.allowLate && <Badge tone="info">Late submissions allowed</Badge>}
            </div>
            <h3 className="m-0 text-xl font-bold text-text">
              {formData.title.trim() || 'Untitled Task'}
            </h3>
            <p className="m-0 whitespace-pre-line text-sm text-text-muted">
              {formData.instructions.trim() || 'Instructions will appear here...'}
            </p>

            {formData.answerType === 'photo' && (
              <div className="rounded-control border border-border-subtle bg-surface p-4 space-y-2">
                <p className="m-0 text-sm font-semibold text-text">
                  What your photo must show: {currentTypeConfig.prompt || 'Clear evidence photo'}
                </p>
                <p className="m-0 text-xs text-text-muted">
                  Attach {currentTypeConfig.minPhotos ?? 1} to {currentTypeConfig.maxPhotos ?? 3} photo(s). Please do not include faces or personal information.
                </p>
              </div>
            )}

            {formData.answerType === 'text' && (
              <div className="rounded-control border border-border-subtle bg-surface p-4 space-y-2">
                <p className="m-0 text-sm font-semibold text-text">
                  {currentTypeConfig.prompt || 'Write your response'}
                </p>
                <p className="m-0 text-xs text-text-muted">
                  Word limits: {currentTypeConfig.minWords || 'No min'} – {currentTypeConfig.maxWords || 'No max'} words
                </p>
              </div>
            )}

            {formData.answerType === 'number' && (
              <div className="rounded-control border border-border-subtle bg-surface p-4 space-y-1">
                <p className="m-0 text-sm font-semibold text-text">
                  Enter measurement in {currentTypeConfig.unit || 'units'}
                </p>
                <p className="m-0 text-xs text-text-muted">
                  Allowed range: {currentTypeConfig.minValue !== '' && currentTypeConfig.minValue !== null ? currentTypeConfig.minValue : 'any'} to {currentTypeConfig.maxValue !== '' && currentTypeConfig.maxValue !== null ? currentTypeConfig.maxValue : 'any'}
                </p>
              </div>
            )}

            {formData.answerType === 'choice' && (
              <div className="rounded-control border border-border-subtle bg-surface p-4 space-y-2">
                <p className="m-0 text-sm font-semibold text-text">
                  {currentTypeConfig.question || 'Question prompt'}
                </p>
                <ul className="m-0 list-disc pl-5 text-sm text-text-muted">
                  {(currentTypeConfig.options || []).map((opt, idx) => (
                    <li key={idx}>{opt || `Option ${idx + 1}`}</li>
                  ))}
                </ul>
                <p className="m-0 text-xs text-text-muted">
                  Correct answer is hidden until the student submits.
                </p>
              </div>
            )}

            {formData.answerType === 'study' && (
              <div className="rounded-control border border-border-subtle bg-surface p-4 space-y-1">
                <p className="m-0 text-sm font-semibold text-text">
                  Complete study chapter: {currentTypeConfig.chapterTitle || 'Selected chapter'}
                </p>
                <p className="m-0 text-xs text-text-muted">
                  Auto-completes once the student finishes all cards in the chapter.
                </p>
              </div>
            )}
          </Card>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSave(initialData?.status === 'draft' ? 'draft' : 'published');
            }}
            className="space-y-4"
            noValidate
          >
            {errorList.length > 0 && (
              <div ref={errorSummaryRef} tabIndex={-1} className="focus:outline-none">
                <Alert tone="danger" title="Please fix the following errors:">
                  <ul className="m-0 mt-1 list-disc space-y-1 pl-5">
                    {errorList.map((msg) => (
                      <li key={msg}>{msg}</li>
                    ))}
                  </ul>
                </Alert>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="task-title"
                name="title"
                label="Task Title"
                required
                value={formData.title}
                onChange={(e) => handleFieldChange('title', e.target.value)}
                error={errors.title}
                placeholder="e.g., Audit Home Water Meter"
              />

              {classes.length > 0 && (
                <Input
                  as="select"
                  id="task-class"
                  name="classId"
                  label="Class"
                  value={formData.classId}
                  onChange={(e) => {
                    handleFieldChange('classId', e.target.value);
                    setAssignedStudents([]);
                  }}
                  error={errors.classId}
                >
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </Input>
              )}
            </div>

            <Input
              as="textarea"
              id="task-instructions"
              name="instructions"
              label="Instructions"
              required
              rows={3}
              value={formData.instructions}
              onChange={(e) => handleFieldChange('instructions', e.target.value)}
              error={errors.instructions}
              placeholder="Explain clearly what students need to observe, record, or submit..."
            />

            <fieldset className="space-y-2 rounded-control border border-border-subtle bg-surface-muted p-4">
              <legend className="text-sm font-semibold text-text">Answer Type</legend>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {Object.entries(TASK_TYPE_LABELS).map(([key, label]) => {
                  const Icon = TYPE_ICONS[key] || FileText;
                  const active = formData.answerType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleFieldChange('answerType', key)}
                      aria-pressed={active}
                      className={`flex min-h-11 items-center gap-2 rounded-control border px-3 py-2 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        active
                          ? 'border-primary bg-primary-soft text-on-primary-soft'
                          : 'border-border-subtle bg-surface text-text hover:bg-bg'
                      }`}
                    >
                      <Icon size={16} aria-hidden="true" className="shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Answer-type specific settings */}
            <Card tone="muted" className="space-y-3">
              {formData.answerType === 'photo' && (
                <>
                  <Input
                    id="photo-prompt"
                    label="What the photo must show"
                    value={currentTypeConfig.prompt || ''}
                    onChange={(e) => handleConfigChange('prompt', e.target.value)}
                    placeholder="e.g., Clear photo of your compost bin without people in frame"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      id="min-photos"
                      type="number"
                      label="Minimum Photos (1–5)"
                      min={1}
                      max={5}
                      value={currentTypeConfig.minPhotos ?? 1}
                      onChange={(e) => handleConfigChange('minPhotos', e.target.value)}
                      error={errors.minPhotos}
                    />
                    <Input
                      id="max-photos"
                      type="number"
                      label="Maximum Photos (1–5)"
                      min={1}
                      max={5}
                      value={currentTypeConfig.maxPhotos ?? 3}
                      onChange={(e) => handleConfigChange('maxPhotos', e.target.value)}
                      error={errors.maxPhotos}
                    />
                  </div>
                </>
              )}

              {formData.answerType === 'text' && (
                <>
                  <Input
                    id="text-prompt"
                    label="Writing Prompt (Optional)"
                    value={currentTypeConfig.prompt || ''}
                    onChange={(e) => handleConfigChange('prompt', e.target.value)}
                    placeholder="e.g., Describe 3 ways your family saves water"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      id="min-words"
                      type="number"
                      label="Minimum Words (Optional)"
                      min={0}
                      value={currentTypeConfig.minWords ?? ''}
                      onChange={(e) => handleConfigChange('minWords', e.target.value)}
                      error={errors.minWords}
                    />
                    <Input
                      id="max-words"
                      type="number"
                      label="Maximum Words (Optional)"
                      min={1}
                      value={currentTypeConfig.maxWords ?? ''}
                      onChange={(e) => handleConfigChange('maxWords', e.target.value)}
                      error={errors.maxWords}
                    />
                  </div>
                </>
              )}

              {formData.answerType === 'number' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    id="num-unit"
                    label="Measurement Unit *"
                    required
                    value={currentTypeConfig.unit || ''}
                    onChange={(e) => handleConfigChange('unit', e.target.value)}
                    error={errors.unit}
                    placeholder="e.g., kWh, Liters, kg"
                  />
                  <Input
                    id="num-decimals"
                    type="number"
                    label="Max Decimal Places (Optional)"
                    min={0}
                    max={6}
                    value={currentTypeConfig.decimals ?? ''}
                    onChange={(e) => handleConfigChange('decimals', e.target.value)}
                    error={errors.decimals}
                  />
                  <Input
                    id="num-min"
                    type="number"
                    step="any"
                    label="Minimum Value (Optional)"
                    value={currentTypeConfig.minValue ?? ''}
                    onChange={(e) => handleConfigChange('minValue', e.target.value)}
                  />
                  <Input
                    id="num-max"
                    type="number"
                    step="any"
                    label="Maximum Value (Optional)"
                    value={currentTypeConfig.maxValue ?? ''}
                    onChange={(e) => handleConfigChange('maxValue', e.target.value)}
                    error={errors.maxValue}
                  />
                </div>
              )}

              {formData.answerType === 'choice' && (
                <div className="space-y-3">
                  <Input
                    id="choice-question"
                    label="Question *"
                    required
                    value={currentTypeConfig.question || ''}
                    onChange={(e) => handleConfigChange('question', e.target.value)}
                    error={errors.question}
                    placeholder="Enter the question students must answer..."
                  />
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-text">
                        Options (mark the correct answer)
                      </span>
                      {(currentTypeConfig.options || []).length < 6 && (
                        <Button type="button" variant="secondary" size="sm" onClick={addChoiceOption}>
                          <Plus size={14} aria-hidden="true" />
                          <span>Add Option</span>
                        </Button>
                      )}
                    </div>
                    {errors.options && <p className="m-0 text-xs font-semibold text-danger">{errors.options}</p>}
                    {(currentTypeConfig.options || ['', '']).map((opt, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <input
                          type="radio"
                          name="choice-correct-index"
                          checked={Number(currentTypeConfig.correctIndex) === idx}
                          onChange={() => handleConfigChange('correctIndex', idx)}
                          aria-label={`Mark option ${idx + 1} as correct`}
                          className="h-4 w-4 accent-primary"
                        />
                        <div className="min-w-0 flex-1">
                          <Input
                            id={`choice-opt-${idx}`}
                            aria-label={`Option ${idx + 1}`}
                            value={opt}
                            onChange={(e) => handleOptionChange(idx, e.target.value)}
                            placeholder={`Option ${idx + 1}`}
                          />
                        </div>
                        {(currentTypeConfig.options || []).length > 2 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeChoiceOption(idx)}
                            aria-label={`Remove option ${idx + 1}`}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                  <Input
                    id="choice-explanation"
                    label="Explanation (shown after submission)"
                    value={currentTypeConfig.explanation || ''}
                    onChange={(e) => handleConfigChange('explanation', e.target.value)}
                    placeholder="Optional explanation revealed after the student submits..."
                  />
                </div>
              )}

              {formData.answerType === 'study' && (
                <div className="space-y-2">
                  <Input
                    as="select"
                    id="study-chapter"
                    label="Study Chapter *"
                    value={currentTypeConfig.documentId || currentTypeConfig.chapterId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      const match = studyChapters.find(
                        (c) => c.documentId === val || String(c._id) === val
                      );
                      setConfigByType((prev) => ({
                        ...prev,
                        study: {
                          chapterId: match?._id || val,
                          documentId: match?.documentId || val,
                          chapterTitle: match?.title || '',
                        },
                      }));
                    }}
                    error={errors.chapterId}
                  >
                    <option value="">
                      {chaptersLoading ? 'Loading study chapters...' : 'Choose a chapter...'}
                    </option>
                    {studyChapters.map((ch) => (
                      <option key={ch._id} value={ch.documentId}>
                        {ch.title} {ch.classLevel ? `(Class ${ch.classLevel})` : ''} — {ch.cardCount} cards
                      </option>
                    ))}
                  </Input>
                </div>
              )}
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="datetime-local"
                id="task-due"
                name="dueDate"
                label="Due Date & Time (Your local time)"
                required
                value={formData.dueDate}
                onChange={(e) => handleFieldChange('dueDate', e.target.value)}
                error={errors.dueDate}
              />

              <Input
                type="number"
                id="task-points"
                name="points"
                label="Eco Points (1–500)"
                inputMode="numeric"
                value={formData.points}
                onChange={(e) => handleFieldChange('points', e.target.value)}
                min={1}
                max={500}
                error={errors.points}
              />
            </div>

            <div className="flex flex-wrap gap-5 rounded-control border border-border-subtle bg-surface-muted px-4 py-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text">
                <input
                  type="checkbox"
                  checked={formData.allowLate}
                  onChange={(e) => handleFieldChange('allowLate', e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Allow late submissions (marked as late)</span>
              </label>

              {['photo', 'text', 'number'].includes(formData.answerType) && (
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text">
                  <input
                    type="checkbox"
                    checked={formData.resubmitAllowed}
                    onChange={(e) => handleFieldChange('resubmitAllowed', e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Allow resubmission if returned</span>
                </label>
              )}
            </div>

            <fieldset className="space-y-3 rounded-control border border-border-subtle bg-surface-muted p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="text-sm font-semibold text-text">Assign To</legend>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={formData.assignScope === 'class' ? 'primary' : 'secondary'}
                    onClick={() => handleFieldChange('assignScope', 'class')}
                  >
                    Whole Class ({activeStudents.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={formData.assignScope === 'selected' ? 'primary' : 'secondary'}
                    onClick={() => handleFieldChange('assignScope', 'selected')}
                  >
                    Select Students
                  </Button>
                </div>
              </div>

              {errors.assignedTo && (
                <p className="m-0 text-xs font-semibold text-danger">{errors.assignedTo}</p>
              )}

              {formData.assignScope === 'selected' && (
                <div className="space-y-2">
                  <Button type="button" variant="secondary" size="sm" onClick={handleSelectAll}>
                    {assignedStudents.length === activeStudents.length ? 'Deselect All' : 'Select All'}
                  </Button>
                  <div className="grid max-h-44 gap-2 overflow-y-auto pt-1 sm:grid-cols-2">
                    {activeStudents.length > 0 ? (
                      activeStudents.map((student) => {
                        const sid = normalizeStudentId(student);
                        return (
                          <label
                            key={sid}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-border-subtle bg-surface px-3 py-2 text-sm font-medium text-text hover:border-primary"
                          >
                            <input
                              type="checkbox"
                              checked={assignedStudents.includes(sid)}
                              onChange={() => handleStudentSelect(sid)}
                              className="h-5 w-5 rounded border-border accent-primary"
                            />
                            <span>{student.name}</span>
                          </label>
                        );
                      })
                    ) : (
                      <p className="m-0 text-sm text-text-muted">No students in this class yet.</p>
                    )}
                  </div>
                </div>
              )}
            </fieldset>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" disabled={submitting} onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={submitting}
                onClick={() => handleSave('draft')}
              >
                Save as Draft
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={submitting}
                onClick={() => handleSave('published')}
              >
                {initialData ? 'Save & Publish' : 'Publish Task'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default TaskForm;
