import express from 'express';
import db from '../database/db.js';
import { ok, fail, logAudit } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';
import { subscribeLot, broadcastLotEvent } from '../services/sseService.js';

const router = express.Router();

function enrichLot(lot) {
  const bids = db.prepare(`
    SELECT b.*, db_b.name as buyer_name, db_b.district as buyer_district, db_b.is_verified as buyer_verified, db_b.payment_terms
    FROM bids b
    JOIN direct_buyers db_b ON db_b.id = b.buyer_id
    WHERE b.lot_id = ?
    ORDER BY b.price_per_quintal DESC, b.created_at DESC
  `).all(lot.id);

  const enrichedBids = bids.map((bid) => {
    const counterOffers = db.prepare(`
      SELECT co.*, u.display_name as farmer_name
      FROM counter_offers co
      JOIN users u ON u.id = co.farmer_id
      WHERE co.bid_id = ?
      ORDER BY co.created_at DESC
    `).all(bid.id);

    return {
      ...bid,
      pickup_included: Boolean(bid.pickup_included),
      buyer_verified: Boolean(bid.buyer_verified),
      is_demo: Boolean(bid.is_demo),
      total_bid_value: Math.round(bid.price_per_quintal * lot.quantity),
      counter_offers: counterOffers,
    };
  });

  const activeBids = enrichedBids.filter((b) => b.status !== 'DECLINED' && b.status !== 'REJECTED');
  const highestBid = activeBids.length ? Math.max(...activeBids.map((b) => b.price_per_quintal)) : null;

  return {
    ...lot,
    is_demo: Boolean(lot.is_demo),
    bid_count: enrichedBids.length,
    active_bid_count: activeBids.length,
    highest_bid: highestBid,
    bids: enrichedBids,
  };
}

function canManageLot(user, lot) {
  if (!user || !lot) return false;
  if (user.role === 'FPO_ADMIN') return true;
  if (lot.farmer_id === user.id) return true;
  if (lot.group_id) {
    const group = db.prepare('SELECT creator_id FROM farmer_groups WHERE id = ?').get(lot.group_id);
    if (group && group.creator_id === user.id) return true;
    const isMember = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(lot.group_id, user.id);
    if (isMember) return true;
  }
  return false;
}

router.get('/lots', (req, res) => {
  const { status, cropId } = req.query;
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('l.status = ?');
    params.push(String(status).toUpperCase());
  }
  if (cropId) {
    conditions.push('l.crop_id = ?');
    params.push(Number(cropId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT l.*,
           c.name as crop_name, c.name_hi, c.name_mr,
           u.display_name as farmer_name,
           fg.name as group_name,
           wr.receipt_id as warehouse_receipt_code
    FROM lots l
    JOIN crops c ON c.id = l.crop_id
    LEFT JOIN users u ON u.id = l.farmer_id
    LEFT JOIN farmer_groups fg ON fg.id = l.group_id
    LEFT JOIN warehouse_receipts wr ON wr.id = l.warehouse_receipt_id
    ${where}
    ORDER BY CASE WHEN l.status = 'OPEN' THEN 0 ELSE 1 END, l.created_at DESC
  `).all(...params);

  const lots = rows.map(enrichLot);
  return ok(res, { lots }, 'Lots loaded');
});

router.get('/lots/:id', (req, res) => {
  const row = db.prepare(`
    SELECT l.*,
           c.name as crop_name, c.name_hi, c.name_mr,
           u.display_name as farmer_name,
           fg.name as group_name,
           wr.receipt_id as warehouse_receipt_code
    FROM lots l
    JOIN crops c ON c.id = l.crop_id
    LEFT JOIN users u ON u.id = l.farmer_id
    LEFT JOIN farmer_groups fg ON fg.id = l.group_id
    LEFT JOIN warehouse_receipts wr ON wr.id = l.warehouse_receipt_id
    WHERE l.id = ?
  `).get(Number(req.params.id));

  if (!row) return fail(res, 'Lot not found.', 404);
  return ok(res, { lot: enrichLot(row) }, 'Lot loaded');
});

router.post('/lots', requireAuth, (req, res) => {
  const { cropId, grade, quantity, village } = req.body || {};
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0 || qty > 5000) {
    return fail(res, 'Quantity must be between 1 and 5000 quintals.', 400);
  }
  const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(Number(cropId));
  if (!crop) return fail(res, 'Please choose a valid crop.', 400);

  const safeGrade = ['Grade A', 'Grade B', 'Grade C'].includes(grade) ? grade : 'Grade A';
  const refRow = db.prepare('SELECT AVG(modal_price) as avg_p FROM market_prices WHERE crop_id = ? AND grade = ?').get(crop.id, safeGrade);
  const refPrice = Math.round(refRow?.avg_p || 2500);

  const info = db.prepare(`
    INSERT INTO lots (group_id, farmer_id, warehouse_receipt_id, crop_id, grade, quantity, village, reference_price, status, is_demo)
    VALUES (NULL, ?, NULL, ?, ?, ?, ?, ?, 'OPEN', 0)
  `).run(req.user.id, crop.id, safeGrade, qty, village || req.user.village || 'Niphad', refPrice);

  logAudit(db, req.user.id, 'LOT', info.lastInsertRowid, 'CREATE_LOT', `Listed ${qty}q ${crop.name}`);
  const row = db.prepare(`
    SELECT l.*, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as farmer_name, NULL as group_name
    FROM lots l
    JOIN crops c ON c.id = l.crop_id
    LEFT JOIN users u ON u.id = l.farmer_id
    WHERE l.id = ?
  `).get(info.lastInsertRowid);

  return ok(res, { lot: enrichLot(row) }, 'Lot created for live bidding', 201);
});

router.get('/lots/:id/bids', (req, res) => {
  const lot = db.prepare('SELECT * FROM lots WHERE id = ?').get(Number(req.params.id));
  if (!lot) return fail(res, 'Lot not found.', 404);
  return ok(res, { bids: enrichLot(lot).bids }, 'Bids loaded');
});

router.post('/lots/:id/bids', (req, res) => {
  const lotId = Number(req.params.id);
  const { buyerId, pricePerQuintal, pickupIncluded, paymentTimeline, isDemo } = req.body || {};

  const price = Number(pricePerQuintal);
  if (!Number.isFinite(price) || price <= 100 || price > 100000) {
    return fail(res, 'Please provide a valid bid price per quintal.', 400);
  }

  const lot = db.prepare('SELECT * FROM lots WHERE id = ?').get(lotId);
  if (!lot) return fail(res, 'Lot not found.', 404);
  if (lot.status !== 'OPEN') {
    return fail(res, 'This lot is no longer accepting new bids.', 400);
  }

  let buyer;
  if (buyerId) {
    buyer = db.prepare('SELECT * FROM direct_buyers WHERE id = ? AND active = 1').get(Number(buyerId));
  } else {
    buyer = db.prepare('SELECT * FROM direct_buyers WHERE active = 1 ORDER BY is_verified DESC LIMIT 1').get();
  }
  if (!buyer) return fail(res, 'Selected buyer not found.', 404);

  const info = db.prepare(`
    INSERT INTO bids (lot_id, buyer_id, price_per_quintal, pickup_included, payment_timeline, status, is_demo)
    VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
  `).run(
    lotId,
    buyer.id,
    price,
    pickupIncluded ? 1 : 0,
    paymentTimeline || buyer.payment_terms || 'Within 48 hours',
    isDemo === false ? 0 : 1
  );

  const newBid = db.prepare(`
    SELECT b.*, db_b.name as buyer_name, db_b.is_verified as buyer_verified
    FROM bids b JOIN direct_buyers db_b ON db_b.id = b.buyer_id
    WHERE b.id = ?
  `).get(info.lastInsertRowid);

  // Create reminder/alert for farmer if lot has owner
  if (lot.farmer_id) {
    db.prepare(`
      INSERT INTO reminders (user_id, reminder_type, title, description, crop_id, status)
      VALUES (?, 'NEW_BUYER_BID', ?, ?, ?, 'TRIGGERED')
    `).run(
      lot.farmer_id,
      `New buyer bid ₹${price}/q on Lot #${lot.id}`,
      `${buyer.name} offered ₹${price}/quintal for ${lot.quantity}q.`,
      lot.crop_id
    );
  }

  broadcastLotEvent(lotId, 'bid_update', { action: 'NEW_BID', lotId, bid: newBid });
  return ok(res, { bid: newBid }, 'Buyer bid submitted', 201);
});

router.post('/bids/:id/accept', requireAuth, (req, res) => {
  const bidId = Number(req.params.id);

  try {
    const result = db.transaction(() => {
      const bid = db.prepare('SELECT * FROM bids WHERE id = ?').get(bidId);
      if (!bid) throw { status: 404, message: 'Bid not found.' };

      const lot = db.prepare('SELECT * FROM lots WHERE id = ?').get(bid.lot_id);
      if (!lot) throw { status: 404, message: 'Associated lot not found.' };

      if (!canManageLot(req.user, lot)) {
        throw { status: 403, message: 'You are not authorized to accept bids on someone else’s lot.' };
      }
      if (lot.status !== 'OPEN') {
        throw { status: 400, message: 'This lot already has an accepted bid or is closed.' };
      }
      if (!['PENDING', 'NEGOTIATING'].includes(bid.status)) {
        throw { status: 400, message: `Bid cannot be accepted in status ${bid.status}.` };
      }

      // Accept selected bid & close competing bids
      db.prepare("UPDATE bids SET status = 'ACCEPTED' WHERE id = ?").run(bid.id);
      db.prepare("UPDATE bids SET status = 'REJECTED' WHERE lot_id = ? AND id != ? AND status IN ('PENDING', 'NEGOTIATING')").run(
        lot.id,
        bid.id
      );
      db.prepare("UPDATE lots SET status = 'SOLD' WHERE id = ?").run(lot.id);

      // Update warehouse receipt status if lot originated from storage
      if (lot.warehouse_receipt_id) {
        db.prepare("UPDATE warehouse_receipts SET status = 'RELEASED' WHERE id = ?").run(lot.warehouse_receipt_id);
      }

      // Generate unique order reference
      const countRow = db.prepare('SELECT COUNT(*) as c FROM orders').get();
      const orderRef = `ML-ORD-2026-${String(101 + countRow.c).padStart(3, '0')}-${Math.floor(10 + Math.random() * 89)}`;
      const totalAmount = Math.round(bid.price_per_quintal * lot.quantity);

      const orderInfo = db.prepare(`
        INSERT INTO orders (
          order_reference, lot_id, accepted_bid_id, farmer_id, buyer_id, crop_id,
          agreed_price, quantity, total_amount, status, payment_status,
          expected_pickup_date, is_demo
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'LOT_PLEDGED', 'PENDING', date('now', '+2 days'), ?)
      `).run(
        orderRef,
        lot.id,
        bid.id,
        lot.farmer_id || req.user.id,
        bid.buyer_id,
        lot.crop_id,
        bid.price_per_quintal,
        lot.quantity,
        totalAmount,
        bid.is_demo ? 1 : 0
      );

      db.prepare(`
        INSERT INTO order_stages (order_id, stage, completed_at, details)
        VALUES (?, 'LOT_PLEDGED', CURRENT_TIMESTAMP, ?)
      `).run(orderInfo.lastInsertRowid, `Accepted bid #${bid.id} at ₹${bid.price_per_quintal}/q for ${lot.quantity}q.`);

      // Notify farmer
      db.prepare(`
        INSERT INTO reminders (user_id, reminder_type, title, description, crop_id, status)
        VALUES (?, 'TRUCK_DISPATCH', ?, ?, ?, 'ACTIVE')
      `).run(
        lot.farmer_id || req.user.id,
        `Order ${orderRef} ready for grading & pickup`,
        `Bid accepted at ₹${bid.price_per_quintal}/q. Track progress in Trade Tracker.`,
        lot.crop_id
      );

      logAudit(db, req.user.id, 'BID', bid.id, 'ACCEPT_BID', `Accepted bid ${bid.id}, created order ${orderRef}`);

      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderInfo.lastInsertRowid);
      return { order, lotId: lot.id, bidId: bid.id };
    })();

    broadcastLotEvent(result.lotId, 'bid_update', {
      action: 'BID_ACCEPTED',
      lotId: result.lotId,
      bidId: result.bidId,
      order: result.order,
    });

    return ok(res, result, `Bid accepted! Order ${result.order.order_reference} created in Trade Tracker.`);
  } catch (err) {
    return fail(res, err.message || 'Could not accept bid.', err.status || 400);
  }
});

router.post('/bids/:id/counter-offer', requireAuth, (req, res) => {
  const bidId = Number(req.params.id);
  const { proposedPrice, note } = req.body || {};
  const price = Number(proposedPrice);

  if (!Number.isFinite(price) || price <= 100 || price > 100000) {
    return fail(res, 'Please enter a valid proposed price per quintal.', 400);
  }

  try {
    const result = db.transaction(() => {
      const bid = db.prepare('SELECT * FROM bids WHERE id = ?').get(bidId);
      if (!bid) throw { status: 404, message: 'Bid not found.' };
      const lot = db.prepare('SELECT * FROM lots WHERE id = ?').get(bid.lot_id);
      if (!lot || lot.status !== 'OPEN') {
        throw { status: 400, message: 'Counter-offers are only allowed on open lots.' };
      }
      if (!canManageLot(req.user, lot)) {
        throw { status: 403, message: 'You are not authorized to negotiate bids on this lot.' };
      }
      if (!['PENDING', 'NEGOTIATING'].includes(bid.status)) {
        throw { status: 400, message: 'Cannot send a counter-offer on a closed or declined bid.' };
      }

      const coInfo = db.prepare(`
        INSERT INTO counter_offers (bid_id, farmer_id, proposed_price, note, status)
        VALUES (?, ?, ?, ?, 'PENDING')
      `).run(bid.id, req.user.id, price, note ? String(note).trim() : null);

      db.prepare("UPDATE bids SET status = 'NEGOTIATING' WHERE id = ?").run(bid.id);
      logAudit(db, req.user.id, 'BID', bid.id, 'COUNTER_OFFER', `Proposed ₹${price}/q`);

      const counterOffer = db.prepare('SELECT * FROM counter_offers WHERE id = ?').get(coInfo.lastInsertRowid);
      return { counterOffer, lotId: lot.id, bidId: bid.id };
    })();

    broadcastLotEvent(result.lotId, 'bid_update', {
      action: 'COUNTER_OFFER',
      lotId: result.lotId,
      bidId: result.bidId,
      counterOffer: result.counterOffer,
    });

    return ok(res, result, `Counter-offer of ₹${price}/q sent to buyer`, 201);
  } catch (err) {
    return fail(res, err.message || 'Could not send counter-offer.', err.status || 400);
  }
});

router.post('/bids/:id/decline', requireAuth, (req, res) => {
  const bidId = Number(req.params.id);

  try {
    const result = db.transaction(() => {
      const bid = db.prepare('SELECT * FROM bids WHERE id = ?').get(bidId);
      if (!bid) throw { status: 404, message: 'Bid not found.' };
      const lot = db.prepare('SELECT * FROM lots WHERE id = ?').get(bid.lot_id);
      if (!canManageLot(req.user, lot)) {
        throw { status: 403, message: 'You are not authorized to decline bids on this lot.' };
      }
      if (!['PENDING', 'NEGOTIATING'].includes(bid.status)) {
        throw { status: 400, message: 'Bid is already closed.' };
      }

      db.prepare("UPDATE bids SET status = 'DECLINED' WHERE id = ?").run(bid.id);
      logAudit(db, req.user.id, 'BID', bid.id, 'DECLINE_BID', 'Declined buyer bid');
      return { bidId: bid.id, lotId: lot.id };
    })();

    broadcastLotEvent(result.lotId, 'bid_update', {
      action: 'BID_DECLINED',
      lotId: result.lotId,
      bidId: result.bidId,
    });

    return ok(res, result, 'Bid declined');
  } catch (err) {
    return fail(res, err.message || 'Could not decline bid.', err.status || 400);
  }
});

router.get('/lots/:id/events', (req, res) => {
  const lotId = Number(req.params.id);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ lotId, timestamp: new Date().toISOString() })}\n\n`);

  const unsubscribe = subscribeLot(lotId, res);
  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

export default router;
