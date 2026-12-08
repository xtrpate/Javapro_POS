const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '')
    throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function positiveInteger(name, fallback) {
  const value = Number(required(name, fallback));
  if (!Number.isInteger(value) || value < 1 || value > 65535)
    throw new Error(`${name} must be a valid port number`);
  return value;
}

function boundedInteger(name, fallback, min, max) {
  const value = Number(required(name, fallback));
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  return value;
}

const nodeEnv = process.env.NODE_ENV || 'development';
if (!['development', 'test', 'production'].includes(nodeEnv))
  throw new Error('NODE_ENV must be development, test, or production');

const sessionSecret = required('SESSION_SECRET');
if (Buffer.byteLength(sessionSecret, 'utf8') < 32)
  throw new Error('SESSION_SECRET must contain at least 32 bytes of entropy');

const bcryptRounds = boundedInteger('BCRYPT_ROUNDS', '12', 10, 15);

const config = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: positiveInteger('PORT', '5000'),
  clientUrl: required('CLIENT_URL', 'http://localhost:5173'),
  session: Object.freeze({
    secret: sessionSecret,
    cookieName: required('SESSION_COOKIE_NAME', 'javapro_pos_session'),
    maxAgeMs: boundedInteger('SESSION_MAX_AGE_MS', '28800000', 60000, 86400000),
    absoluteMaxAgeMs: boundedInteger('SESSION_ABSOLUTE_MAX_AGE_MS', '43200000', 60000, 604800000),
    bcryptRounds,
  }),
  database: Object.freeze({
    host: required('DB_HOST', 'localhost'),
    port: positiveInteger('DB_PORT', '3306'),
    user: required('DB_USER', 'javapro_app'),
    password: process.env.DB_PASSWORD || '',
    name: required('DB_NAME', 'javapro_pos'),
  }),
});

module.exports = config;
