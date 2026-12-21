const express = require('express');
const auth = require('../middleware/authMiddleware');
const Class = require('../models/Class');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Task = require('../models/Task');
const Submission = require('../models/Submission');

const router = express.Router();

// @route   POST /api/classes
// @desc    Create a new class for the logged-in teacher
// @access  Private (Teacher)
router.post('/', auth, async (req, res) => {
  const { name } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ msg: 'Class name is required.' });
  }

  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ msg: 'Only teachers can create classes.' });
    }
    const teacher = await Teacher.findById(req.user.id);
    if (!teacher) {
      return res.status(404).json({ msg: 'Teacher not found.' });
    }

    const newClass = new Class({
      name: String(name).trim(),
      schoolName: teacher.school,
      teacher: req.user.id,
    });

    const savedClass = await newClass.save();
    return res.status(201).json(savedClass);
  } catch (err) {
    console.error('Error creating class:', err.message);
    return res.status(500).send('Server Error');
  }
});

// @route   GET /api/classes/teacher/:teacherId
// @desc    Get all classes for a specific teacher (used in student signup form)
// @access  Public
router.get('/teacher/:teacherId', async (req, res) => {
  try {
    const classes = await Class.find({ teacher: req.params.teacherId }).select('_id name');
    return res.json(classes);
  } catch (err) {
    console.error(err.message);
    return res.status(500).send('Server Error');
  }
});

// @route   GET /api/classes
// @desc    Get classes taught by the logged-in teacher (or school for admin), resolving members via Student.classId
// @access  Private (Teacher / School Admin)
router.get('/', auth, async (req, res) => {
  try {
    if (!req.user || (req.user.role !== 'teacher' && req.user.role !== 'school_admin')) {
      return res.status(403).json({ msg: 'Access denied.' });
    }

    const query = {};
    if (req.user.role === 'teacher') {
      query.teacher = req.user.id;
      if (req.query.school) {
        query.schoolName = req.query.school;
      }
    } else if (req.user.role === 'school_admin') {
      const targetSchool = req.user.schoolName || req.query.school;
      if (!targetSchool) {
        return res.status(400).json({ msg: 'School name is required.' });
      }
      query.schoolName = new RegExp(`^${String(targetSchool).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }

    const classes = await Class.find(query).lean();
    if (classes.length === 0) {
      return res.json([]);
    }

    const classIds = classes.map((c) => c._id);
    const [students, tasks, submissions] = await Promise.all([
      Student.find({ classId: { $in: classIds } }).select('_id name email grade band classId').lean(),
      Task.find({ classId: { $in: classIds } }).sort({ createdAt: -1 }).lean(),
      Submission.find({ class: { $in: classIds } })
        .populate('student', 'name _id')
        .populate('task', 'title _id answerType points')
        .sort({ submittedDate: 1, createdAt: 1 })
        .lean(),
    ]);

    const studentsByClass = new Map();
    for (const s of students) {
      const cid = String(s.classId);
      if (!studentsByClass.has(cid)) studentsByClass.set(cid, []);
      studentsByClass.get(cid).push(s);
    }

    const tasksByClass = new Map();
    for (const t of tasks) {
      const cid = String(t.classId);
      if (!tasksByClass.has(cid)) tasksByClass.set(cid, []);
      tasksByClass.get(cid).push(t);
    }

    const subsByClass = new Map();
    for (const sub of submissions) {
      const cid = String(sub.class);
      if (!subsByClass.has(cid)) subsByClass.set(cid, []);
      subsByClass.get(cid).push(sub);
    }

    const enriched = classes.map((cls) => ({
      ...cls,
      students: studentsByClass.get(String(cls._id)) || [],
      tasks: tasksByClass.get(String(cls._id)) || [],
      submissions: subsByClass.get(String(cls._id)) || [],
    }));

    return res.json(enriched);
  } catch (err) {
    console.error('Error fetching classes with students:', err.message);
    return res.status(500).send('Server Error');
  }
});

module.exports = router;
