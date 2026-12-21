const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');

// Import all necessary models
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const School = require('../models/School');
const { deriveBand } = require('../utils/studentBand');







// ===============================================
//         GET USER PROFILE
// ===============================================
// @route   GET /api/profile
// @desc    Get profile for the currently logged-in user
router.get('/', auth, async (req, res) => {
  try {
    // --- THIS IS NOW SAFE ---
    // Because all tokens have a req.user object with an id.
    const userId = req.user.id;
    const userRole = req.user.role;

    let userProfile;

    // Find the user in the correct collection based on their role
    if (userRole === 'student') {
      userProfile = await Student.findById(userId).select('-password');
    } else if (userRole === 'teacher') {
      userProfile = await Teacher.findById(userId).select('-password');
    } else if (userRole === 'school_admin') {
      userProfile = await School.findById(userId).select('-password');
    } else {
      return res.status(404).json({ msg: 'User role not recognized.' });
    }

    if (!userProfile) {
      return res.status(404).json({ msg: 'User not found.' });
    }

    res.json(userProfile);

  } catch (err) {
    console.error('Error in GET /api/profile:', err.message);
    res.status(500).send('Server Error');
  }
});
// ===============================================
//         UPDATE USER PROFILE
// ===============================================
// @route   PUT /api/profile
// @desc    Update the profile for the currently logged-in user
router.put('/', auth, async (req, res) => {
  try {
    const { id, role } = req.user;
    const body = req.body;
    let updatedProfile;
    const profileFields = {};

    const MAX_AVATAR_DATA_URL_LEN = 1_500_000;
    const isValidAvatar = (val) =>
      val === '' ||
      val === null ||
      (typeof val === 'string' &&
        val.length <= MAX_AVATAR_DATA_URL_LEN &&
        /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(val));

    // Build the profileFields object based on the role and incoming data
    if (role === 'student') {
      if (typeof body.name === 'string' && body.name.trim()) profileFields.name = body.name.trim();
      if (typeof body.email === 'string' && body.email.trim()) profileFields.email = body.email.trim();
      // school is intentionally fixed after signup and cannot be modified here
      if (body.age) profileFields.age = body.age;
      if (body.educationType) {
        profileFields.educationType = body.educationType;
        const nextBand = deriveBand(body.educationType, body.grade);
        if (nextBand) profileFields.band = nextBand;
      }
      if (body.profilePicture !== undefined) {
        if (!isValidAvatar(body.profilePicture)) {
          return res.status(400).json({ msg: 'Invalid or oversized profile picture. Please upload a smaller PNG/JPG/WebP image.' });
        }
        profileFields.profilePicture = body.profilePicture || '';
      }

      updatedProfile = await Student.findByIdAndUpdate(
        id,
        { $set: profileFields },
        { new: true, runValidators: true }
      ).select('-password');

    } else if (role === 'teacher') {
      if (typeof body.name === 'string' && body.name.trim()) profileFields.name = body.name.trim();
      if (typeof body.email === 'string' && body.email.trim()) profileFields.email = body.email.trim();
      // school is intentionally fixed after signup and cannot be modified here
      if (body.profilePicture !== undefined) {
        if (!isValidAvatar(body.profilePicture)) {
          return res.status(400).json({ msg: 'Invalid or oversized profile picture. Please upload a smaller PNG/JPG/WebP image.' });
        }
        profileFields.profilePicture = body.profilePicture || '';
      }

      updatedProfile = await Teacher.findByIdAndUpdate(
        id,
        { $set: profileFields },
        { new: true, runValidators: true }
      ).select('-password');

    } else if (role === 'school_admin') {
        if (body.schoolName) profileFields.schoolName = body.schoolName;
        if (body.adminEmail) profileFields.adminEmail = body.adminEmail;
        if (body.address) profileFields.address = body.address;
        
        updatedProfile = await School.findByIdAndUpdate(
            id,
            { $set: profileFields },
            { new: true, runValidators: true }
        ).select('-password');
    } else {
      return res.status(400).json({ msg: 'Invalid user role.' });
    }

    if (!updatedProfile) {
      return res.status(404).json({ msg: 'User not found for update' });
    }

    res.json(updatedProfile);

  } catch (err) {
    console.error('Error in PUT /api/profile:', err.message);
    res.status(500).send('Server Error');
  }
});

// ===============================================
//         UPDATE STUDENT POINTS
// ===============================================
// @route   PATCH /api/profile/points
// @desc    Add points to a student's total
// In web-garage-server/routes/profileRoutes.js

// @route   PATCH /api/profile/points
// @desc    Add points to a student's total
// In web-garage-server/routes/profileRoutes.js

// @route   PATCH /api/profile/points
// @desc    Add points to a student's total
// Disabled: points are server-authoritative via POST /api/game-results
router.patch('/points', auth, (req, res) => {
  return res.status(410).json({
    error: 'PATCH /api/profile/points is disabled. Submit game results to POST /api/game-results instead.',
  });
});


// (Your GET and PUT routes remain the same)


module.exports = router;
