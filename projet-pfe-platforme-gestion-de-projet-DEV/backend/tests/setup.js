require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');

const setupDB = async () => {
  if (mongoose.connection.readyState === 0) {
    await connectDB();
  }
};

const teardownDB = async () => {
  await mongoose.connection.close();
};

module.exports = { setupDB, teardownDB };
