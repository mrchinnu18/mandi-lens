import express from 'express';
import db from '../database/db.js';
import { ok, fail, logAudit } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';
import { computeTransportCost, getVillageCoords, haversineKm } from '../services/calculatorService.js';

const router = express.Router();

function getNearestMandiDistance(villageName) {
  const origin = getVillageCoords(villageName);
  const mandis = db.prepare('SELECT latitude, longitude FROM mandis').all();
  if (!mandis.length) return 35;
  let minKm = Infinity;
  for (const m of mandis) {
    const d = haversineKm(origin.latitude, origin.longitude, m.latitude, m.longitude);
    if (d < minKm) minKm = d;
  }
  return minKm === Infinity ? 35 : minKm;
}

function enrichGroup(group) {
  const members = db.prepare(`
    SELECT gm.id, gm.user_id, gm.pledged_quantity, gm.joined_at, u.display_name, u.village
    FROM group_members gm
    JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = ?
    ORDER BY gm.joined_at ASC
  `).all(group.id);

  const distKm = getNearestMandiDistance(group.village);
  const sampleQty = Math.max(10, Number(group.total_quantity || group.target_quantity || 20));
  const soloCost = computeTransportCost(distKm, 'Mini-Truck', sampleQty);
  const sharedCost = computeTransportCost(distKm, 'Shared FPO Truck', sampleQty);
  const savings = Math.max(0, soloCost - sharedCost);
  const savingsPct = soloCost > 0 ? Math.round((savings / soloCost) * 100) : 0;

  const remainingQuantity = Math.max(0, Number((group.target_quantity - group.total_quantity).toFixed(2)));
  const progressPct = group.target_quantity > 0 ? Math.min(100, Math.round((group.total_quantity / group.target_quantity) * 100)) : 0;

  return {
    ...group,
    is_demo: Boolean(group.is_demo),
    allow_overbooking: Boolean(group.allow_overbooking),
    member_count: members.length,
    remaining_quantity: remainingQuantity,
    progress_percentage: progressPct,
    estimated_distance_km: distKm,
    transport_summary: {
      solo_cost: soloCost,
      shared_cost: sharedCost,
      savings,
      savings_percentage: savingsPct,
    },
    members,
  };
}

router.get('/', (req, res) => {
  const { village, cropId, status } = req.query;
  const conditions = [];
  const params = [];

  if (village) {
    conditions.push('LOWER(fg.village) LIKE LOWER(?)');
    params.push(`%${String(village).trim()}%`);
  }
  if (cropId) {
    conditions.push('fg.crop_id = ?');
    params.push(Number(cropId));
  }
  if (status) {
    conditions.push('fg.status = ?');
    params.push(String(status).toUpperCase());
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT fg.*, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as creator_name
    FROM farmer_groups fg
    JOIN crops c ON c.id = fg.crop_id
    JOIN users u ON u.id = fg.creator_id
    ${where}
    ORDER BY CASE WHEN fg.status = 'OPEN' THEN 0 ELSE 1 END, fg.created_at DESC
  `).all(...params);

  const groups = rows.map(enrichGroup);
  return ok(res, { groups }, 'Farmer groups loaded');
});

router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT fg.*, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as creator_name
    FROM farmer_groups fg
    JOIN crops c ON c.id = fg.crop_id
    JOIN users u ON u.id = fg.creator_id
    WHERE fg.id = ?
  `).get(Number(req.params.id));

  if (!row) return fail(res, 'Farmer group not found.', 404);
  return ok(res, { group: enrichGroup(row) }, 'Group details loaded');
});

router.post('/', requireAuth, (req, res) => {
  const { name, village, cropId, targetQuantity, minGrade, description, initialPledge } = req.body || {};

  if (!name || String(name).trim().length < 3) {
    return fail(res, 'Group name must be at least 3 characters.', 400);
  }
  if (!village || String(village).trim().length < 2) {
    return fail(res, 'Please enter a valid village name.', 400);
  }
  const targetQty = Number(targetQuantity);
  if (!Number.isFinite(targetQty) || targetQty < 5 || targetQty > 10000) {
    return fail(res, 'Target quantity must be between 5 and 10,000 quintals.', 400);
  }

  const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(Number(cropId));
  if (!crop) return fail(res, 'Please select a valid crop.', 400);

  const pledgeQty = initialPledge ? Number(initialPledge) : 0;
  if (pledgeQty < 0 || pledgeQty > targetQty) {
    return fail(res, 'Initial pledge cannot exceed target quantity.', 400);
  }

  const validGrades = ['Grade A', 'Grade B', 'Grade C'];
  const safeGrade = validGrades.includes(minGrade) ? minGrade : 'Grade B';

  const createTx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO farmer_groups (name, creator_id, village, crop_id, target_quantity, total_quantity, min_grade, description, allow_overbooking, status, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'OPEN', 0)
    `).run(
      String(name).trim(),
      req.user.id,
      String(village).trim(),
      crop.id,
      targetQty,
      pledgeQty,
      safeGrade,
      description ? String(description).trim() : null
    );

    if (pledgeQty > 0) {
      db.prepare(`
        INSERT INTO group_members (group_id, user_id, pledged_quantity)
        VALUES (?, ?, ?)
      `).run(info.lastInsertRowid, req.user.id, pledgeQty);
    }

    logAudit(db, req.user.id, 'FARMER_GROUP', info.lastInsertRowid, 'CREATE_GROUP', `Created group ${name}`);
    return info.lastInsertRowid;
  });

  const groupId = createTx();
  const row = db.prepare(`
    SELECT fg.*, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as creator_name
    FROM farmer_groups fg
    JOIN crops c ON c.id = fg.crop_id
    JOIN users u ON u.id = fg.creator_id
    WHERE fg.id = ?
  `).get(groupId);

  return ok(res, { group: enrichGroup(row) }, 'Farmer group created successfully', 201);
});

router.post('/:id/join', requireAuth, (req, res) => {
  const groupId = Number(req.params.id);
  const pledgeQty = Number(req.body?.pledgedQuantity);

  if (!Number.isFinite(pledgeQty) || pledgeQty <= 0 || pledgeQty > 5000) {
    return fail(res, 'Please enter a valid pledged quantity greater than 0.', 400);
  }

  try {
    const result = db.transaction(() => {
      const group = db.prepare('SELECT * FROM farmer_groups WHERE id = ?').get(groupId);
      if (!group) throw { status: 404, message: 'Farmer group not found.' };
      if (group.status !== 'OPEN') {
        throw { status: 400, message: 'This group has already published its lot and is closed to new pledges.' };
      }

      const remaining = group.target_quantity - group.total_quantity;
      if (!group.allow_overbooking && pledgeQty > remaining) {
        throw {
          status: 400,
          message: `Only ${remaining} quintals remaining in this group. Please pledge ${remaining} quintals or less.`,
        };
      }

      const existingMember = db.prepare('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?').get(groupId, req.user.id);
      if (existingMember) {
        db.prepare('UPDATE group_members SET pledged_quantity = pledged_quantity + ? WHERE id = ?').run(pledgeQty, existingMember.id);
      } else {
        db.prepare('INSERT INTO group_members (group_id, user_id, pledged_quantity) VALUES (?, ?, ?)').run(
          groupId,
          req.user.id,
          pledgeQty
        );
      }

      db.prepare('UPDATE farmer_groups SET total_quantity = total_quantity + ? WHERE id = ?').run(pledgeQty, groupId);
      logAudit(db, req.user.id, 'FARMER_GROUP', groupId, 'JOIN_GROUP', `Pledged ${pledgeQty}q`);

      return db.prepare(`
        SELECT fg.*, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as creator_name
        FROM farmer_groups fg
        JOIN crops c ON c.id = fg.crop_id
        JOIN users u ON u.id = fg.creator_id
        WHERE fg.id = ?
      `).get(groupId);
    })();

    return ok(res, { group: enrichGroup(result) }, `Joined group with ${pledgeQty} quintals`);
  } catch (err) {
    return fail(res, err.message || 'Could not join farmer group.', err.status || 400);
  }
});

router.get('/:id/members', (req, res) => {
  const group = db.prepare('SELECT * FROM farmer_groups WHERE id = ?').get(Number(req.params.id));
  if (!group) return fail(res, 'Farmer group not found.', 404);

  const members = db.prepare(`
    SELECT gm.*, u.display_name, u.village
    FROM group_members gm
    JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = ?
    ORDER BY gm.joined_at ASC
  `).all(group.id);

  const total = Number(group.total_quantity || 0);
  const enriched = members.map((m) => ({
    ...m,
    share_percentage: total > 0 ? Number(((m.pledged_quantity / total) * 100).toFixed(2)) : 0,
  }));

  return ok(res, { members: enriched, totalQuantity: total }, 'Group members loaded');
});

router.get('/:id/transport-comparison', (req, res) => {
  const group = db.prepare('SELECT * FROM farmer_groups WHERE id = ?').get(Number(req.params.id));
  if (!group) return fail(res, 'Farmer group not found.', 404);

  const qty = Math.max(10, Number(group.total_quantity || group.target_quantity));
  const distKm = getNearestMandiDistance(group.village);

  // Compare average solo cost for a typical 20q individual farmer scaled to group quantity vs shared FPO truck
  const soloPerFarmer = computeTransportCost(distKm, 'Mini-Truck', 20);
  const memberCount = Math.max(1, db.prepare('SELECT COUNT(*) as c FROM group_members WHERE group_id = ?').get(group.id).c);
  const totalSoloAllMembers = soloPerFarmer * memberCount;
  const sharedTotal = computeTransportCost(distKm, 'Shared FPO Truck', qty);
  const estimatedSavings = Math.max(0, totalSoloAllMembers - sharedTotal);
  const savingsPercentage = totalSoloAllMembers > 0 ? Number(((estimatedSavings / totalSoloAllMembers) * 100).toFixed(1)) : 0;

  return ok(
    res,
    {
      groupId: group.id,
      distanceKm: distKm,
      quantity: qty,
      memberCount,
      soloTransportCost: totalSoloAllMembers,
      soloCostPerMember20q: soloPerFarmer,
      sharedFpoTransportCost: sharedTotal,
      estimatedSavings,
      savingsPercentage,
    },
    'Transport comparison calculated'
  );
});

router.get('/:id/payout-split', (req, res) => {
  const group = db.prepare('SELECT * FROM farmer_groups WHERE id = ?').get(Number(req.params.id));
  if (!group) return fail(res, 'Farmer group not found.', 404);

  const members = db.prepare(`
    SELECT gm.*, u.display_name, u.village
    FROM group_members gm
    JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = ?
    ORDER BY gm.pledged_quantity DESC
  `).all(group.id);

  // Check if there is an accepted/highest bid for a lot linked to this group, otherwise use modal reference price
  const lot = db.prepare('SELECT * FROM lots WHERE group_id = ? ORDER BY id DESC LIMIT 1').get(group.id);
  let pricePerQuintal = 0;
  let priceBasis = 'Reference Market Price (Estimate)';

  if (lot) {
    const acceptedBid = db.prepare("SELECT price_per_quintal FROM bids WHERE lot_id = ? AND status = 'ACCEPTED' LIMIT 1").get(lot.id);
    const highestBid = db.prepare("SELECT MAX(price_per_quintal) as max_p FROM bids WHERE lot_id = ? AND status != 'DECLINED'").get(lot.id);
    if (acceptedBid) {
      pricePerQuintal = acceptedBid.price_per_quintal;
      priceBasis = 'Accepted Buyer Bid';
    } else if (highestBid?.max_p) {
      pricePerQuintal = highestBid.max_p;
      priceBasis = 'Current Highest Bid';
    } else if (lot.reference_price) {
      pricePerQuintal = lot.reference_price;
    }
  }

  if (!pricePerQuintal) {
    const mp = db.prepare('SELECT AVG(modal_price) as avg_p FROM market_prices WHERE crop_id = ? AND grade = ?').get(
      group.crop_id,
      group.min_grade || 'Grade A'
    );
    pricePerQuintal = Math.round(mp?.avg_p || 2500);
  }

  const totalQty = members.reduce((sum, m) => sum + Number(m.pledged_quantity), 0);
  let runningPct = 0;

  const split = members.map((m, idx) => {
    let pct;
    if (totalQty <= 0) {
      pct = 0;
    } else if (idx === members.length - 1) {
      pct = Number((100 - runningPct).toFixed(2));
    } else {
      pct = Number(((m.pledged_quantity / totalQty) * 100).toFixed(2));
      runningPct += pct;
    }
    const estimatedPayout = Math.round(m.pledged_quantity * pricePerQuintal);
    return {
      userId: m.user_id,
      displayName: m.display_name,
      village: m.village,
      pledgedQuantity: m.pledged_quantity,
      sharePercentage: pct,
      estimatedPayout,
    };
  });

  return ok(
    res,
    {
      groupId: group.id,
      totalQuantity: totalQty,
      pricePerQuintal,
      priceBasis,
      totalEstimatedValue: Math.round(totalQty * pricePerQuintal),
      payoutSplit: split,
    },
    'Transparent payout split calculated'
  );
});

router.post('/:id/publish-lot', requireAuth, (req, res) => {
  const groupId = Number(req.params.id);

  try {
    const published = db.transaction(() => {
      const group = db.prepare('SELECT * FROM farmer_groups WHERE id = ?').get(groupId);
      if (!group) throw { status: 404, message: 'Farmer group not found.' };
      if (group.status === 'PUBLISHED') {
        throw { status: 400, message: 'This group has already been published to Live Bidding.' };
      }
      if (group.total_quantity <= 0) {
        throw { status: 400, message: 'Cannot publish an empty group. At least one farmer must pledge produce.' };
      }

      // Authorization: creator, member, or FPO_ADMIN can publish
      const isMember = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(groupId, req.user.id);
      if (group.creator_id !== req.user.id && !isMember && req.user.role !== 'FPO_ADMIN') {
        throw { status: 403, message: 'Only a group member or administrator can publish this combined lot.' };
      }

      const refPriceRow = db.prepare(`
        SELECT AVG(modal_price) as avg_price
        FROM market_prices
        WHERE crop_id = ? AND grade = ?
      `).get(group.crop_id, group.min_grade || 'Grade A');

      const referencePrice = Math.round(refPriceRow?.avg_price || 2450);

      const lotInfo = db.prepare(`
        INSERT INTO lots (group_id, farmer_id, warehouse_receipt_id, crop_id, grade, quantity, village, reference_price, status, is_demo)
        VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'OPEN', 0)
      `).run(
        group.id,
        group.creator_id,
        group.crop_id,
        group.min_grade || 'Grade A',
        group.total_quantity,
        group.village,
        referencePrice
      );

      db.prepare("UPDATE farmer_groups SET status = 'PUBLISHED' WHERE id = ?").run(group.id);
      logAudit(db, req.user.id, 'LOT', lotInfo.lastInsertRowid, 'PUBLISH_GROUP_LOT', `Published group ${group.name} (${group.total_quantity}q)`);

      return db.prepare('SELECT * FROM lots WHERE id = ?').get(lotInfo.lastInsertRowid);
    })();

    return ok(res, { lot: published }, 'Combined lot published to Live Bidding', 201);
  } catch (err) {
    return fail(res, err.message || 'Could not publish combined lot.', err.status || 400);
  }
});

export default router;
