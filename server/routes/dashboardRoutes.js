import express from 'express';
import db from '../database/db.js';
import { ok } from '../utils/response.js';
import { calculateNetProfitOptions } from '../services/calculatorService.js';

const router = express.Router();

router.get('/health', (_req, res) => {
  const dbCheck = db.prepare('SELECT 1 as ok').get();
  return ok(res, { status: 'healthy', database: dbCheck?.ok === 1 ? 'connected' : 'error', timestamp: new Date().toISOString() }, 'MandiLens API is healthy');
});

router.get('/dashboard', (req, res) => {
  const village = req.user?.village || req.query.village || 'Niphad';
  const userId = req.user?.id;

  // Recommended Mandi & Best Net Realization for default Onion 20q Grade A Shared FPO Truck
  const onionCalc = calculateNetProfitOptions({
    village,
    cropName: 'Onion',
    grade: 'Grade A',
    quantity: 20,
    transportType: 'Shared FPO Truck',
    sortBy: 'net_realization',
  });

  const marketHighlights = db.prepare(`
    SELECT c.name as crop_name, c.name_hi, c.name_mr,
           m.name as mandi_name, mp.modal_price, mp.source, mp.is_simulated, mp.updated_at
    FROM market_prices mp
    JOIN crops c ON c.id = mp.crop_id
    JOIN mandis m ON m.id = mp.mandi_id
    WHERE mp.grade = 'Grade A'
    AND mp.modal_price = (
      SELECT MAX(mp2.modal_price) FROM market_prices mp2 WHERE mp2.crop_id = mp.crop_id AND mp2.grade = 'Grade A'
    )
    GROUP BY c.id
  `).all();

  const activeGroupsCount = db.prepare("SELECT COUNT(*) as c, COALESCE(SUM(total_quantity), 0) as qty FROM farmer_groups WHERE status = 'OPEN'").get();
  const incomingBidsCount = db.prepare("SELECT COUNT(*) as c FROM bids WHERE status IN ('PENDING', 'NEGOTIATING')").get();
  const openLotsCount = db.prepare("SELECT COUNT(*) as c FROM lots WHERE status = 'OPEN'").get();

  const reminders = userId
    ? db.prepare("SELECT * FROM reminders WHERE user_id = ? AND status IN ('ACTIVE', 'TRIGGERED') ORDER BY created_at DESC LIMIT 4").all(userId)
    : db.prepare("SELECT * FROM reminders WHERE status IN ('ACTIVE', 'TRIGGERED') ORDER BY created_at DESC LIMIT 4").all();

  const storedSummary = userId
    ? db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(quantity), 0) as total_quintals
        FROM warehouse_receipts
        WHERE farmer_id = ? AND status IN ('BOOKED', 'DEPOSITED', 'STORED')
      `).get(userId)
    : db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(quantity), 0) as total_quintals
        FROM warehouse_receipts
        WHERE status IN ('BOOKED', 'DEPOSITED', 'STORED')
      `).get();

  return ok(
    res,
    {
      village,
      recommendedOption: onionCalc.summary.bestNetOption,
      marketHighlights,
      activeGroups: activeGroupsCount,
      incomingBids: incomingBidsCount.c,
      openLots: openLotsCount.c,
      upcomingReminders: reminders,
      storedCropSummary: storedSummary,
    },
    'Dashboard summary loaded'
  );
});

export default router;
