export function ok(res, data = {}, message = 'Operation completed successfully', status = 200) {
  return res.status(status).json({
    success: true,
    data,
    message,
  });
}

export function fail(res, message = 'Request failed', status = 400, errors = null) {
  const payload = {
    success: false,
    data: null,
    message,
  };
  if (errors) payload.errors = errors;
  return res.status(status).json(payload);
}

export function logAudit(db, userId, entityType, entityId, action, details) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (user_id, entity_type, entity_id, action, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId ?? null, entityType, entityId ?? null, action, typeof details === 'string' ? details : JSON.stringify(details));
  } catch {
    // Non-blocking audit log fallback
  }
}
