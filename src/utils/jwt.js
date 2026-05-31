const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { Errors } = require('./errors');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-change-in-prod';
const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

function signAccessToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
}

function signRefreshToken() {
  return uuidv4(); // opaque token stored in DB
}

function verifyAccessToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw Errors.unauthorized('Access token expired');
    }
    throw Errors.unauthorized('Invalid access token');
  }
}

function refreshTokenExpiresAt() {
  const days = parseInt(REFRESH_EXPIRES) || 7;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

module.exports = { signAccessToken, signRefreshToken, verifyAccessToken, refreshTokenExpiresAt };
