import express from 'express';
import db from '../database/db.js';
import { ok, fail, logAudit } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';
import { getVillageCoords, haversineKm } from '../services/calculatorService.js';

const router = express.Router();

function getModalPriceForCrop(cropId, grade = 'Grade A') {
  const row = db.prepare(`
    SELECT AVG(modal_price) as avg_price
    FROM market_prices
    WHERE crop_id = ? AND grade = ?
  `).get(cropId, grade);
  return Math.round(row?.avg_price || 2450);
}

router.get('/warehouses', (req, res) => {
  const { location, crop, maxCost, minCapacity, village } = req.query;
  const origin = getVillageCoords(village || 'Niphad');

  let rows = db.prepare('SELECT * FROM warehouses WHERE active = 1 ORDER BY id ASC').all();

  if (location) {
    const q = String(location).trim().toLowerCase();
    rows = rows.filter(
      (w) =>
        (w.village && w.village.toLowerCase().includes(q)) ||
        (w.district && w.district.toLowerCase().includes(q)) ||
        w.name.toLowerCase().includes(q)
    );
  }
  if (crop) {
    const c = String(crop).trim().toLowerCase();
    rows = rows.filter((w) => (w.supported_crops || '').toLowerCase().includes(c));
  }
  if (maxCost) {
    const mc = Number(maxCost);
    if (Number.isFinite(mc)) rows = rows.filter((w) => w.monthly_cost_per_quintal <= mc);
  }
  if (minCapacity) {
    const cap = Number(minCapacity);
    if (Number.isFinite(cap)) rows = rows.filter((w) => w.available_capacity >= cap);
  }

  const enriched = rows.map((w) => ({
    ...w,
    distanceKm: haversineKm(origin.latitude, origin.longitude, w.latitude, w.longitude),
    supported_crops_list: (w.supported_crops || '').split(',').map((s) => s.trim()).filter(Boolean),
    wdra_label:
      w.registration_status === 'VERIFIED'
        ? 'WDRA Verified'
        : 'Demo listing — WDRA verification pending',
  }));

  enriched.sort((a, b) => a.distanceKm - b.distanceKm);
  return ok(res, { warehouses: enriched }, 'Warehouses loaded');
});

router.get('/warehouses/:id', (req, res) => {
  const w = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(Number(req.params.id));
  if (!w) return fail(res, 'Warehouse not found.', 404);
  return ok(res, { warehouse: w }, 'Warehouse details loaded');
});

router.post('/storage/compare', (req, res) => {
  const { cropId, grade, quantity, currentPrice, expectedFuturePrice, storageMonths, monthlyStorageCost } = req.body || {};

  const qty = Number(quantity);
  const currP = Number(currentPrice);
  const futP = Number(expectedFuturePrice);
  const months = Number(storageMonths);
  const costPerMonth = Number(monthlyStorageCost);

  if (!Number.isFinite(qty) || qty <= 0) return fail(res, 'Please enter a valid quantity.', 400);
  if (!Number.isFinite(currP) || currP <= 0) return fail(res, 'Please enter a valid current price.', 400);
  if (!Number.isFinite(futP) || futP <= 0) return fail(res, 'Please enter a valid expected future price.', 400);
  if (![1, 2, 3].includes(months)) return fail(res, 'Storage duration must be 1, 2, or 3 months.', 400);
  if (!Number.isFinite(costPerMonth) || costPerMonth < 0) return fail(res, 'Invalid monthly storage cost.', 400);

  // Option 1: Sell Today
  const grossToday = Math.round(qty * currP);
  const sellingCostsToday = Math.round(qty * 26 + grossToday * 0.02 + 800); // hamali+tolai+2% mandi+local transport estimate
  const netToday = Math.round(grossToday - sellingCostsToday);

  // Option 2: Store & Sell Later
  const grossFuture = Math.round(qty * futP);
  const totalStorageCost = Math.round(qty * costPerMonth * months);
  const sellingCostsFuture = Math.round(qty * 26 + grossFuture * 0.02 + 800);
  const netFuture = Math.round(grossFuture - totalStorageCost - sellingCostsFuture);

  const difference = netFuture - netToday;
  // Break-even future selling price where netFuture == netToday
  // qty * P * 0.98 - totalStorageCost - qty*26 - 800 = netToday
  const breakEvenPrice = Math.ceil((netToday + totalStorageCost + qty * 26 + 800) / (qty * 0.98));

  return ok(
    res,
    {
      cropId,
      grade: grade || 'Grade A',
      quantity: qty,
      storageMonths: months,
      monthlyStorageCost: costPerMonth,
      sellToday: {
        currentPrice: currP,
        grossSaleValue: grossToday,
        estimatedSellingCosts: sellingCostsToday,
        estimatedNetProfit: netToday,
      },
      storeAndWait: {
        expectedFuturePrice: futP,
        futureGrossSaleValue: grossFuture,
        totalStorageCost,
        estimatedFutureSellingCosts: sellingCostsFuture,
        estimatedFutureNetProfit: netFuture,
      },
      difference,
      breakEvenFuturePrice: breakEvenPrice,
      recommendation: difference > 0 ? 'STORE_AND_WAIT_ESTIMATE' : 'SELL_TODAY_ESTIMATE',
    },
    'Storage vs immediate sale comparison calculated'
  );
});

router.get('/warehouse-receipts', (req, res) => {
  const userId = req.user?.id;
  const rows = userId
    ? db.prepare(`
        SELECT wr.*, w.name as warehouse_name, w.village as warehouse_village, w.district as warehouse_district,
               w.storage_type, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as farmer_name
        FROM warehouse_receipts wr
        JOIN warehouses w ON w.id = wr.warehouse_id
        JOIN crops c ON c.id = wr.crop_id
        JOIN users u ON u.id = wr.farmer_id
        WHERE wr.farmer_id = ?
        ORDER BY wr.created_at DESC
      `).all(userId)
    : db.prepare(`
        SELECT wr.*, w.name as warehouse_name, w.village as warehouse_village, w.district as warehouse_district,
               w.storage_type, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as farmer_name
        FROM warehouse_receipts wr
        JOIN warehouses w ON w.id = wr.warehouse_id
        JOIN crops c ON c.id = wr.crop_id
        JOIN users u ON u.id = wr.farmer_id
        ORDER BY wr.created_at DESC
        LIMIT 10
      `).all();

  const enriched = rows.map((r) => {
    const modalPrice = getModalPriceForCrop(r.crop_id, r.grade || 'Grade A');
    const estimatedCropValue = Math.round(r.quantity * modalPrice);
    const estimatedLoanAmount = Math.round(estimatedCropValue * 0.7);
    const availableToList = Math.max(0, Number((r.quantity - (r.listed_quantity || 0)).toFixed(2)));
    return {
      ...r,
      is_demo: Boolean(r.is_demo),
      modal_price_reference: modalPrice,
      estimated_crop_value: estimatedCropValue,
      estimated_ltv: 70,
      estimated_loan_amount: estimatedLoanAmount,
      available_to_list: availableToList,
    };
  });

  return ok(res, { receipts: enriched }, 'Warehouse receipts loaded');
});

router.get('/warehouse-receipts/:id', (req, res) => {
  const r = db.prepare(`
    SELECT wr.*, w.name as warehouse_name, w.village as warehouse_village, w.district as warehouse_district,
           w.storage_type, c.name as crop_name, u.display_name as farmer_name
    FROM warehouse_receipts wr
    JOIN warehouses w ON w.id = wr.warehouse_id
    JOIN crops c ON c.id = wr.crop_id
    JOIN users u ON u.id = wr.farmer_id
    WHERE wr.id = ?
  `).get(Number(req.params.id));

  if (!r) return fail(res, 'Warehouse receipt not found.', 404);
  const modalPrice = getModalPriceForCrop(r.crop_id, r.grade || 'Grade A');
  const estimatedCropValue = Math.round(r.quantity * modalPrice);

  return ok(
    res,
    {
      receipt: {
        ...r,
        modal_price_reference: modalPrice,
        estimated_crop_value: estimatedCropValue,
        estimated_ltv: 70,
        estimated_loan_amount: Math.round(estimatedCropValue * 0.7),
        available_to_list: Math.max(0, Number((r.quantity - (r.listed_quantity || 0)).toFixed(2))),
      },
    },
    'Receipt loaded'
  );
});

router.post('/warehouse-receipts', requireAuth, (req, res) => {
  const { warehouseId, cropId, grade, quantity, months } = req.body || {};
  const qty = Number(quantity);
  const durationMonths = [1, 2, 3].includes(Number(months)) ? Number(months) : 2;

  if (!Number.isFinite(qty) || qty <= 0 || qty > 2000) {
    return fail(res, 'Please enter a valid storage quantity between 1 and 2000 quintals.', 400);
  }

  try {
    const receipt = db.transaction(() => {
      const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ? AND active = 1').get(Number(warehouseId));
      if (!warehouse) throw { status: 404, message: 'Selected warehouse not found.' };

      const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(Number(cropId));
      if (!crop) throw { status: 404, message: 'Selected crop not found.' };

      if (warehouse.available_capacity < qty) {
        throw {
          status: 400,
          message: `Insufficient warehouse capacity. Available: ${warehouse.available_capacity} quintals.`,
        };
      }

      db.prepare('UPDATE warehouses SET available_capacity = available_capacity - ? WHERE id = ?').run(qty, warehouse.id);

      const countRow = db.prepare('SELECT COUNT(*) as c FROM warehouse_receipts').get();
      const receiptCode = `ML-WR-2026-${String(1 + countRow.c).padStart(3, '0')}-${Math.floor(10 + Math.random() * 89)}`;
      const validDays = durationMonths * 30;
      const safeGrade = ['Grade A', 'Grade B', 'Grade C'].includes(grade) ? grade : 'Grade A';

      const info = db.prepare(`
        INSERT INTO warehouse_receipts (
          receipt_id, farmer_id, warehouse_id, crop_id, grade, quantity,
          moisture_status, quality_status, storage_start_date, valid_until,
          storage_cost_per_quintal, status, listed_quantity, is_demo
        )
        VALUES (?, ?, ?, ?, ?, ?, 'Pending Inspection', 'Booked — Awaiting Deposit', date('now'), date('now', ?), ?, 'BOOKED', 0, 0)
      `).run(
        receiptCode,
        req.user.id,
        warehouse.id,
        crop.id,
        safeGrade,
        qty,
        `+${validDays} days`,
        warehouse.monthly_cost_per_quintal
      );

      db.prepare(`
        INSERT INTO reminders (user_id, reminder_type, title, description, crop_id, status)
        VALUES (?, 'WAREHOUSE_EXPIRY', ?, ?, ?, 'ACTIVE')
      `).run(
        req.user.id,
        `Warehouse Receipt ${receiptCode} (${durationMonths} mo)`,
        `Review market prices before ${validDays}-day storage validity ends at ${warehouse.name}.`,
        crop.id
      );

      logAudit(db, req.user.id, 'WAREHOUSE_RECEIPT', info.lastInsertRowid, 'BOOK_STORAGE', `Booked ${qty}q at ${warehouse.name}`);

      return db.prepare(`
        SELECT wr.*, w.name as warehouse_name, w.village as warehouse_village, w.district as warehouse_district,
               w.storage_type, c.name as crop_name, c.name_hi, c.name_mr, u.display_name as farmer_name
        FROM warehouse_receipts wr
        JOIN warehouses w ON w.id = wr.warehouse_id
        JOIN crops c ON c.id = wr.crop_id
        JOIN users u ON u.id = wr.farmer_id
        WHERE wr.id = ?
      `).get(info.lastInsertRowid);
    })();

    const modalPrice = getModalPriceForCrop(receipt.crop_id, receipt.grade);
    const estVal = Math.round(receipt.quantity * modalPrice);

    return ok(
      res,
      {
        receipt: {
          ...receipt,
          modal_price_reference: modalPrice,
          estimated_crop_value: estVal,
          estimated_ltv: 70,
          estimated_loan_amount: Math.round(estVal * 0.7),
          available_to_list: receipt.quantity,
        },
      },
      `Storage booked! Digital Demo Receipt ${receipt.receipt_id} created.`,
      201
    );
  } catch (err) {
    return fail(res, err.message || 'Could not book storage.', err.status || 400);
  }
});

router.post('/warehouse-receipts/:id/confirm-deposit', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const receipt = db.prepare('SELECT * FROM warehouse_receipts WHERE id = ?').get(id);
  if (!receipt) return fail(res, 'Warehouse receipt not found.', 404);
  if (receipt.farmer_id !== req.user.id && req.user.role !== 'FPO_ADMIN') {
    return fail(res, 'Unauthorized to update this receipt.', 403);
  }
  if (!['BOOKED', 'DEPOSITED'].includes(receipt.status)) {
    return fail(res, `Receipt in status ${receipt.status} cannot be deposit-confirmed.`, 400);
  }

  db.prepare(`
    UPDATE warehouse_receipts
    SET status = 'STORED',
        moisture_status = '12.0% (Optimal - Simulated Inspection)',
        quality_status = 'Deposited & Quality Checked (Demo Simulation)'
    WHERE id = ?
  `).run(id);

  logAudit(db, req.user.id, 'WAREHOUSE_RECEIPT', id, 'CONFIRM_DEPOSIT', 'Simulated warehouse deposit confirmation');

  const updated = db.prepare(`
    SELECT wr.*, w.name as warehouse_name, c.name as crop_name
    FROM warehouse_receipts wr
    JOIN warehouses w ON w.id = wr.warehouse_id
    JOIN crops c ON c.id = wr.crop_id
    WHERE wr.id = ?
  `).get(id);

  return ok(res, { receipt: updated }, 'Deposit and quality check confirmed (Demo Warehouse Operator Simulation)');
});

router.get('/warehouse-receipts/:id/loan-estimate', (req, res) => {
  const id = Number(req.params.id);
  const ltv = req.query.ltv ? Number(req.query.ltv) : 70;
  const safeLtv = Number.isFinite(ltv) && ltv >= 30 && ltv <= 80 ? ltv : 70;

  const r = db.prepare('SELECT * FROM warehouse_receipts WHERE id = ?').get(id);
  if (!r) return fail(res, 'Warehouse receipt not found.', 404);

  const modalPrice = getModalPriceForCrop(r.crop_id, r.grade || 'Grade A');
  const estimatedCropValue = Math.round(r.quantity * modalPrice);
  const estimatedLoanAmount = Math.round(estimatedCropValue * (safeLtv / 100));

  return ok(
    res,
    {
      receiptId: r.receipt_id,
      quantity: r.quantity,
      modalPriceReference: modalPrice,
      estimatedCropValue,
      illustrativeLtvPct: safeLtv,
      estimatedLoanAmount,
      disclaimer:
        'Loan eligibility, interest rates, and approval depend on the actual bank or cooperative. This estimate is not a loan offer or approval.',
    },
    'Pledge-loan estimate calculated'
  );
});

router.post('/warehouse-receipts/:id/loan-enquiry', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const ltv = req.body?.ltv ? Number(req.body.ltv) : 70;
  const safeLtv = Number.isFinite(ltv) && ltv >= 30 && ltv <= 80 ? ltv : 70;

  const r = db.prepare('SELECT * FROM warehouse_receipts WHERE id = ?').get(id);
  if (!r) return fail(res, 'Warehouse receipt not found.', 404);
  if (r.farmer_id !== req.user.id && req.user.role !== 'FPO_ADMIN') {
    return fail(res, 'Unauthorized to request loan information for this receipt.', 403);
  }

  const modalPrice = getModalPriceForCrop(r.crop_id, r.grade || 'Grade A');
  const estimatedCropValue = Math.round(r.quantity * modalPrice);
  const estimatedLoanAmount = Math.round(estimatedCropValue * (safeLtv / 100));

  const info = db.prepare(`
    INSERT INTO loan_enquiries (receipt_id, farmer_id, estimated_crop_value, estimated_ltv, estimated_loan_amount, status)
    VALUES (?, ?, ?, ?, ?, 'INFORMATION_REQUESTED')
  `).run(r.id, req.user.id, estimatedCropValue, safeLtv, estimatedLoanAmount);

  logAudit(db, req.user.id, 'LOAN_ENQUIRY', info.lastInsertRowid, 'LOAN_INFO_REQUEST', `Enquiry on ${r.receipt_id}`);

  return ok(
    res,
    {
      enquiryId: info.lastInsertRowid,
      receiptId: r.receipt_id,
      estimatedCropValue,
      estimatedLtv: safeLtv,
      estimatedLoanAmount,
      status: 'INFORMATION_REQUESTED',
    },
    'Loan information enquiry recorded. No banking credentials or Aadhaar collected.',
    201
  );
});

router.post('/warehouse-receipts/:id/list-for-bidding', requireAuth, (req, res) => {
  const id = Number(req.params.id);

  try {
    const createdLot = db.transaction(() => {
      const r = db.prepare(`
        SELECT wr.*, w.village as warehouse_village
        FROM warehouse_receipts wr
        JOIN warehouses w ON w.id = wr.warehouse_id
        WHERE wr.id = ?
      `).get(id);

      if (!r) throw { status: 404, message: 'Warehouse receipt not found.' };
      if (r.farmer_id !== req.user.id && req.user.role !== 'FPO_ADMIN') {
        throw { status: 403, message: 'You can only list your own stored crops.' };
      }
      if (!['DEPOSITED', 'STORED'].includes(r.status)) {
        throw {
          status: 400,
          message: `Receipt status is ${r.status}. Only DEPOSITED or STORED receipts can be listed for bidding.`,
        };
      }

      const availableQty = Number((r.quantity - (r.listed_quantity || 0)).toFixed(2));
      if (availableQty <= 0) {
        throw { status: 400, message: 'This stored receipt quantity has already been listed for bidding.' };
      }

      const referencePrice = getModalPriceForCrop(r.crop_id, r.grade || 'Grade A');

      const lotInfo = db.prepare(`
        INSERT INTO lots (group_id, farmer_id, warehouse_receipt_id, crop_id, grade, quantity, village, reference_price, status, is_demo)
        VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, 'OPEN', 0)
      `).run(
        r.farmer_id,
        r.id,
        r.crop_id,
        r.grade || 'Grade A',
        availableQty,
        r.warehouse_village || req.user.village || 'Lasalgaon',
        referencePrice
      );

      db.prepare('UPDATE warehouse_receipts SET listed_quantity = quantity WHERE id = ?').run(r.id);
      logAudit(db, req.user.id, 'LOT', lotInfo.lastInsertRowid, 'LIST_FROM_WAREHOUSE', `Listed ${availableQty}q from receipt ${r.receipt_id}`);

      return db.prepare(`
        SELECT l.*, c.name as crop_name, wr.receipt_id as warehouse_receipt_code
        FROM lots l
        JOIN crops c ON c.id = l.crop_id
        JOIN warehouse_receipts wr ON wr.id = l.warehouse_receipt_id
        WHERE l.id = ?
      `).get(lotInfo.lastInsertRowid);
    })();

    return ok(res, { lot: createdLot }, 'Stored crop listed for Live Bidding!', 201);
  } catch (err) {
    return fail(res, err.message || 'Could not list stored crop.', err.status || 400);
  }
});

export default router;
