const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Student = require('../models/Student');
const GameProgress = require('../models/GameProgress');
const games = require('../config/games');
const { deriveBand } = require('../utils/studentBand');
const { summarizeProgressDoc } = require('../utils/levelProgress');

// @route   GET /api/game-progress
// @desc    Return logged-in student's 5-level progression summary across all games in their band
// @access  Private (Student only)
router.get('/', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students have game progression.' });
    }

    const student = await Student.findById(req.user.id).select('band educationType grade');
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
    const allowedGames = games.filter((g) => g.bands.includes(band));
    const docs = await GameProgress.find({
      student: student._id,
      band,
    }).lean();

    const byGameId = new Map(docs.map((d) => [d.gameId, d]));
    const progressList = allowedGames.map((game) => summarizeProgressDoc(game, byGameId.get(game.id)));

    return res.json({
      band,
      thresholds: games.PROGRESSION_THRESHOLDS,
      games: progressList,
    });
  } catch (err) {
    console.error('Error in GET /api/game-progress:', err);
    return res.status(500).json({ error: 'Server error loading game progress.' });
  }
});

module.exports = router;
