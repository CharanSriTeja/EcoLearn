export const TOPICS = [
  'all',
  'climate',
  'water',
  'waste',
  'energy',
  'biodiversity',
  'pollution',
  'sustainable-living',
];

export const MODES = [
  { id: 'practice', labelKey: 'quizModePractice', descKey: 'quizModePracticeDesc' },
  { id: 'daily', labelKey: 'quizModeDaily', descKey: 'quizModeDailyDesc' },
  { id: 'lives', labelKey: 'quizModeLives', descKey: 'quizModeLivesDesc' },
];

export function buildQuizDebrief(missed, t) {
  if (!missed.length) {
    return [
      {
        title: t('perfectScoreTitle'),
        text: t('perfectScoreText'),
      },
    ];
  }

  const revisitTopics = [...new Set(missed.map((m) => m.topic))];
  return [
    {
      title: `${t('topicsToRevisit')}: ${revisitTopics.join(', ')}`,
      text: t('missedQuestionsCount', { count: missed.length }),
    },
    ...missed.map((m) => ({
      title: `${m.question} (${m.topic})`,
      text: `${t('correctAnswerWas')}: ${m.correctOption}. ${m.explanation}`,
    })),
  ];
}
