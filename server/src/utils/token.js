const jwt = require('jsonwebtoken');
const config = require('../config/env');
const AppError = require('./AppError');

function signToken(user) {
  if (!config.jwtSecret) {
    throw new AppError('Server configuration error: JWT secret is missing.', 500);
  }

  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function verifyToken(token) {
  if (!config.jwtSecret) {
    throw new AppError('Server configuration error: JWT secret is missing.', 500);
  }
  return jwt.verify(token, config.jwtSecret);
}

module.exports = { signToken, verifyToken };
