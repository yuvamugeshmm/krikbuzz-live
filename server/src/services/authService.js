const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const formatUser = require('../utils/formatUser');
const { signToken } = require('../utils/token');

const SALT_ROUNDS = 10;

async function signupUser({ name, email, password }) {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // Public signup ALWAYS assigns the "fan" role — never accept a client-supplied role.
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'fan',
  });

  const token = signToken(user);
  return {
    token,
    user: formatUser(user),
  };
}

async function loginUser({ email, password, requireAdmin = false }) {
  // Explicitly include passwordHash only for verification.
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (requireAdmin && user.role !== 'admin') {
    throw new AppError('Access denied. This account does not have admin privileges.', 403);
  }

  const token = signToken(user);
  return {
    token,
    user: formatUser(user),
  };
}

async function getUserById(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  return formatUser(user);
}

module.exports = { signupUser, loginUser, getUserById, SALT_ROUNDS };
