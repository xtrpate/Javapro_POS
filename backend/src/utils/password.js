const bcrypt = require('bcrypt');
const { session } = require('../config/env');

function validatePassword(password) {
  if (
    typeof password !== 'string' ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  )
    throw Object.assign(
      new Error('Password must be at least 12 characters and no more than 72 UTF-8 bytes'),
      { status: 400, code: 'INVALID_PASSWORD' },
    );
}
async function hashPassword(password) {
  validatePassword(password);
  return bcrypt.hash(password, session.bcryptRounds);
}
async function verifyPassword(password, hash) {
  if (
    typeof password !== 'string' ||
    Buffer.byteLength(password, 'utf8') > 72 ||
    typeof hash !== 'string'
  )
    return false;
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
module.exports = { hashPassword, verifyPassword, validatePassword };
