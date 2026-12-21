const path = require('path');

// "tune me" — central study cards scoring, pacing, ordering, and visibility settings.
module.exports = {
  // Points awarded on first completion of a card: Math.round(MAX_CARD_POINTS * accuracy)
  MAX_CARD_POINTS: 30,

  // Bonus points awarded once per (student, chapter) when all published cards in the chapter are completed
  CHAPTER_COMPLETION_BONUS: 20,

  // Used to compute estimated reading time on chapter cards (cards * minutes)
  ESTIMATED_MINUTES_PER_CARD: 3,

  // Ordering tiers for GET /api/study/chapters (evaluated in order)
  CHAPTER_ORDERING_PRIORITY: ['own_class', 'same_band', 'other_bands'],

  // Whether chapters from bands other than the student's band are returned in GET /api/study/chapters
  INCLUDE_OTHER_BANDS: true,

  // Only published/reviewed cards are visible to students in production.
  ALLOW_DRAFT_CARDS_FOR_REVIEW: false,

  // Candidate directories checked by default when running scripts/importStudyCards.js without --dir
  DEFAULT_STUDY_CARDS_DIRS: [
    path.resolve(__dirname, '..', '..', 'EcoLearn-RAG', 'study_cards'),
    path.resolve(__dirname, '..', '..', 'study_cards'),
    path.resolve(__dirname, '..', 'study_cards'),
  ],

  // Optional non-invented metadata overrides keyed by documentId (can also be passed via CLI flags)
  CHAPTER_METADATA_OVERRIDES: {},
};
