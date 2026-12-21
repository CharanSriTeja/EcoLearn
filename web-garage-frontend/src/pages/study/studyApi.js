import api from '../../utils/api';

export function pickLocalizedText(value, lang = 'en') {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return value[lang] || value.en || '';
}

export async function fetchStudyChapters() {
  const res = await api.get('/study/chapters');
  return res.data;
}

export async function fetchStudyChapter(chapterId) {
  const res = await api.get(`/study/chapters/${encodeURIComponent(chapterId)}`);
  return res.data;
}

export async function submitStudyAnswer(cardId, questionIndex, selectedIndex) {
  const res = await api.post(`/study/cards/${encodeURIComponent(cardId)}/answer`, {
    questionIndex,
    selectedIndex,
  });
  return res.data;
}

export async function completeStudyCard(cardId) {
  const res = await api.post(`/study/cards/${encodeURIComponent(cardId)}/complete`);
  return res.data;
}

export async function fetchStudyProgress() {
  const res = await api.get('/study/progress');
  return res.data;
}

// TEMPORARY: Matches PATCH /api/study/cards/:cardId/review for manual card review toggle
export async function toggleCardReviewStatus(cardId, reviewed) {
  const res = await api.patch(`/study/cards/${encodeURIComponent(cardId)}/review`, {
    reviewed,
  });
  return res.data;
}
