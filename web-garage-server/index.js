require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

// Import all route files
const authRoutes = require('./routes/authRoutes');
const schoolRoutes = require('./routes/schoolRoutes');
const profileRoutes = require('./routes/profileRoutes');
const taskRoutes = require('./routes/taskRoutes');
const teacherRoutes = require('./routes/teacherRoutes'); // NEW
const classRoutes = require('./routes/classRoutes');     // NEW
const submissionRoutes = require('./routes/submissionRoutes'); // NEW
const quizRoutes = require('./routes/QuizRoutes');
const chatRoutes = require('./routes/chatRoutes'); 
const dashboardRoutes = require('./routes/dashboardRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

const corsOptions = {
  origin: (origin, callback) => {
    // This will print the origin of the request (e.g., 'http://localhost:3000')
    console.log('CORS Check: Request from origin ->', origin);

    const allowedOrigins = [
      'http://localhost:5173',
      'http://127.0.0.1:5000',
      'http://127.0.0.1:3000',
      // Add any other domains you need here
    ];

    if (allowedOrigins.indexOf(origin) !== -1 || !origin) {
      console.log('CORS Check: Origin APPROVED');
      callback(null, true);
    } else {
      console.error('CORS Check: Origin REJECTED');
      callback(new Error('Not allowed by CORS'));
    }
  },
  optionsSuccessStatus: 200
};


// --- MIDDLEWARE SETUP ---
// --- THIS IS THE FIX ---
// Init Middleware
// This line allows your app to accept and parse JSON data from request bodies.
// It MUST come before your routes are defined.
//...
app.use(express.json());   // 1st
app.use(cors(corsOptions)); // 2nd
//...// --- DATABASE CONNECTION ---
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('Successfully connected to MongoDB Atlas!'))
  .catch((error) => console.error('Error connecting to MongoDB Atlas:', error));
// --- API ROUTES ---
app.get("/api/test",(req,res)=>{
  res.json({message:"Server is running"})
})
app.use('/api/auth', authRoutes); 
app.use('/api/schools', schoolRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/teacher', teacherRoutes);         // NEW
app.use('/api/classes', classRoutes);           // NEW
app.use('/api/submissions', submissionRoutes);  // NEW
app.use('/api/quiz', quizRoutes);
app.use('/api/chat', chatRoutes); 
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/leaderboard', leaderboardRoutes);


// --- START THE SERVER ---
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
