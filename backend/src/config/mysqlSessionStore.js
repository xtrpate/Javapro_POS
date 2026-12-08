const session = require('express-session');
const { pool } = require('./db');

class MysqlSessionStore extends session.Store {
  constructor({ cleanupIntervalMs = 15 * 60 * 1000 } = {}) {
    super();
    this.cleanupTimer = setInterval(() => {
      pool
        .execute('DELETE FROM sessions WHERE expires <= ?', [Math.floor(Date.now() / 1000)])
        .catch(() => {});
    }, cleanupIntervalMs);
    this.cleanupTimer.unref();
  }

  get(sessionId, callback) {
    pool
      .execute('SELECT data FROM sessions WHERE session_id = ? AND expires > ?', [
        sessionId,
        Math.floor(Date.now() / 1000),
      ])
      .then(([rows]) => {
        if (!rows.length) return callback(null, null);
        try {
          callback(null, JSON.parse(rows[0].data));
        } catch {
          callback(new Error('Stored session data is invalid'));
        }
      })
      .catch((error) => callback(error));
  }

  set(sessionId, value, callback = () => {}) {
    const expiry = value.cookie?.expires
      ? new Date(value.cookie.expires).getTime()
      : Date.now() + (Number(value.cookie?.maxAge) || 0);
    const expires = Math.max(0, Math.floor(expiry / 1000));
    let data;
    try {
      data = JSON.stringify(value);
    } catch (error) {
      callback(error);
      return;
    }
    pool
      .execute(
        `INSERT INTO sessions (session_id, expires, data) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE expires = VALUES(expires), data = VALUES(data)`,
        [sessionId, expires, data],
      )
      .then(() => callback(null))
      .catch((error) => callback(error));
  }

  touch(sessionId, value, callback = () => {}) {
    const expiry = value.cookie?.expires
      ? new Date(value.cookie.expires).getTime()
      : Date.now() + (Number(value.cookie?.maxAge) || 0);
    pool
      .execute('UPDATE sessions SET expires = ? WHERE session_id = ?', [
        Math.max(0, Math.floor(expiry / 1000)),
        sessionId,
      ])
      .then(() => callback(null))
      .catch((error) => callback(error));
  }

  destroy(sessionId, callback = () => {}) {
    pool
      .execute('DELETE FROM sessions WHERE session_id = ?', [sessionId])
      .then(() => callback(null))
      .catch((error) => callback(error));
  }

  close() {
    clearInterval(this.cleanupTimer);
  }
}

module.exports = MysqlSessionStore;
