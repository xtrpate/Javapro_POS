const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { pool, withTransaction } = require('../config/db');
const { generateToken, csrfSynchronisedProtection, revokeToken } = require('../config/session');
const { authenticate, safeUser } = require('../middleware/auth');
const { hashPassword, verifyPassword } = require('../utils/password');
const { recordAudit } = require('../services/audit');
const bcrypt = require('bcrypt');
const { session: sessionConfig } = require('../config/env');

const router = express.Router();
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy login timing value', sessionConfig.bcryptRounds);
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' },
  },
});
router.get('/csrf', (req, res) =>
  res.json({ success: true, data: { csrfToken: generateToken(req) } }),
);
router.post('/login', loginLimit, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const body = z
      .object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(256) })
      .strict()
      .safeParse(req.body);
    if (!body.success)
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid login request' },
      });
    const username = body.data.username.toLowerCase();
    const [rows] = await pool.execute(
      'SELECT u.id,u.first_name,u.last_name,u.username,u.email,u.password_hash,u.is_active,r.name AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE LOWER(u.username)=? LIMIT 1',
      [username],
    );
    const user = rows[0];
    const valid = await verifyPassword(
      body.data.password,
      user?.password_hash || DUMMY_PASSWORD_HASH,
    );
    if (!user || !valid || !user.is_active) {
      await recordAudit({
        userId: user?.id || null,
        action: 'auth.login_failed',
        description: 'Login failed',
        req,
      });
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' },
      });
    }
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
    req.session.auth = { userId: user.id, createdAt: Date.now() };
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    );
    await pool.execute('UPDATE users SET last_login_at=CURRENT_TIMESTAMP WHERE id=?', [user.id]);
    await recordAudit({
      userId: user.id,
      action: 'auth.login',
      description: 'User logged in',
      req,
    });
    res.json({ success: true, data: { user: safeUser(user), csrfToken: generateToken(req) } });
  } catch (error) {
    next(error);
  }
});
router.post(
  '/logout',
  (req, res, next) => (req.session?.auth ? csrfSynchronisedProtection(req, res, next) : next()),
  async (req, res, next) => {
    try {
      const id = req.session?.auth?.userId;
      if (id)
        await recordAudit({
          userId: id,
          action: 'auth.logout',
          description: 'User logged out',
          req,
        });
      revokeToken(req);
      req.session.destroy((error) => {
        if (error) return next(error);
        res.clearCookie(require('../config/env').session.cookieName, {
          httpOnly: true,
          sameSite: 'strict',
          secure: require('../config/env').isProduction,
          path: '/',
        });
        res.json({ success: true, data: { message: 'Logged out' } });
      });
    } catch (error) {
      next(error);
    }
  },
);
router.get('/me', authenticate, async (req, res) =>
  res.json({ success: true, data: { user: safeUser(req.user), csrfToken: generateToken(req) } }),
);
router.patch(
  '/change-password',
  authenticate,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const parsed = z
        .object({
          currentPassword: z.string().min(1),
          newPassword: z.string().min(12).max(72),
          confirmPassword: z.string(),
        })
        .strict()
        .refine((v) => v.newPassword === v.confirmPassword)
        .safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid password change request' },
        });
      const [[user]] = await pool.execute('SELECT password_hash FROM users WHERE id=?', [
        req.user.id,
      ]);
      if (!(await verifyPassword(parsed.data.currentPassword, user?.password_hash)))
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect' },
        });
      const hash = await hashPassword(parsed.data.newPassword);
      await withTransaction(async (connection) => {
        await connection.execute('UPDATE users SET password_hash=? WHERE id=?', [
          hash,
          req.user.id,
        ]);
        await connection.execute(
          'DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, "$.auth.userId"))=?',
          [String(req.user.id)],
        );
        await connection.execute(
          'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description,ip_address,user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            req.user.id,
            'auth.password_changed',
            'user',
            String(req.user.id),
            'Password changed',
            req.ip,
            String(req.get('user-agent') || '').slice(0, 500),
          ],
        );
      });
      req.session.destroy(() => {
        res.clearCookie(require('../config/env').session.cookieName, {
          httpOnly: true,
          sameSite: 'strict',
          secure: require('../config/env').isProduction,
          path: '/',
        });
        res.json({ success: true, data: { message: 'Password changed. Please log in again.' } });
      });
    } catch (error) {
      next(error);
    }
  },
);
module.exports = router;
