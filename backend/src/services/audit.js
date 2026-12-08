const { pool } = require('../config/db');

function safeSnapshot(value) {
  if (value == null) return null;
  const clean = (item) => {
    if (Array.isArray(item)) return item.map(clean);
    if (!item || typeof item !== 'object') return item;
    return Object.fromEntries(
      Object.entries(item)
        .filter(
          ([key]) => !/(password|hash|secret|token|cookie|credential|authorization)/i.test(key),
        )
        .map(([key, nested]) => [key, clean(nested)]),
    );
  };
  return JSON.stringify(clean(value));
}
async function recordAudit({
  userId = null,
  action,
  entityType = 'user',
  entityId = null,
  description = null,
  oldValues = null,
  newValues = null,
  req,
  connection,
}) {
  const executor = connection || pool;
  await executor.execute(
    'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,old_values,new_values,description,ip_address,user_agent) VALUES (?,?,?,?,?,?,?,?,?)',
    [
      userId,
      action,
      entityType,
      entityId == null ? null : String(entityId),
      safeSnapshot(oldValues),
      safeSnapshot(newValues),
      description,
      req?.ip || null,
      String(req?.get('user-agent') || '').slice(0, 500) || null,
    ],
  );
}
module.exports = { recordAudit, safeSnapshot };
