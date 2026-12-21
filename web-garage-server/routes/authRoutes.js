const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Import all necessary database models
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const School = require('../models/School'); // For school-level admin registration
const Class = require('../models/Class');
const { deriveBand } = require('../utils/studentBand');
// ===============================================
//         SCHOOL ADMIN AUTHENTICATION
// ===============================================

// @route   POST /api/auth/register/school
// @desc    Register a new school admin account
// @route   POST /api/auth/register/school
// @desc    Register a new school admin account
// @access  Public
router.post('/register/school', async (req, res) => {
  // 1. Destructure the required fields from the request body
  const { schoolName, address, adminEmail, password } = req.body;

  // 2. Basic validation to ensure all fields are present
  if (!schoolName || !address || !adminEmail || !password) {
    return res.status(400).json({ message: 'Please provide all required fields.' });
  }

  try {
    // 3. Check if a school with this email already exists
    let school = await School.findOne({ adminEmail });
    if (school) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    // 4. Create a new school instance (password will be hashed by the pre-save hook in your model)
    school = new School({
      schoolName,
      address,
      adminEmail,
      password,
    });

    // 5. Save the new school to the database
    await school.save();

    // 6. Send a success response
    res.status(201).json({ message: 'School registered successfully! You can now log in.' });

  } catch (error) {
    // 7. Catch any other errors and send a generic server error response
    console.error('School Registration Error:', error.message);
    res.status(500).json({ message: 'Server error during registration. Please try again later.' });
  }
});

// @route   POST /api/auth/login/school
// @desc    Login for school admin
// @access  Public
router.post('/login/school', async (req, res) => {
    const { adminEmail, password } = req.body;

    if (!adminEmail || !password) {
        return res.status(400).json({ message: 'Please provide email and password.' });
    }

    try {
        const school = await School.findOne({ adminEmail });
        if (!school) {
            return res.status(400).json({ message: 'Invalid credentials.' });
        }

        const isMatch = await bcrypt.compare(password, school.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid credentials.' });
        }

        // --- THIS IS THE CORRECTED PAYLOAD ---
        // It now matches the structure your dashboard route expects.
        const payload = {
            user: {
                id: school.id,
                schoolName: school.schoolName,
                role: 'school_admin' // Add the role
            }
        };

        jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: '5h' },
            (err, token) => {
                if (err) throw err;
                res.json({
                    token,
                    schoolName: school.schoolName
                });
            }
        );

    } catch (error) {
        console.error('School Login Error:', error.message);
        res.status(500).json({ message: 'Server error during login.' });
    }
});
// ===============================================
//         TEACHER AUTHENTICATION
// ===============================================

// @route   POST /api/auth/register/teacher
// @desc    Register a new teacher
router.post('/register/teacher', async (req, res) => {
  const { name, email, password, school } = req.body;

  try {
    let teacher = await Teacher.findOne({ email });
    if (teacher) {
      return res.status(400).json({ message: 'A teacher with this email already exists.' });
    }

    teacher = new Teacher({ name, email, password, school });
    await teacher.save();
    res.status(201).json({ message: 'Teacher account registered successfully!' });
  } catch (error) {
    console.error('Teacher registration error:', error.message);
    res.status(500).json({ message: 'Server error during registration.' });
  }
});

// @route   POST /api/auth/login/teacher
// @desc    Authenticate a teacher and return a token
router.post('/login/teacher', async (req, res) => {
  const { email, password } = req.body;

  try {
    const teacher = await Teacher.findOne({ email });
    if (!teacher) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    const isMatch = await bcrypt.compare(password, teacher.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    const payload = {
      user: {
        id: teacher.id,
        role: 'teacher',
        name: teacher.name,
        school: teacher.school,
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
      (err, token) => {
        if (err) throw err;
        res.json({ token });
      }
    );
  } catch (error) {
    console.error('Teacher login error:', error.message);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// ===============================================
//         STUDENT AUTHENTICATION
// ===============================================

// @route   POST /api/auth/register/student
// @desc    Register a new student
// @route   POST /api/auth/register/student
// @desc    Register a new student
// @access  Public
// @route   POST /api/auth/register/student
// @desc    Register a new student and link them to their class
// @access  Public
router.post('/register/student', async (req, res) => {
  const { name, email, password, age, address, educationType, grade, school, mentor, classId } = req.body;

  try {
    let student = await Student.findOne({ email });
    if (student) {
      return res.status(400).json({ message: 'A student with this email already exists.' });
    }

    const derivedBand = deriveBand(educationType, grade);
    if (!derivedBand) {
      return res.status(400).json({ error: 'Invalid educationType or grade. Grade must be between 5 and 12 for school students.' });
    }

    const parsedGrade =
      grade !== undefined && grade !== null && grade !== '' && !Number.isNaN(Number(grade))
        ? Number(grade)
        : undefined;

    // Pass the destructured variables into the constructor
    student = new Student({
      name,
      email,
      password,
      age,
      address,
      educationType,
      ...(parsedGrade !== undefined && parsedGrade >= 5 && parsedGrade <= 12 ? { grade: parsedGrade } : {}),
      band: derivedBand,
      school,
      mentor,
      classId,
    });

    // 1. Save the new student document
    const savedStudent = await student.save();

    // 2. Add the new student's ID to the corresponding class's students array
    await Class.findByIdAndUpdate(
      classId,
      { $push: { students: savedStudent._id } }
    );
    
    // 3. Create and send a token for immediate login or confirmation
    const payload = { user: { id: savedStudent.id, role: 'student' } };
    jwt.sign(
        payload,
        process.env.JWT_SECRET,
        { expiresIn: '5h' },
        (err, token) => {
            if (err) throw err;
            res.status(201).json({ token, message: 'Student account created successfully!' });
        }
    );

  } catch (error) {
    console.error('Student registration error:', error.message);
    res.status(500).json({ message: `Server error: ${error.message}` });
  }
});

// @route   POST /api/auth/login/student
// @desc    Authenticate a student and return a token
// @access  Public
router.post('/login/student', async (req, res) => {
  const { email, password } = req.body;

  try {
    // 1. Find the student by their email
    const student = await Student.findOne({ email });
    if (!student) {
      // It's best practice to return the same generic error for both wrong email and wrong password
      return res.status(400).json({ message: 'Invalid Credentials' });
    }

    // 2. Compare the submitted password with the hashed password in the database
    const isMatch = await bcrypt.compare(password, student.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid Credentials' });
    }

    // --- STREAK LOGIC ---
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    let updatedStreak = student.streak || 0;
    
    if (student.lastActive) {
      const lastActiveDate = new Date(student.lastActive);
      const lastActiveDay = new Date(lastActiveDate.getFullYear(), lastActiveDate.getMonth(), lastActiveDate.getDate());
      
      const diffTime = today - lastActiveDay;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays === 1) {
        // Logged in the exact next day
        updatedStreak += 1;
      } else if (diffDays > 1) {
        // Missed a day
        updatedStreak = 1;
      }
      // If diffDays === 0, they logged in again today, keep current streak.
    } else {
      // First time logging in ever
      updatedStreak = 1;
    }

    // Update lastActive and streak in database
    student.streak = updatedStreak;
    student.lastActive = now;
    await student.save();

    // 3. If credentials match, create the JWT payload
    const payload = {
      user: {
        id: student.id,
        role: 'student', // Set the role explicitly
      },
    };

    // 4. Sign the token and send it back to the client
    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      { expiresIn: '5h' }, // Or your preferred expiration time
      (err, token) => {
        if (err) throw err;
        res.json({ token });
      }
    );
  } catch (error) {
    console.error('Student login error:', error.message);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// ===============================================
//         UNIFIED LOGIN
// ===============================================

// @route   POST /api/auth/login
// @desc    Unified login for any user type
// @access  Public
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Please provide email and password.' });
  }

  try {
    // 1. Check Student Collection
    let student = await Student.findOne({ email });
    if (student) {
      const isMatch = await bcrypt.compare(password, student.password);
      if (isMatch) {
        // --- STREAK LOGIC FOR STUDENT ---
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        let updatedStreak = student.streak || 0;
        
        if (student.lastActive) {
          const lastActiveDate = new Date(student.lastActive);
          const lastActiveDay = new Date(lastActiveDate.getFullYear(), lastActiveDate.getMonth(), lastActiveDate.getDate());
          const diffTime = today - lastActiveDay;
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          
          if (diffDays === 1) updatedStreak += 1;
          else if (diffDays > 1) updatedStreak = 1;
        } else {
          updatedStreak = 1;
        }

        student.streak = updatedStreak;
        student.lastActive = now;
        await student.save();

        const payload = { user: { id: student.id, role: 'student' } };
        return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '5h' }, (err, token) => {
          if (err) throw err;
          return res.json({ token, role: 'student' });
        });
      }
    }

    // 2. Check Teacher Collection
    let teacher = await Teacher.findOne({ email });
    if (teacher) {
      const isMatch = await bcrypt.compare(password, teacher.password);
      if (isMatch) {
        const payload = { user: { id: teacher.id, role: 'teacher', name: teacher.name, school: teacher.school } };
        return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '5h' }, (err, token) => {
          if (err) throw err;
          return res.json({ token, role: 'teacher' });
        });
      }
    }

    // 3. Check School Admin Collection (maps email to adminEmail)
    let school = await School.findOne({ adminEmail: email });
    if (school) {
      const isMatch = await bcrypt.compare(password, school.password);
      if (isMatch) {
        const payload = { user: { id: school.id, schoolName: school.schoolName, role: 'school_admin' } };
        return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '5h' }, (err, token) => {
          if (err) throw err;
          return res.json({ token, role: 'school_admin' });
        });
      }
    }

    // 4. If nothing matched
    return res.status(400).json({ message: 'Invalid Credentials' });

  } catch (error) {
    console.error('Unified login error:', error.message);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

module.exports = router;
