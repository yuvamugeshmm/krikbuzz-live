const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const { SALT_ROUNDS } = require('../services/authService');

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = (process.env.ADMIN_NAME || 'Krikbuzz Admin').trim();

  if (!email || !password) {
    console.error('Error: ADMIN_EMAIL and ADMIN_PASSWORD must be set in your .env file.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Error: ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    await connectDB(config.mongoUri, config.dbName);

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role === 'admin') {
        console.log('Admin account already exists. Skipping seed.');
        return;
      }
      console.error(
        'Error: An account with ADMIN_EMAIL already exists with role "fan". Refusing to overwrite automatically.'
      );
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    await User.create({
      name,
      email,
      passwordHash,
      role: 'admin',
    });

    console.log('Admin account seeded successfully.');
  } catch (error) {
    console.error('Failed to seed admin account:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

seedAdmin();
