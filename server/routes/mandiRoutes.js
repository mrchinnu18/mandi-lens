import express from 'express';
import db from '../database/db.js';
import { ok, fail } from '../utils/response.js';
import { calculateNetProfitOptions } from '../services/calculatorService.js';

const router = express.Router();

router.get('/crops', (_req, res) => {
  const crops = db.prepare('SELECT * FROM crops ORDER BY id ASC').all();
  return ok(res, { crops }, 'Crops fetched');
});

router.get('/villages', (_req, res) => {
  const villages = db.prepare('SELECT * FROM villages ORDER BY name ASC').all();
  return ok(res, { villages }, 'Maharashtra villages fetched');
});

router.get('/mandis', (_req, res) => {
  const mandis = db.prepare('SELECT * FROM mandis ORDER BY id ASC').all();
  return ok(res, { mandis }, 'Mandis fetched');
});

router.get('/market-prices', (req, res) => {
  const { cropId, mandiId, grade } = req.query;
  const conditions = [];
  const params = [];

  if (cropId) {
    conditions.push('mp.crop_id = ?');
    params.push(Number(cropId));
  }
  if (mandiId) {
    conditions.push('mp.mandi_id = ?');
    params.push(Number(mandiId));
  }
  if (grade) {
    conditions.push('mp.grade = ?');
    params.push(grade);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const prices = db.prepare(`
    SELECT mp.*, m.name as mandi_name, m.district as mandi_district,
           c.name as crop_name, c.name_hi, c.name_mr
    FROM market_prices mp
    JOIN mandis m ON m.id = mp.mandi_id
    JOIN crops c ON c.id = mp.crop_id
    ${where}
    ORDER BY mp.crop_id ASC, mp.modal_price DESC
  `).all(...params);

  return ok(res, { prices }, 'Market prices fetched');
});

router.get('/direct-buyers', (_req, res) => {
  const buyers = db.prepare('SELECT * FROM direct_buyers WHERE active = 1 ORDER BY is_verified DESC, name ASC').all();
  return ok(res, { buyers }, 'Direct buyers fetched');
});

router.post('/calculate-net-profit', (req, res) => {
  const { village, cropId, crop, grade, quantity, transportType, sortBy } = req.body || {};

  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0 || qty > 5000) {
    return fail(res, 'Please enter a valid crop quantity between 1 and 5000 quintals.', 400);
  }

  const validGrades = ['Grade A', 'Grade B', 'Grade C'];
  const selectedGrade = validGrades.includes(grade) ? grade : 'Grade A';

  const validTransport = ['Own Vehicle', 'Mini-Truck', 'Shared FPO Truck'];
  const selectedTransport = validTransport.includes(transportType) ? transportType : 'Mini-Truck';

  const validSorts = ['net_realization', 'distance', 'headline_price'];
  const selectedSort = validSorts.includes(sortBy) ? sortBy : 'net_realization';

  try {
    const calculation = calculateNetProfitOptions({
      village: village || 'Niphad',
      cropId,
      cropName: crop,
      grade: selectedGrade,
      quantity: qty,
      transportType: selectedTransport,
      sortBy: selectedSort,
    });
    return ok(res, calculation, 'Net profit calculated across nearby mandis and direct buyers');
  } catch (err) {
    return fail(res, err.message || 'Unable to calculate net profit.', 400);
  }
});

export default router;
