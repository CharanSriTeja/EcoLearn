const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Teacher = require('../models/Teacher');
const Class = require('../models/Class');
const Student = require('../models/Student');

// --- YOUR EXISTING DASHBOARD ROUTE (No changes needed) ---
router.get('/dashboard', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ message: 'Teacher access required.' });
    }
    const teacher = await Teacher.findById(req.user.id).select('-password');
    if (!teacher) {
      return res.status(404).json({ message: 'Teacher not found.' });
    }
    const classes = await Class.find({ teacher: req.user.id }).lean();
    const classIds = classes.map((c) => c._id);
    const students = classIds.length
      ? await Student.find({ classId: { $in: classIds } }).select('_id name classId').lean()
      : [];
    const byClass = new Map();
    for (const s of students) {
      const cid = String(s.classId);
      if (!byClass.has(cid)) byClass.set(cid, []);
      byClass.get(cid).push(s);
    }

    return res.json({
      teacherData: teacher,
      classData: classes.map((c) => ({
        ...c,
        students: byClass.get(String(c._id)) || [],
      })),
    });
  } catch (err) {
    console.error(err.message);
    return res.status(500).send('Server Error');
  }
});


// --- UPDATED TEACHER FETCHING ROUTE ---
// @route   GET /api/teacher
// @desc    Get teachers, filtered by school name (case-insensitive)
// @access  Public
router.get('/', async (req, res) => {
    try {
        const { schoolName } = req.query;

        console.log("Backend received request for school:", schoolName); // Keep this for debugging

        if (!schoolName) {
            return res.status(400).json({ message: 'A school name query parameter is required.' });
        }

        const searchPattern = new RegExp(`^${schoolName}$`, 'i');

        // --- THIS IS THE FIX ---
        // Change 'schoolName' to 'school' to match your database documents.
        const teachers = await Teacher.find({ school: searchPattern }).select('_id name');
        
        console.log("Found teachers:", teachers); // Log the result to confirm it works
        
        res.json(teachers);
    } catch (err) {
        console.error('Error fetching teachers:', err.message);
        res.status(500).send('Server Error');
    }
});

router.get('/teacher/:teacherId', async (req, res) => {
    try {
        const classes = await Class.find({ teacher: req.params.teacherId }).select('_id name');
        res.json(classes);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});


module.exports = router;
