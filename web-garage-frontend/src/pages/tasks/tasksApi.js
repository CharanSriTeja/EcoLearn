import api from '../../utils/api';

export const TASK_ANSWER_TYPES = [
  { value: 'photo', labelKey: 'taskTypePhoto' },
  { value: 'text', labelKey: 'taskTypeText' },
  { value: 'number', labelKey: 'taskTypeNumber' },
  { value: 'choice', labelKey: 'taskTypeChoice' },
  { value: 'study', labelKey: 'taskTypeStudy' },
];

export const TASK_TYPE_LABELS = {
  photo: 'Photo Evidence',
  text: 'Written Reflection',
  number: 'Number / Reading',
  choice: 'Multiple Choice',
  study: 'Study Chapter',
};

export function formatLocalDateTimeWithTz(dateValue) {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function toLocalDateTimeInputValue(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export async function fetchTeacherTasks(params = {}) {
  const res = await api.get('/tasks', { params });
  return Array.isArray(res.data) ? res.data : [];
}

export async function createTask(payload) {
  const res = await api.post('/tasks', payload);
  return res.data;
}

export async function updateTask(taskId, payload) {
  const res = await api.put(`/tasks/${encodeURIComponent(taskId)}`, payload);
  return res.data;
}

export async function publishTask(taskId) {
  const res = await api.post(`/tasks/${encodeURIComponent(taskId)}/publish`);
  return res.data;
}

export async function closeTask(taskId) {
  const res = await api.post(`/tasks/${encodeURIComponent(taskId)}/close`);
  return res.data;
}

export async function duplicateTask(taskId) {
  const res = await api.post(`/tasks/${encodeURIComponent(taskId)}/duplicate`);
  return res.data;
}

export async function deleteTask(taskId) {
  const res = await api.delete(`/tasks/${encodeURIComponent(taskId)}`);
  return res.data;
}

export async function fetchTaskCompletion(taskId) {
  const res = await api.get(`/tasks/${encodeURIComponent(taskId)}/completion`);
  return res.data;
}

export async function fetchStudyCatalog() {
  const res = await api.get('/study/chapters/catalog');
  return res.data?.chapters || [];
}

export async function fetchTeacherSubmissions(params = {}) {
  const res = await api.get('/submissions', { params });
  return Array.isArray(res.data) ? res.data : [];
}

export async function approveSubmission(submissionId, { scorePercent = 100, feedback = '' } = {}) {
  const res = await api.post(`/submissions/${encodeURIComponent(submissionId)}/approve`, {
    scorePercent,
    feedback,
  });
  return res.data;
}

export async function returnSubmission(submissionId, feedback) {
  const res = await api.post(`/submissions/${encodeURIComponent(submissionId)}/return`, {
    feedback,
  });
  return res.data;
}

export async function fetchPrivatePhotoBlobUrl(fileId) {
  const res = await api.get(`/task-photos/${encodeURIComponent(fileId)}`, {
    responseType: 'blob',
  });
  return URL.createObjectURL(res.data);
}

export async function fetchStudentTasks() {
  const res = await api.get('/tasks/my');
  return Array.isArray(res.data) ? res.data : [];
}

export async function fetchStudentTask(taskId) {
  const res = await api.get(`/tasks/${encodeURIComponent(taskId)}`);
  return res.data;
}

export async function submitStudentTask(taskId, payload) {
  const res = await api.post('/submissions', { taskId, payload });
  return res.data;
}

export async function resubmitStudentTask(submissionId, payload) {
  const res = await api.put(`/submissions/${encodeURIComponent(submissionId)}/resubmit`, {
    payload,
  });
  return res.data;
}

export async function uploadTaskPhoto(taskId, blob, onProgress) {
  const res = await api.post(`/task-photos?taskId=${encodeURIComponent(taskId)}`, blob, {
    headers: {
      'Content-Type': blob.type || 'image/jpeg',
    },
    onUploadProgress: (evt) => {
      if (onProgress && evt.total) {
        onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    },
  });
  return res.data;
}

export async function deleteTaskPhoto(fileId) {
  const res = await api.delete(`/task-photos/${encodeURIComponent(fileId)}`);
  return res.data;
}
