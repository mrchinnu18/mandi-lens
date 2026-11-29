import express from 'express';
import { ok } from '../utils/response.js';
import { calculateImpactMetrics } from '../services/impactService.js';

const router = express.Router();

router.get('/', (req, res) => {
  const { startDate, endDate } = req.query;
  const metrics = calculateImpactMetrics({ startDate, endDate });
  return ok(res, metrics, 'Dynamic impact metrics calculated from database');
});

export default router;
