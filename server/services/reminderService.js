import db from '../database/db.js';

export function evaluateTargetPriceReminders(userId = null) {
  const query = userId
    ? `SELECT r.*, c.name as crop_name, m.name as mandi_name
       FROM reminders r
       LEFT JOIN crops c ON c.id = r.crop_id
       LEFT JOIN mandis m ON m.id = r.mandi_id
       WHERE r.status = 'ACTIVE' AND r.reminder_type = 'TARGET_PRICE_ALERT' AND r.user_id = ?`
    : `SELECT r.*, c.name as crop_name, m.name as mandi_name
       FROM reminders r
       LEFT JOIN crops c ON c.id = r.crop_id
       LEFT JOIN mandis m ON m.id = r.mandi_id
       WHERE r.status = 'ACTIVE' AND r.reminder_type = 'TARGET_PRICE_ALERT'`;

  const activeAlerts = userId ? db.prepare(query).all(userId) : db.prepare(query).all();
  const triggered = [];

  const updateReminder = db.prepare(`
    UPDATE reminders
    SET status = 'TRIGGERED', triggered_message = ?, trigger_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  const insertNotifLog = db.prepare(`
    INSERT INTO notification_logs (reminder_id, user_id, channel, message, is_simulated)
    VALUES (?, ?, ?, ?, 1)
  `);

  const runCheck = db.transaction(() => {
    for (const alert of activeAlerts) {
      if (!alert.crop_id || !alert.target_price) continue;

      let priceRow;
      if (alert.mandi_id) {
        priceRow = db.prepare(`
          SELECT modal_price, source FROM market_prices
          WHERE crop_id = ? AND mandi_id = ? AND grade = 'Grade A'
          ORDER BY datetime(updated_at) DESC LIMIT 1
        `).get(alert.crop_id, alert.mandi_id);
      } else {
        priceRow = db.prepare(`
          SELECT MAX(modal_price) as modal_price, source FROM market_prices
          WHERE crop_id = ? AND grade = 'Grade A'
        `).get(alert.crop_id);
      }

      if (!priceRow || priceRow.modal_price == null) continue;

      const currentPrice = Number(priceRow.modal_price);
      const target = Number(alert.target_price);
      const cond = (alert.condition || 'ABOVE').toUpperCase();
      const hit = cond === 'BELOW' ? currentPrice <= target : currentPrice >= target;

      if (hit) {
        const msg = `Simulated Price Alert: ${alert.crop_name} at ${alert.mandi_name || 'Maharashtra Mandis'} reached ₹${currentPrice}/q (${cond === 'BELOW' ? 'below' : 'above'} target ₹${target}/q) based on ${priceRow.source}.`;
        updateReminder.run(msg, alert.id);

        const channels = [];
        if (alert.sms_enabled) channels.push('SMS (Simulated)');
        if (alert.whatsapp_enabled) channels.push('WhatsApp (Simulated)');
        if (alert.voice_enabled) channels.push('Voice Call (Simulated)');
        if (channels.length === 0) channels.push('In-App Alert');

        for (const ch of channels) {
          insertNotifLog.run(alert.id, alert.user_id, ch, msg);
        }

        triggered.push({
          reminderId: alert.id,
          title: alert.title,
          currentPrice,
          targetPrice: target,
          channels,
          message: msg,
        });
      }
    }
  });

  runCheck();
  return triggered;
}
