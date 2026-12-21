const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Student = require('../models/Student');
const GreenwashSession = require('../models/GreenwashSession');
const casesData = require('../data/greenwash/achiever.json');
const { deriveBand } = require('../utils/studentBand');
const { assertLevelUnlocked } = require('../utils/levelProgress');
const { loadLevelData } = require('../utils/levelData');
const games = require('../config/games');

const casesById = new Map(casesData.map((c) => [c.id, c]));

const REASON_OPTIONS = [
  { code: 'vague-wording', label: 'Vague / undefined wording' },
  { code: 'hidden-tradeoff', label: 'Hidden trade-off' },
  { code: 'no-proof', label: 'No independent proof' },
  { code: 'irrelevant-label', label: 'Irrelevant or self-made label' },
  { code: 'cherry-picked', label: 'Cherry-picked data' },
  { code: 'true-but-trivial', label: 'True but trivial' },
  { code: 'verified-accurate', label: 'Verified & backed by evidence' },
];

const VALID_VERDICTS = new Set(['accurate', 'misleading', 'false']);
const VALID_REASON_CODES = new Set(REASON_OPTIONS.map((r) => r.code));
const MAX_EVIDENCE_PER_CASE = 3;
const CASES_PER_RUN = 5;

function localize(obj) {
  const en = obj?.en || '';
  return {
    en,
    te: obj?.te || en,
    hi: obj?.hi || en,
  };
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeCaseForStart(c) {
  return {
    id: c.id,
    topic: c.topic,
    claim: localize(c.claim),
    context: localize(c.context),
    evidence: (c.evidence || []).map((ev) => ({
      id: ev.id,
      title: typeof ev.title === 'string' ? ev.title : ev.title?.en || ev.id,
    })),
  };
}

// @route   POST /api/greenwash/start
// @desc    Start a 5-case Greenwash Buster audit session (no verdicts/reasons/evidence text leaked)
// @access  Private (Student only, achiever band)
router.post('/start', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can play Greenwash Buster.' });
    }

    const student = await Student.findById(req.user.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
    if (band !== 'achiever') {
      return res.status(403).json({
        error: `Greenwash Buster is only available for the achiever band (current: ${band}).`,
      });
    }

    let level = 1;
    try {
      const check = await assertLevelUnlocked(student._id, 'greenwash-buster', band, req.body?.level);
      level = check.level;
    } catch (lvlErr) {
      return res.status(lvlErr.statusCode || 400).json({ error: lvlErr.message });
    }
    const levelConfig = games.getLevelConfig('greenwash-buster', band, level);
    const levelData = loadLevelData('greenwash-buster', band, level);
    const maxEvidence = levelData?.params?.maxEvidencePerCase || levelConfig?.params?.maxEvidencePerCase || MAX_EVIDENCE_PER_CASE;

    let candidateCases = Array.isArray(levelData?.caseIds)
      ? levelData.caseIds.map((id) => casesById.get(id)).filter(Boolean)
      : casesData;
    if (candidateCases.length === 0) candidateCases = casesData;

    const selected = shuffle(candidateCases).slice(0, Math.min(CASES_PER_RUN, candidateCases.length));
    const session = await GreenwashSession.create({
      student: student._id,
      band,
      level,
      maxEvidencePerCase: maxEvidence,
      cases: selected.map((c) => ({ caseId: c.id })),
    });

    return res.status(201).json({
      sessionId: session._id,
      level,
      levelConfig,
      ruleHint: levelData?.ruleHint || null,
      totalCases: selected.length,
      maxEvidencePerCase: maxEvidence,
      reasonOptions: REASON_OPTIONS,
      cases: selected.map(sanitizeCaseForStart),
    });
  } catch (err) {
    console.error('Error in POST /api/greenwash/start:', err);
    return res.status(500).json({ error: 'Server error starting Greenwash Buster.' });
  }
});

// @route   POST /api/greenwash/evidence
// @desc    Open an evidence card (up to 3 per case) and record it server-side
// @access  Private (Student only)
router.post('/evidence', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can inspect evidence.' });
    }

    const { sessionId, caseId, evidenceId } = req.body || {};
    if (!sessionId || !caseId || !evidenceId) {
      return res.status(400).json({ error: 'sessionId, caseId, and evidenceId are required.' });
    }

    const session = await GreenwashSession.findOne({ _id: sessionId, student: req.user.id });
    if (!session) {
      return res.status(404).json({ error: 'Greenwash session not found.' });
    }

    const caseProgress = session.cases.find((c) => c.caseId === caseId);
    if (!caseProgress) {
      return res.status(404).json({ error: 'Case not found in this session.' });
    }
    if (caseProgress.ruledAt !== null) {
      return res.status(400).json({ error: 'Cannot open more evidence after ruling this case.' });
    }

    const caseDef = casesById.get(caseId);
    const evidenceItem = (caseDef?.evidence || []).find((ev) => ev.id === evidenceId);
    if (!evidenceItem) {
      return res.status(404).json({ error: 'Evidence card not found.' });
    }

    const sessionMaxEvidence = session.maxEvidencePerCase || MAX_EVIDENCE_PER_CASE;
    const alreadyOpened = caseProgress.openedEvidenceIds.includes(evidenceId);
    if (!alreadyOpened) {
      if (caseProgress.openedEvidenceIds.length >= sessionMaxEvidence) {
        return res.status(400).json({
          error: `You can open at most ${sessionMaxEvidence} evidence cards per case.`,
        });
      }
      caseProgress.openedEvidenceIds.push(evidenceId);
      await session.save();
    }

    return res.status(200).json({
      evidence: {
        id: evidenceItem.id,
        title: evidenceItem.title,
        text: evidenceItem.text,
        reliability: evidenceItem.reliability,
      },
      openedCount: caseProgress.openedEvidenceIds.length,
    });
  } catch (err) {
    console.error('Error in POST /api/greenwash/evidence:', err);
    return res.status(500).json({ error: 'Server error loading evidence.' });
  }
});

// @route   POST /api/greenwash/rule
// @desc    Submit verdict and reasonCode for a case and return grading + explanation
// @access  Private (Student only)
router.post('/rule', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit rulings.' });
    }

    const { sessionId, caseId, verdict, reasonCode } = req.body || {};
    if (!sessionId || !caseId || !verdict || !reasonCode) {
      return res.status(400).json({
        error: 'sessionId, caseId, verdict, and reasonCode are required.',
      });
    }
    if (!VALID_VERDICTS.has(verdict)) {
      return res.status(400).json({ error: 'Invalid verdict.' });
    }
    if (!VALID_REASON_CODES.has(reasonCode)) {
      return res.status(400).json({ error: 'Invalid reasonCode.' });
    }

    const session = await GreenwashSession.findOne({ _id: sessionId, student: req.user.id });
    if (!session) {
      return res.status(404).json({ error: 'Greenwash session not found.' });
    }

    const caseProgress = session.cases.find((c) => c.caseId === caseId);
    if (!caseProgress) {
      return res.status(404).json({ error: 'Case not found in this session.' });
    }
    if (caseProgress.ruledAt !== null) {
      return res.status(409).json({ error: 'Case has already been ruled.' });
    }

    const caseDef = casesById.get(caseId);
    if (!caseDef) {
      return res.status(404).json({ error: 'Case definition missing.' });
    }

    const verdictCorrect = verdict === caseDef.verdict;
    const reasonCorrect = reasonCode === caseDef.reasonCode;

    caseProgress.verdict = verdict;
    caseProgress.reasonCode = reasonCode;
    caseProgress.verdictCorrect = verdictCorrect;
    caseProgress.reasonCorrect = reasonCorrect;
    caseProgress.ruledAt = new Date();

    const allRuled = session.cases.every((c) => c.ruledAt !== null);
    if (allRuled) {
      session.completed = true;
    }

    await session.save();

    return res.status(200).json({
      verdictCorrect,
      reasonCorrect,
      expectedVerdict: caseDef.verdict,
      expectedReasonCode: caseDef.reasonCode,
      explanation: localize(caseDef.explanation),
      openedCount: caseProgress.openedEvidenceIds.length,
      completed: session.completed,
    });
  } catch (err) {
    console.error('Error in POST /api/greenwash/rule:', err);
    return res.status(500).json({ error: 'Server error recording ruling.' });
  }
});

module.exports = router;
module.exports.REASON_OPTIONS = REASON_OPTIONS;
