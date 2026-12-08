const express = require('express');
const { z } = require('zod');
const { pool, withTransaction } = require('../config/db');
const { authenticate, authorize, safeUser } = require('../middleware/auth');
const { hashPassword } = require('../utils/password');
const { recordAudit } = require('../services/audit');
const { csrfSynchronisedProtection } = require('../config/session');

const router = express.Router();
router.use(authenticate, authorize('admin'), csrfSynchronisedProtection);
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1),
      limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const active =
      req.query.is_active === undefined
        ? ''
        : String(req.query.is_active === 'true' || req.query.is_active === '1' ? 1 : 0);
    const [rows] = await pool.execute(
      'SELECT u.id,u.first_name,u.last_name,u.username,u.email,u.is_active,u.last_login_at,r.name AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE (? = "" OR u.username LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ?) AND (? = "" OR r.name=?) AND (? = "" OR u.is_active=?) ORDER BY u.id LIMIT ? OFFSET ?',
      [
        String(req.query.search || ''),
        `%${req.query.search || ''}%`,
        `%${req.query.search || ''}%`,
        `%${req.query.search || ''}%`,
        String(req.query.role || ''),
        String(req.query.role || ''),
        active,
        active,
        limit,
        (page - 1) * limit,
      ],
    );
    res.json({ success: true, data: { users: rows.map(safeUser), page, limit } });
  } catch (e) {
    next(e);
  }
});
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT u.id,u.first_name,u.last_name,u.username,u.email,u.is_active,u.last_login_at,r.name AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?',
      [req.params.id],
    );
    if (!rows.length)
      return res
        .status(404)
        .json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
    res.json({ success: true, data: { user: safeUser(rows[0]) } });
  } catch (e) {
    next(e);
  }
});
router.post('/', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        firstName: z.string().trim().min(1).max(100),
        lastName: z.string().trim().min(1).max(100),
        username: z.string().trim().min(1).max(100),
        email: z.string().email().max(150).nullable().optional(),
        password: z.string().min(12).max(72),
        role: z.enum(['admin', 'cashier']),
      })
      .strict()
      .safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid user details' },
      });
    const p = parsed.data,
      hash = await hashPassword(p.password);
    const result = await withTransaction(async (c) => {
      const [[role]] = await c.execute('SELECT id FROM roles WHERE name=?', [p.role]);
      if (!role) throw Object.assign(new Error('Role not found'), { status: 400 });
      const [insert] = await c.execute(
        'INSERT INTO users (role_id,first_name,last_name,username,email,password_hash) VALUES (?,?,?,?,?,?)',
        [role.id, p.firstName, p.lastName, p.username.toLowerCase(), p.email || null, hash],
      );
      await c.execute(
        'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description,ip_address,user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          req.user.id,
          'user.created',
          'user',
          String(insert.insertId),
          'User account created',
          req.ip,
          String(req.get('user-agent') || '').slice(0, 500),
        ],
      );
      return insert.insertId;
    });
    res.status(201).json({ success: true, data: { id: result } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY')
      return res.status(409).json({
        success: false,
        error: { code: 'DUPLICATE_USER', message: 'Username or email already exists' },
      });
    next(e);
  }
});
router.patch('/:id', async (req, res, next) => {
  try {
    const p = z
      .object({
        firstName: z.string().trim().min(1).max(100).optional(),
        lastName: z.string().trim().min(1).max(100).optional(),
        email: z.string().email().max(150).nullable().optional(),
      })
      .strict()
      .safeParse(req.body);
    if (!p.success || !Object.keys(p.data || {}).length)
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid profile update' },
      });
    const [[u]] = await pool.execute('SELECT id FROM users WHERE id=?', [req.params.id]);
    if (!u)
      return res
        .status(404)
        .json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
    const fields = [],
      values = [];
    if (p.data.firstName !== undefined) {
      fields.push('first_name=?');
      values.push(p.data.firstName);
    }
    if (p.data.lastName !== undefined) {
      fields.push('last_name=?');
      values.push(p.data.lastName);
    }
    if (p.data.email !== undefined) {
      fields.push('email=?');
      values.push(p.data.email);
    }
    values.push(req.params.id);
    await pool.execute(`UPDATE users SET ${fields.join(',')} WHERE id=?`, values);
    await recordAudit({
      userId: req.user.id,
      action: 'user.updated',
      entityId: req.params.id,
      description: 'User profile updated',
      req,
    });
    res.json({ success: true, data: { message: 'User updated' } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY')
      return res.status(409).json({
        success: false,
        error: { code: 'DUPLICATE_EMAIL', message: 'Email already exists' },
      });
    next(e);
  }
});
router.patch('/:id/status', async (req, res, next) => {
  try {
    const p = z.object({ isActive: z.boolean() }).strict().safeParse(req.body);
    if (!p.success)
      return res
        .status(400)
        .json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid status' } });
    await withTransaction(async (c) => {
      await c.execute('SELECT id FROM roles WHERE name=? FOR UPDATE', ['admin']);
      const [[target]] = await c.execute(
        'SELECT u.id,u.is_active,r.name role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? FOR UPDATE',
        [req.params.id],
      );
      if (!target) throw Object.assign(new Error('User not found'), { status: 404 });
      if (!p.data.isActive && target.role === 'admin' && target.is_active) {
        const [[count]] = await c.execute(
          'SELECT COUNT(*) n FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name="admin" AND u.is_active=1 FOR UPDATE',
        );
        if (Number(count.n) <= 1)
          throw Object.assign(new Error('Cannot deactivate the last active administrator'), {
            status: 409,
          });
      }
      await c.execute('UPDATE users SET is_active=? WHERE id=?', [p.data.isActive, req.params.id]);
      if (!p.data.isActive)
        await c.execute(
          'DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data,"$.auth.userId"))=?',
          [String(req.params.id)],
        );
      await c.execute(
        'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description,ip_address,user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          req.user.id,
          'user.status_changed',
          'user',
          String(req.params.id),
          p.data.isActive ? 'User activated' : 'User deactivated',
          req.ip,
          String(req.get('user-agent') || '').slice(0, 500),
        ],
      );
    });
    res.json({ success: true, data: { message: 'User status updated' } });
  } catch (e) {
    next(e);
  }
});
router.patch('/:id/role', async (req, res, next) => {
  try {
    const p = z
      .object({ role: z.enum(['admin', 'cashier']) })
      .strict()
      .safeParse(req.body);
    if (!p.success)
      return res
        .status(400)
        .json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid role' } });
    await withTransaction(async (c) => {
      await c.execute('SELECT id FROM roles WHERE name=? FOR UPDATE', ['admin']);
      const [[target]] = await c.execute(
        'SELECT u.id,u.is_active,r.name role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? FOR UPDATE',
        [req.params.id],
      );
      if (!target) throw Object.assign(new Error('User not found'), { status: 404 });
      if (target.role === 'admin' && target.is_active && p.data.role !== 'admin') {
        const [[count]] = await c.execute(
          'SELECT COUNT(*) n FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name="admin" AND u.is_active=1 FOR UPDATE',
        );
        if (Number(count.n) <= 1)
          throw Object.assign(new Error('Cannot demote the last active administrator'), {
            status: 409,
          });
      }
      const [[role]] = await c.execute('SELECT id FROM roles WHERE name=?', [p.data.role]);
      await c.execute('UPDATE users SET role_id=? WHERE id=?', [role.id, req.params.id]);
      await c.execute(
        'DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data,"$.auth.userId"))=?',
        [String(req.params.id)],
      );
      await c.execute(
        'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description,ip_address,user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          req.user.id,
          'user.role_changed',
          'user',
          String(req.params.id),
          `Role changed to ${p.data.role}`,
          req.ip,
          String(req.get('user-agent') || '').slice(0, 500),
        ],
      );
    });
    res.json({ success: true, data: { message: 'Role updated' } });
  } catch (e) {
    next(e);
  }
});
router.post('/:id/reset-password', async (req, res, next) => {
  try {
    const p = z
      .object({ password: z.string().min(12).max(72) })
      .strict()
      .safeParse(req.body);
    if (!p.success)
      return res
        .status(400)
        .json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid password' } });
    const hash = await hashPassword(p.data.password);
    await withTransaction(async (c) => {
      const [r] = await c.execute('UPDATE users SET password_hash=? WHERE id=?', [
        hash,
        req.params.id,
      ]);
      if (!r.affectedRows) throw Object.assign(new Error('User not found'), { status: 404 });
      await c.execute(
        'DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data,"$.auth.userId"))=?',
        [String(req.params.id)],
      );
      await c.execute(
        'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description,ip_address,user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          req.user.id,
          'user.password_reset',
          'user',
          String(req.params.id),
          'Administrator reset user password',
          req.ip,
          String(req.get('user-agent') || '').slice(0, 500),
        ],
      );
    });
    res.json({ success: true, data: { message: 'Password reset' } });
  } catch (e) {
    next(e);
  }
});
module.exports = router;
