const { pool } = require('../config/db');

async function authenticate(req, res, next) {
  try {
    const userId = req.session?.auth?.userId;
    if (!userId)
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
      });
    if (
      Date.now() - Number(req.session.auth.createdAt || 0) >
      require('../config/env').session.absoluteMaxAgeMs
    ) {
      return req.session.destroy(() =>
        res.status(401).json({
          success: false,
          error: { code: 'SESSION_EXPIRED', message: 'Authentication required' },
        }),
      );
    }
    const [rows] = await pool.execute(
      'SELECT u.id,u.first_name,u.last_name,u.username,u.email,u.is_active,r.name AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? LIMIT 1',
      [userId],
    );
    if (!rows.length || !rows[0].is_active) {
      return req.session.destroy(() =>
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
        }),
      );
    }
    req.user = rows[0];
    next();
  } catch (error) {
    next(error);
  }
}
function authorize(...roles) {
  return (req, res, next) =>
    req.user && roles.includes(req.user.role)
      ? next()
      : res.status(req.user ? 403 : 401).json({
          success: false,
          error: {
            code: req.user ? 'FORBIDDEN' : 'UNAUTHENTICATED',
            message: req.user ? 'Insufficient permissions' : 'Authentication required',
          },
        });
}
function safeUser(user) {
  const { id, first_name, last_name, username, email, is_active, role, last_login_at } = user;
  return {
    id,
    firstName: first_name,
    lastName: last_name,
    username,
    email,
    isActive: Boolean(is_active),
    role,
    ...(last_login_at ? { lastLoginAt: last_login_at } : {}),
  };
}
module.exports = { authenticate, authorize, safeUser };
