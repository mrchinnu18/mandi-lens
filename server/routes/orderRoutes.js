import express from 'express';
import db from '../database/db.js';
import { ok, fail, logAudit } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const STAGE_SEQUENCE = ['LOT_PLEDGED', 'GRADED_WEIGHED', 'TRUCK_DISPATCHED', 'PAYMENT_CONFIRMED'];

function enrichOrder(order) {
  const stages = db.prepare(`
    SELECT * FROM order_stages WHERE order_id = ? ORDER BY id ASC
  `).all(order.id);
  const weighingSlip = db.prepare(`
    SELECT * FROM weighing_slips WHERE order_id = ?
  `).get(order.id);

  return {
    ...order,
    is_demo: Boolean(order.is_demo),
    stages,
    weighing_slip: weighingSlip || null,
  };
}

function canManageOrder(user, order) {
  if (!user || !order) return false;
  if (user.role === 'FPO_ADMIN') return true;
  if (order.farmer_id === user.id) return true;
  const lot = db.prepare('SELECT group_id FROM lots WHERE id = ?').get(order.lot_id);
  if (lot?.group_id) {
    const isMember = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(lot.group_id, user.id);
    if (isMember) return true;
  }
  return false;
}

router.get('/', (_req, res) => {
  const rows = db.prepare(`
    SELECT o.*,
           c.name as crop_name, c.name_hi, c.name_mr,
           db_b.name as buyer_name, db_b.is_verified as buyer_verified,
           u.display_name as farmer_name,
           l.grade, l.village
    FROM orders o
    JOIN crops c ON c.id = o.crop_id
    JOIN direct_buyers db_b ON db_b.id = o.buyer_id
    LEFT JOIN users u ON u.id = o.farmer_id
    LEFT JOIN lots l ON l.id = o.lot_id
    ORDER BY o.created_at DESC
  `).all();

  return ok(res, { orders: rows.map(enrichOrder) }, 'Orders loaded');
});

router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT o.*,
           c.name as crop_name, c.name_hi, c.name_mr,
           db_b.name as buyer_name, db_b.is_verified as buyer_verified,
           u.display_name as farmer_name,
           l.grade, l.village
    FROM orders o
    JOIN crops c ON c.id = o.crop_id
    JOIN direct_buyers db_b ON db_b.id = o.buyer_id
    LEFT JOIN users u ON u.id = o.farmer_id
    LEFT JOIN lots l ON l.id = o.lot_id
    WHERE o.id = ?
  `).get(Number(req.params.id));

  if (!row) return fail(res, 'Order not found.', 404);
  return ok(res, { order: enrichOrder(row) }, 'Order details loaded');
});

router.get('/:id/timeline', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(req.params.id));
  if (!order) return fail(res, 'Order not found.', 404);

  const stages = db.prepare('SELECT * FROM order_stages WHERE order_id = ? ORDER BY id ASC').all(order.id);
  return ok(res, { status: order.status, stages }, 'Order timeline loaded');
});

router.get('/:id/weighing-slip', (req, res) => {
  const slip = db.prepare(`
    SELECT ws.*, o.order_reference, o.agreed_price, c.name as crop_name
    FROM weighing_slips ws
    JOIN orders o ON o.id = ws.order_id
    JOIN crops c ON c.id = o.crop_id
    WHERE ws.order_id = ?
  `).get(Number(req.params.id));

  if (!slip) return fail(res, 'Weighing slip has not been generated for this order yet.', 404);
  return ok(res, { weighingSlip: slip }, 'Weighing slip loaded');
});

router.post('/:id/weighing-slip', requireAuth, (req, res) => {
  const orderId = Number(req.params.id);
  const { actualQuantity, grade } = req.body || {};

  const order = db.prepare('SELECT o.*, l.grade as lot_grade FROM orders o LEFT JOIN lots l ON l.id = o.lot_id WHERE o.id = ?').get(orderId);
  if (!order) return fail(res, 'Order not found.', 404);
  if (!canManageOrder(req.user, order)) return fail(res, 'Unauthorized to update weighing slip.', 403);

  const actualQty = Number(actualQuantity || order.quantity);
  if (!Number.isFinite(actualQty) || actualQty <= 0) {
    return fail(res, 'Invalid weighed quantity.', 400);
  }

  const finalGrade = ['Grade A', 'Grade B', 'Grade C'].includes(grade) ? grade : order.lot_grade || 'Grade A';
  const finalAmount = Math.round(actualQty * order.agreed_price);

  const existing = db.prepare('SELECT id FROM weighing_slips WHERE order_id = ?').get(orderId);
  if (existing) {
    db.prepare(`
      UPDATE weighing_slips SET actual_quantity = ?, grade = ?, final_amount = ? WHERE order_id = ?
    `).run(actualQty, finalGrade, finalAmount, orderId);
  } else {
    db.prepare(`
      INSERT INTO weighing_slips (order_id, initial_quantity, actual_quantity, grade, final_amount)
      VALUES (?, ?, ?, ?, ?)
    `).run(orderId, order.quantity, actualQty, finalGrade, finalAmount);
  }

  const slip = db.prepare('SELECT * FROM weighing_slips WHERE order_id = ?').get(orderId);
  return ok(res, { weighingSlip: slip }, 'Digital weighing slip saved');
});

router.post('/:id/advance-stage', requireAuth, (req, res) => {
  const orderId = Number(req.params.id);
  const { actualQuantity, note } = req.body || {};

  try {
    const updatedOrder = db.transaction(() => {
      const order = db.prepare(`
        SELECT o.*, l.grade as lot_grade, l.reference_price
        FROM orders o
        LEFT JOIN lots l ON l.id = o.lot_id
        WHERE o.id = ?
      `).get(orderId);
      if (!order) throw { status: 404, message: 'Order not found.' };
      if (!canManageOrder(req.user, order)) {
        throw { status: 403, message: 'You are not authorized to advance stages for this order.' };
      }

      const currentIdx = STAGE_SEQUENCE.indexOf(order.status);
      if (currentIdx === -1 || currentIdx >= STAGE_SEQUENCE.length - 1) {
        throw { status: 400, message: 'Order has already completed all transaction stages.' };
      }

      const nextStage = STAGE_SEQUENCE[currentIdx + 1];
      let details = note ? String(note).trim() : '';

      if (nextStage === 'GRADED_WEIGHED') {
        const weighedQty = actualQuantity ? Number(actualQuantity) : Number((order.quantity * 0.99).toFixed(2));
        const finalAmt = Math.round(weighedQty * order.agreed_price);
        const existingSlip = db.prepare('SELECT id FROM weighing_slips WHERE order_id = ?').get(order.id);
        if (!existingSlip) {
          db.prepare(`
            INSERT INTO weighing_slips (order_id, initial_quantity, actual_quantity, grade, final_amount)
            VALUES (?, ?, ?, ?, ?)
          `).run(order.id, order.quantity, weighedQty, order.lot_grade || 'Grade A', finalAmt);
        }
        db.prepare('UPDATE orders SET total_amount = ?, status = ? WHERE id = ?').run(finalAmt, nextStage, order.id);
        details = details || `Graded as ${order.lot_grade || 'Grade A'} and weighed at ${weighedQty}q (Demo). Digital weighing slip generated.`;
      } else if (nextStage === 'TRUCK_DISPATCHED') {
        db.prepare("UPDATE orders SET status = ?, dispatched_at = CURRENT_TIMESTAMP WHERE id = ?").run(nextStage, order.id);
        details = details || 'Pickup vehicle dispatched from collection center (Demo Simulation).';
      } else if (nextStage === 'PAYMENT_CONFIRMED') {
        db.prepare(`
          UPDATE orders
          SET status = ?, payment_status = 'PAID_SIMULATED', payment_confirmed_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(nextStage, order.id);

        details = details || 'Payment confirmed via Simulated Bank Settlement (Demo — not a real bank transfer).';

        // Ensure market_transactions benchmark exists for dynamic Impact KPIs
        const existingTx = db.prepare('SELECT id FROM market_transactions WHERE order_id = ?').get(order.id);
        if (!existingTx) {
          const slip = db.prepare('SELECT actual_quantity FROM weighing_slips WHERE order_id = ?').get(order.id);
          const matchedQty = slip ? slip.actual_quantity : order.quantity;
          // Solo benchmark assumes typical solo transport & adat deduction (~91% of reference price)
          const soloBenchmark = Math.round((order.reference_price || order.agreed_price * 0.96) * 0.91);
          const actualNet = Math.round(order.agreed_price * 0.985);
          db.prepare(`
            INSERT INTO market_transactions (order_id, solo_benchmark_price, actual_net_price, pledged_quantity, matched_quantity, spoilage_deadline, is_demo)
            VALUES (?, ?, ?, ?, ?, datetime('now', '+5 days'), 1)
          `).run(order.id, soloBenchmark, actualNet, order.quantity, matchedQty);
        }

        if (order.farmer_id) {
          db.prepare(`
            INSERT INTO reminders (user_id, reminder_type, title, description, crop_id, status)
            VALUES (?, 'PAYMENT_CONFIRMATION', ?, ?, ?, 'TRIGGERED')
          `).run(
            order.farmer_id,
            `Simulated Payment Confirmed for ${order.order_reference}`,
            `₹${order.total_amount.toLocaleString('en-IN')} marked paid in demo simulation.`,
            order.crop_id
          );
        }
      }

      db.prepare(`
        INSERT INTO order_stages (order_id, stage, completed_at, details)
        VALUES (?, ?, CURRENT_TIMESTAMP, ?)
      `).run(order.id, nextStage, details);

      logAudit(db, req.user.id, 'ORDER', order.id, 'ADVANCE_STAGE', `Advanced order ${order.order_reference} to ${nextStage}`);

      return db.prepare(`
        SELECT o.*, c.name as crop_name, c.name_hi, c.name_mr, db_b.name as buyer_name, db_b.is_verified as buyer_verified,
               u.display_name as farmer_name, l.grade, l.village
        FROM orders o
        JOIN crops c ON c.id = o.crop_id
        JOIN direct_buyers db_b ON db_b.id = o.buyer_id
        LEFT JOIN users u ON u.id = o.farmer_id
        LEFT JOIN lots l ON l.id = o.lot_id
        WHERE o.id = ?
      `).get(order.id);
    })();

    return ok(res, { order: enrichOrder(updatedOrder) }, `Order advanced to ${updatedOrder.status}`);
  } catch (err) {
    return fail(res, err.message || 'Could not advance order stage.', err.status || 400);
  }
});

export default router;
