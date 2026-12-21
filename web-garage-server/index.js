require('dotenv').config();
const mongoose = require('mongoose');
const { validateEnv } = require('./config/env');

// Validate all required env vars before loading routes or starting server
validateEnv();

const app = require('./app');
const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Successfully connected to MongoDB Atlas!');
    app.listen(PORT, () => {
      console.log(`Backend server is running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Error connecting to MongoDB Atlas:', error);
    process.exit(1);
  });
