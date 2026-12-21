const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const MetersSchema = new Schema(
  {
    carbon: { type: Number, default: 50 },
    livelihoods: { type: Number, default: 50 },
    water: { type: Number, default: 50 },
    trust: { type: Number, default: 50 },
  },
  { _id: false }
);

const PendingDelayedSchema = new Schema(
  {
    triggerAtIndex: { type: Number, required: true },
    sourceCardId: { type: String, required: true },
    sourceChoiceId: { type: String, required: true },
    sourceChoiceLabel: { type: Schema.Types.Mixed, required: true },
    effects: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false }
);

const HistoryEntrySchema = new Schema(
  {
    stepIndex: { type: Number, required: true },
    year: { type: Number, required: true },
    cardId: { type: String, required: true },
    cardText: { type: Schema.Types.Mixed, required: true },
    choiceId: { type: String, required: true },
    choiceLabel: { type: Schema.Types.Mixed, required: true },
    effects: { type: Schema.Types.Mixed, required: true },
    insight: { type: Schema.Types.Mixed, required: true },
    metersAfter: { type: MetersSchema, required: true },
    isMultisolve: { type: Boolean, default: false },
    delayedNegativeTotal: { type: Number, default: 0 },
    triggeredEvents: { type: [Schema.Types.Mixed], default: [] },
  },
  { _id: false }
);

const HeadlineSessionSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  band: {
    type: String,
    enum: VALID_BANDS,
    required: true,
  },
  level: {
    type: Number,
    default: 1,
    min: 1,
    max: 5,
  },
  seed: {
    type: String,
    required: true,
  },
  cardIds: {
    type: [String],
    required: true,
  },
  currentIndex: {
    type: Number,
    default: 0,
  },
  meters: {
    type: MetersSchema,
    default: () => ({ carbon: 50, livelihoods: 50, water: 50, trust: 50 }),
  },
  flags: {
    type: [String],
    default: [],
  },
  pendingDelayed: {
    type: [PendingDelayedSchema],
    default: [],
  },
  history: {
    type: [HistoryEntrySchema],
    default: [],
  },
  collapsed: {
    type: Boolean,
    default: false,
  },
  collapsedMeter: {
    type: String,
    default: null,
  },
  collapseType: {
    type: String,
    enum: ['depleted', 'backlash', null],
    default: null,
  },
  reflectionQuestion: {
    type: Schema.Types.Mixed,
    default: null,
  },
  reflectionSelectedId: {
    type: String,
    default: null,
  },
  reflectionCorrect: {
    type: Boolean,
    default: null,
  },
  finished: {
    type: Boolean,
    default: false,
  },
  completedAt: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

HeadlineSessionSchema.index({ student: 1, createdAt: -1 });

module.exports = mongoose.model('HeadlineSession', HeadlineSessionSchema);
