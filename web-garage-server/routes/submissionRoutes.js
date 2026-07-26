const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Submission = require('../models/Submission');
const Task = require('../models/Task');
const Class = require('../models/Class');
const Student = require('../models/Student');

// @route   POST /api/submissions
// @desc    Submit a task (Student)
// @access  Private (Student)
router.post('/', auth, async (req, res) => {
    const { taskId, content } = req.body;
    try {
        const task = await Task.findById(taskId);
        if (!task) return res.status(404).json({ msg: 'Task not found' });

        const student = await Student.findById(req.user.id);
        if (!student) return res.status(404).json({ msg: 'Student not found' });

        const newSubmission = new Submission({
            task: taskId,
            student: req.user.id,
            class: task.classId,
            content: content,
            status: 'pending'
        });

        const savedSubmission = await newSubmission.save();

        // Push to Class submissions
        await Class.findByIdAndUpdate(task.classId, {
            $push: { submissions: savedSubmission._id }
        });

        res.status(201).json(savedSubmission);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   PUT /api/submissions/:id
// @desc    Review and update a submission
// @access  Private (Teacher)
router.put('/:id', auth, async (req, res) => {
    const { status, score, feedback } = req.body;
    try {
        let submission = await Submission.findById(req.params.id);
        if (!submission) {
            return res.status(404).json({ msg: 'Submission not found' });
        }
        
        // Add authorization logic here if needed (e.g., check if req.user.id matches the teacher of the class)

        const updatedSubmission = await Submission.findByIdAndUpdate(
            req.params.id,
            { $set: { status, score, feedback } },
            { new: true }
        );

        // If status changed to 'reviewed' and score > 0, we could update student points.
        // For simplicity, let's update student points if status is reviewed.
        if (status === 'reviewed' && score > 0) {
            await Student.findByIdAndUpdate(submission.student, {
                $inc: { ecoPoints: score }
            });
        }

        res.json(updatedSubmission);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
