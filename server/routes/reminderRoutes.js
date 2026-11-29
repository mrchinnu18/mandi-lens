import express from 'express';
import db from '../database/db.js';
import { ok, fail, logAudit } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateTargetPriceReminders } from '../services/reminderService.js';

const router = express.Router();

router.get('/', (req, res) => {
  const userId = req.user?.id;
  const rows = userId
    ? db.prepare(`
        SELECT r.*, c.name as crop_name, c.name_hi, c.name_mr, m.name as mandi_name
        FROM reminders r
        LEFT JOIN crops c ON c.id = r.crop_id
        LEFT JOIN mandis m ON m.id = r.mandi_id
        WHERE r.user_id = ?
        ORDER BY CASE r.status WHEN 'TRIGGERED' THEN 0 WHEN 'ACTIVE' THEN 1 ELSE 2 END, r.created_at DESC
      `).all(userId)
    : db.prepare(`
        SELECT r.*, c.name as crop_name, c.name_hi, c.name_mr, m.name as mandi_name
        FROM reminders r
        LEFT JOIN crops c ON c.id = r.crop_id
        LEFT JOIN mandis m ON m.id = r.mandi_id
        ORDER BY CASE r.status WHEN 'TRIGGERED' THEN 0 WHEN 'ACTIVE' THEN 1 ELSE 2 END, r.created_at DESC
        LIMIT 20
      `).all();

  const logs = userId
    ? db.prepare('SELECT * FROM notification_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 15').all(userId)
    : [];

  return ok(res, { reminders: rows, notificationLogs: logs }, 'Reminders loaded');
});

router.post('/', requireAuth, (req, res) => {
  const {
    reminderType,
    title,
    description,
    cropId,
    mandiId,
    targetPrice,
    condition,
    triggerAt,
    smsEnabled,
    whatsappEnabled,
    voiceEnabled,
  } = req.body || {};

  if (!title || String(title).trim().length < 3) {
    return fail(res, 'Please enter a reminder title.', 400);
  }

  const validTypes = [
    'TARGET_PRICE_ALERT',
    'GROUP_PICKUP',
    'TRUCK_DISPATCH',
    'NEW_BUYER_BID',
    'PAYMENT_CONFIRMATION',
    'WAREHOUSE_EXPIRY',
  ];
  const safeType = validTypes.includes(reminderType) ? reminderType : 'TARGET_PRICE_ALERT';

  if (safeType === 'TARGET_PRICE_ALERT') {
    const priceNum = Number(targetPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      return fail(res, 'Please enter a valid target price in ₹/quintal.', 400);
    }
  }

  const info = db.prepare(`
    INSERT INTO reminders (
      user_id, reminder_type, title, description, crop_id, mandi_id,
      target_price, condition, trigger_at, status,
      sms_enabled, whatsapp_enabled, voice_enabled
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
  `).run(
    req.user.id,
    safeType,
    String(title).trim(),
    description ? String(description).trim() : null,
    cropId ? Number(cropId) : null,
    mandiId ? Number(mandiId) : null,
    targetPrice ? Number(targetPrice) : null,
    condition === 'BELOW' ? 'BELOW' : 'ABOVE',
    triggerAt || new Date(Date.now() + 24 * 3600000).toISOString(),
    smsEnabled ? 1 : 0,
    whatsappEnabled ? 1 : 0,
    voiceEnabled ? 1 : 0
  );

  logAudit(db, req.user.id, 'REMINDER', info.lastInsertRowid, 'CREATE_REMINDER', title);

  const created = db.prepare(`
    SELECT r.*, c.name as crop_name, c.name_hi, c.name_mr, m.name as mandi_name
    FROM reminders r
    LEFT JOIN crops c ON c.id = r.crop_id
    LEFT JOIN mandis m ON m.id = r.mandi_id
    WHERE r.id = ?
  `).get(info.lastInsertRowid);

  return ok(res, { reminder: created }, 'Reminder created successfully', 201);
});

router.put('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  if (!existing) return fail(res, 'Reminder not found.', 404);
  if (existing.user_id !== req.user.id && req.user.role !== 'FPO_ADMIN') {
    return fail(res, 'You cannot modify someone else’s reminder.', 403);
  }

  const { title, description, targetPrice, condition, smsEnabled, whatsappEnabled, voiceEnabled } = req.body || {};

  db.prepare(`
    UPDATE reminders
    SET title = ?, description = ?, target_price = ?, condition = ?,
        sms_enabled = ?, whatsapp_enabled = ?, voice_enabled = ?
    WHERE id = ?
  `).run(
    title ? String(title).trim() : existing.title,
    description !== undefined ? String(description || '').trim() : existing.description,
    targetPrice !== undefined ? (targetPrice ? Number(targetPrice) : null) : existing.target_price,
    condition ? (condition === 'BELOW' ? 'BELOW' : 'ABOVE') : existing.condition,
    smsEnabled !== undefined ? (smsEnabled ? 1 : 0) : existing.sms_enabled,
    whatsappEnabled !== undefined ? (whatsappEnabled ? 1 : 0) : existing.whatsapp_enabled,
    voiceEnabled !== undefined ? (voiceEnabled ? 1 : 0) : existing.voice_enabled,
    id
  );

  const updated = db.prepare(`
    SELECT r.*, c.name as crop_name, m.name as mandi_name
    FROM reminders r
    LEFT JOIN crops c ON c.id = r.crop_id
    LEFT JOIN mandis m ON m.id = r.mandi_id
    WHERE r.id = ?
  `).get(id);

  return ok(res, { reminder: updated }, 'Reminder updated');
});

router.delete('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  if (!existing) return fail(res, 'Reminder not found.', 404);
  if (existing.user_id !== req.user.id && req.user.role !== 'FPO_ADMIN') {
    return fail(res, 'You cannot delete someone else’s reminder.', 403);
  }

  db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
  return ok(res, { id }, 'Reminder deleted');
});

router.post('/:id/complete', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  if (!existing) return fail(res, 'Reminder not found.', 404);
  if (existing.user_id !== req.user.id && req.user.role !== 'FPO_ADMIN') {
    return fail(res, 'Unauthorized to update this reminder.', 403);
  }

  db.prepare("UPDATE reminders SET status = 'COMPLETED' WHERE id = ?").run(id);
  const updated = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  return ok(res, { reminder: updated }, 'Reminder marked as completed');
});

router.post('/check-target-prices', requireAuth, (req, res) => {
  const triggered = evaluateTargetPriceReminders(req.user.id);
  return ok(
    res,
    { triggeredCount: triggered.length, triggered },
    triggered.length
      ? `${triggered.length} target price alert(s) triggered (simulated notification channels).`
      : 'Checked current illustrative market prices — no new alerts crossed their target yet.'
  );
});

export default router;
