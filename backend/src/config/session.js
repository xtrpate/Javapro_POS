const session = require('express-session');
const config = require('./env');
const MysqlSessionStore = require('./mysqlSessionStore');
const { csrfSync } = require('csrf-sync');

const sessionStore = new MysqlSessionStore();
const sessionMiddleware = session({
  name: config.session.cookieName,
  secret: config.session.secret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'strict',
    path: '/',
    maxAge: config.session.maxAgeMs,
  },
});

const { generateToken, revokeToken, csrfSynchronisedProtection } = csrfSync();
function issueToken(req) {
  return generateToken(req);
}

module.exports = {
  sessionStore,
  sessionMiddleware,
  generateToken,
  issueToken,
  revokeToken,
  csrfSynchronisedProtection,
};
