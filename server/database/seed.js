import db from './db.js';

export function seedDatabase() {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (existingUsers.count > 0) {
    return { seeded: false, message: 'Database already contains data; skipping seed.' };
  }

  const runSeed = db.transaction(() => {
    // 1. Seed Crops
    const insertCrop = db.prepare(`
      INSERT INTO crops (name, name_hi, name_mr, category)
      VALUES (?, ?, ?, ?)
    `);
    const cropsData = [
      ['Onion', 'प्याज', 'कांदा', 'Vegetable'],
      ['Tomato', 'टमाटर', 'टोमॅटो', 'Vegetable'],
      ['Soybean', 'सोयाबीन', 'सोयाबीन', 'Oilseed'],
      ['Wheat', 'गेहूं', 'गहू', 'Grain'],
    ];
    const cropIds = {};
    for (const [name, hi, mr, cat] of cropsData) {
      const info = insertCrop.run(name, hi, mr, cat);
      cropIds[name] = info.lastInsertRowid;
    }

    // 2. Seed Villages (Maharashtra)
    const insertVillage = db.prepare(`
      INSERT INTO villages (name, district, latitude, longitude)
      VALUES (?, ?, ?, ?)
    `);
    const villagesData = [
      ['Niphad', 'Nashik', 20.0752, 74.1045],
      ['Pimpalgaon Baswant', 'Nashik', 20.1684, 73.9912],
      ['Yeola', 'Nashik', 20.0428, 74.4892],
      ['Shirur', 'Pune', 18.8276, 74.3752],
      ['Junnar', 'Pune', 19.2089, 73.8744],
      ['Baramati', 'Pune', 18.1516, 74.5764],
      ['Daund', 'Pune', 18.4651, 74.5789],
      ['Indapur', 'Pune', 18.1132, 75.0258],
      ['Rahuri', 'Ahmednagar', 19.3928, 74.6488],
      ['Shrirampur', 'Ahmednagar', 19.6195, 74.6584],
      ['Sangamner', 'Ahmednagar', 19.5678, 74.2115],
      ['Pune', 'Pune', 18.5204, 73.8567],
      ['Lasalgaon', 'Nashik', 20.1463, 74.2286],
      ['Ahmednagar', 'Ahmednagar', 19.0948, 74.7480],
    ];
    for (const v of villagesData) {
      insertVillage.run(...v);
    }

    // 3. Seed Mandis
    const insertMandi = db.prepare(`
      INSERT INTO mandis (name, village, district, state, latitude, longitude, market_type)
      VALUES (?, ?, ?, 'Maharashtra', ?, ?, 'APMC')
    `);
    const mandisData = [
      ['Pune Market Yard', 'Gultekdi', 'Pune', 18.4876, 73.8691],
      ['Lasalgaon', 'Lasalgaon', 'Nashik', 20.1463, 74.2286],
      ['Baramati', 'Baramati', 'Pune', 18.1516, 74.5764],
      ['Ahmednagar', 'Market Yard', 'Ahmednagar', 19.0948, 74.7480],
    ];
    const mandiIds = {};
    for (const [name, village, district, lat, lng] of mandisData) {
      const info = insertMandi.run(name, village, district, lat, lng);
      mandiIds[name] = info.lastInsertRowid;
    }

    // 4. Seed Market Prices (Illustrative Demo Market Data)
    const insertPrice = db.prepare(`
      INSERT INTO market_prices (mandi_id, crop_id, grade, min_price, max_price, modal_price, source, is_simulated, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'Illustrative Demo Market Data', 1, datetime('now', '-2 hours'))
    `);

    const basePrices = {
      Onion: {
        Lasalgaon: 2450,
        'Pune Market Yard': 2600,
        Baramati: 2350,
        Ahmednagar: 2400,
      },
      Tomato: {
        Lasalgaon: 1850,
        'Pune Market Yard': 2100,
        Baramati: 1980,
        Ahmednagar: 1820,
      },
      Soybean: {
        Lasalgaon: 4520,
        'Pune Market Yard': 4680,
        Baramati: 4590,
        Ahmednagar: 4620,
      },
      Wheat: {
        Lasalgaon: 2780,
        'Pune Market Yard': 2940,
        Baramati: 2860,
        Ahmednagar: 2820,
      },
    };

    const gradeMultipliers = {
      'Grade A': 1.0,
      'Grade B': 0.88,
      'Grade C': 0.72,
    };

    for (const [cropName, mandiMap] of Object.entries(basePrices)) {
      for (const [mandiName, baseModal] of Object.entries(mandiMap)) {
        for (const [grade, mult] of Object.entries(gradeMultipliers)) {
          const modal = Math.round(baseModal * mult);
          const minP = Math.round(modal * 0.9);
          const maxP = Math.round(modal * 1.1);
          insertPrice.run(mandiIds[mandiName], cropIds[cropName], grade, minP, maxP, modal);
        }
      }
    }

    // 5. Seed Direct Buyers
    const insertBuyer = db.prepare(`
      INSERT INTO direct_buyers (name, village, district, latitude, longitude, is_verified, adat_fee_pct, payment_terms, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const buyersData = [
      ['Sahyadri Agro Exports (Demo)', 'Niphad', 'Nashik', 20.085, 74.120, 1, 0, 'Within 24 hours'],
      ['Deccan Fresh Procurement (Demo)', 'Shirur', 'Pune', 18.830, 74.380, 1, 0, 'Within 48 hours'],
      ['Western Valley Traders (Demo)', 'Ahmednagar', 'Ahmednagar', 19.100, 74.740, 0, 1.0, '3-5 business days'],
      ['Krishna Agro Processors (Demo)', 'Baramati', 'Pune', 18.160, 74.570, 1, 0, 'Within 48 hours'],
    ];
    const buyerIds = {};
    for (const b of buyersData) {
      const info = insertBuyer.run(...b);
      buyerIds[b[0]] = info.lastInsertRowid;
    }

    // Direct Buyer Quotes for Calculator
    const insertBuyerPrice = db.prepare(`
      INSERT INTO direct_buyer_prices (buyer_id, crop_id, grade, offered_price, pickup_included, source, is_simulated, updated_at)
      VALUES (?, ?, ?, ?, ?, 'Illustrative Demo Direct Buyer Quote', 1, datetime('now', '-1 hours'))
    `);

    const buyerOffers = [
      ['Sahyadri Agro Exports (Demo)', 'Onion', 2520, 1],
      ['Sahyadri Agro Exports (Demo)', 'Tomato', 1960, 1],
      ['Deccan Fresh Procurement (Demo)', 'Onion', 2540, 0],
      ['Deccan Fresh Procurement (Demo)', 'Tomato', 2080, 1],
      ['Deccan Fresh Procurement (Demo)', 'Wheat', 2890, 0],
      ['Western Valley Traders (Demo)', 'Soybean', 4560, 0],
      ['Western Valley Traders (Demo)', 'Onion', 2380, 0],
      ['Krishna Agro Processors (Demo)', 'Soybean', 4660, 1],
      ['Krishna Agro Processors (Demo)', 'Wheat', 2900, 1],
    ];
    for (const [bName, cName, basePrice, pickup] of buyerOffers) {
      for (const [grade, mult] of Object.entries(gradeMultipliers)) {
        insertBuyerPrice.run(
          buyerIds[bName],
          cropIds[cName],
          grade,
          Math.round(basePrice * mult),
          pickup
        );
      }
    }

    // 6. Seed Demo Farmers & FPO Users
    const insertUser = db.prepare(`
      INSERT INTO users (display_name, phone, village, district, state, preferred_language, role, is_demo)
      VALUES (?, ?, ?, ?, 'Maharashtra', ?, ?, 1)
    `);
    const rameshId = insertUser.run('Ramesh Patil (Demo)', '9876543210', 'Niphad', 'Nashik', 'en', 'FARMER').lastInsertRowid;
    const sunitaId = insertUser.run('Sunita Deshmukh (Demo)', '9876543211', 'Baramati', 'Pune', 'mr', 'FARMER').lastInsertRowid;
    const prakashId = insertUser.run('Prakash Kale (FPO Demo)', '9876543212', 'Rahuri', 'Ahmednagar', 'hi', 'FPO_ADMIN').lastInsertRowid;
    const vitthalId = insertUser.run('Vitthal Shinde (Demo)', '9876543213', 'Shirur', 'Pune', 'mr', 'FARMER').lastInsertRowid;

    // 7. Seed Farmer Groups
    const insertGroup = db.prepare(`
      INSERT INTO farmer_groups (name, creator_id, village, crop_id, target_quantity, total_quantity, min_grade, description, allow_overbooking, status, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1)
    `);
    const insertMember = db.prepare(`
      INSERT INTO group_members (group_id, user_id, pledged_quantity)
      VALUES (?, ?, ?)
    `);

    const g1Id = insertGroup.run(
      'Niphad Onion Collective',
      prakashId,
      'Niphad',
      cropIds['Onion'],
      100,
      60,
      'Grade A',
      'Shared FPO 10-ton truck pooling for Nashik red onions.',
      'OPEN'
    ).lastInsertRowid;
    insertMember.run(g1Id, prakashId, 35);
    insertMember.run(g1Id, vitthalId, 25);

    const g2Id = insertGroup.run(
      'Baramati Tomato Growers Pool',
      sunitaId,
      'Baramati',
      cropIds['Tomato'],
      80,
      45,
      'Grade A',
      'Direct morning harvest pickup to Pune & Baramati buyers.',
      'OPEN'
    ).lastInsertRowid;
    insertMember.run(g2Id, sunitaId, 30);
    insertMember.run(g2Id, vitthalId, 15);

    const g3Id = insertGroup.run(
      'Rahuri Soybean FPO Batch',
      prakashId,
      'Rahuri',
      cropIds['Soybean'],
      120,
      85,
      'Grade B',
      'Moisture-checked soybean batch for processor bidding.',
      'OPEN'
    ).lastInsertRowid;
    insertMember.run(g3Id, prakashId, 50);
    insertMember.run(g3Id, sunitaId, 35);

    const g4Id = insertGroup.run(
      'Junnar Wheat Collective',
      vitthalId,
      'Junnar',
      cropIds['Wheat'],
      150,
      90,
      'Grade B',
      'Lokwan wheat collective lot with shared grading & transport.',
      'OPEN'
    ).lastInsertRowid;
    insertMember.run(g4Id, vitthalId, 55);
    insertMember.run(g4Id, prakashId, 35);

    // 8. Seed Lots & Bids
    const insertLot = db.prepare(`
      INSERT INTO lots (group_id, farmer_id, warehouse_receipt_id, crop_id, grade, quantity, village, reference_price, status, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    // Lot 1: Open lot for Ramesh with multiple bids (including 1 negotiating)
    const lot1Id = insertLot.run(
      null,
      rameshId,
      null,
      cropIds['Onion'],
      'Grade A',
      45,
      'Niphad',
      2450,
      'OPEN'
    ).lastInsertRowid;

    // Lot 2: Open lot with NO bids yet
    const lot2Id = insertLot.run(
      g2Id,
      sunitaId,
      null,
      cropIds['Tomato'],
      'Grade A',
      45,
      'Baramati',
      1980,
      'OPEN'
    ).lastInsertRowid;

    // Lot 3: Open group lot with bids
    const lot3Id = insertLot.run(
      g3Id,
      prakashId,
      null,
      cropIds['Soybean'],
      'Grade A',
      85,
      'Rahuri',
      4620,
      'OPEN'
    ).lastInsertRowid;

    // Lot 4, 5, 6: Closed lots that produced orders
    const lot4Id = insertLot.run(null, rameshId, null, cropIds['Onion'], 'Grade B', 30, 'Niphad', 2156, 'SOLD').lastInsertRowid;
    const lot5Id = insertLot.run(g4Id, rameshId, null, cropIds['Wheat'], 'Grade A', 50, 'Niphad', 2780, 'SOLD').lastInsertRowid;
    const lot6Id = insertLot.run(null, sunitaId, null, cropIds['Soybean'], 'Grade A', 65, 'Baramati', 4590, 'SOLD').lastInsertRowid;

    const insertBid = db.prepare(`
      INSERT INTO bids (lot_id, buyer_id, price_per_quintal, pickup_included, payment_timeline, status, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now', ?))
    `);

    // Bids for Lot 1 (multiple bids + negotiating)
    const b1 = insertBid.run(lot1Id, buyerIds['Sahyadri Agro Exports (Demo)'], 2560, 1, 'Within 24 hours', 'PENDING', '-3 hours').lastInsertRowid;
    const b2 = insertBid.run(lot1Id, buyerIds['Deccan Fresh Procurement (Demo)'], 2610, 0, 'Within 48 hours', 'NEGOTIATING', '-2 hours').lastInsertRowid;
    const b3 = insertBid.run(lot1Id, buyerIds['Western Valley Traders (Demo)'], 2490, 0, '3-5 days', 'PENDING', '-1 hours').lastInsertRowid;

    // Counter offer for b2
    db.prepare(`
      INSERT INTO counter_offers (bid_id, farmer_id, proposed_price, note, status)
      VALUES (?, ?, 2650, 'Grade A cured red onion; pickup from Niphad farm gate.', 'PENDING')
    `).run(b2, rameshId);

    // Bids for Lot 3
    insertBid.run(lot3Id, buyerIds['Krishna Agro Processors (Demo)'], 4710, 1, 'Within 48 hours', 'PENDING', '-4 hours');
    insertBid.run(lot3Id, buyerIds['Western Valley Traders (Demo)'], 4640, 0, '3 days', 'PENDING', '-2 hours');

    // Accepted bids for Lots 4, 5, 6
    const b4 = insertBid.run(lot4Id, buyerIds['Sahyadri Agro Exports (Demo)'], 2280, 1, 'Within 24 hours', 'ACCEPTED', '-3 days').lastInsertRowid;
    const b5 = insertBid.run(lot5Id, buyerIds['Deccan Fresh Procurement (Demo)'], 2950, 1, 'Within 48 hours', 'ACCEPTED', '-5 days').lastInsertRowid;
    const b6 = insertBid.run(lot6Id, buyerIds['Krishna Agro Processors (Demo)'], 4760, 1, 'Within 48 hours', 'ACCEPTED', '-7 days').lastInsertRowid;

    // 9. Seed Orders at different stages
    const insertOrder = db.prepare(`
      INSERT INTO orders (order_reference, lot_id, accepted_bid_id, farmer_id, buyer_id, crop_id, agreed_price, quantity, total_amount, status, payment_status, expected_pickup_date, dispatched_at, payment_confirmed_at, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, date('now', '+2 days'), ?, ?, 1, datetime('now', ?))
    `);
    const insertStage = db.prepare(`
      INSERT INTO order_stages (order_id, stage, completed_at, details)
      VALUES (?, ?, ?, ?)
    `);
    const insertSlip = db.prepare(`
      INSERT INTO weighing_slips (order_id, initial_quantity, actual_quantity, grade, final_amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    // Order 1: GRADED_WEIGHED (for Ramesh to test advancing to Truck Dispatched & Payment Confirmed)
    const ord1Id = insertOrder.run(
      'ML-ORD-2026-101',
      lot4Id,
      b4,
      rameshId,
      buyerIds['Sahyadri Agro Exports (Demo)'],
      cropIds['Onion'],
      2280,
      30,
      68400,
      'GRADED_WEIGHED',
      'PENDING',
      null,
      null,
      '-2 days'
    ).lastInsertRowid;
    insertStage.run(ord1Id, 'LOT_PLEDGED', new Date(Date.now() - 48 * 3600000).toISOString(), 'Lot pledged and bid accepted (Demo).');
    insertStage.run(ord1Id, 'GRADED_WEIGHED', new Date(Date.now() - 24 * 3600000).toISOString(), 'Graded as Grade B; weighed 29.8 quintals at Niphad collection point.');
    insertSlip.run(ord1Id, 30, 29.8, 'Grade B', Math.round(29.8 * 2280), new Date(Date.now() - 24 * 3600000).toISOString());

    // Order 2: PAYMENT_CONFIRMED (Completed, with impact transaction)
    const d2Disp = new Date(Date.now() - 96 * 3600000).toISOString();
    const d2Paid = new Date(Date.now() - 78 * 3600000).toISOString(); // 18 hours cycle
    const ord2Id = insertOrder.run(
      'ML-ORD-2026-102',
      lot5Id,
      b5,
      rameshId,
      buyerIds['Deccan Fresh Procurement (Demo)'],
      cropIds['Wheat'],
      2950,
      50,
      147500,
      'PAYMENT_CONFIRMED',
      'PAID_SIMULATED',
      d2Disp,
      d2Paid,
      '-5 days'
    ).lastInsertRowid;
    insertStage.run(ord2Id, 'LOT_PLEDGED', new Date(Date.now() - 120 * 3600000).toISOString(), 'Collective wheat lot pledged.');
    insertStage.run(ord2Id, 'GRADED_WEIGHED', new Date(Date.now() - 108 * 3600000).toISOString(), 'Graded Grade A; weighed 50.0 quintals.');
    insertStage.run(ord2Id, 'TRUCK_DISPATCHED', d2Disp, 'Shared FPO truck MH-15-TR-4421 dispatched.');
    insertStage.run(ord2Id, 'PAYMENT_CONFIRMED', d2Paid, 'Simulated bank transfer confirmed (Demo).');
    insertSlip.run(ord2Id, 50, 50, 'Grade A', 147500, new Date(Date.now() - 108 * 3600000).toISOString());

    // Order 3: PAYMENT_CONFIRMED (Completed, with impact transaction)
    const d3Disp = new Date(Date.now() - 144 * 3600000).toISOString();
    const d3Paid = new Date(Date.now() - 120 * 3600000).toISOString(); // 24 hours cycle
    const ord3Id = insertOrder.run(
      'ML-ORD-2026-103',
      lot6Id,
      b6,
      sunitaId,
      buyerIds['Krishna Agro Processors (Demo)'],
      cropIds['Soybean'],
      4760,
      65,
      309400,
      'PAYMENT_CONFIRMED',
      'PAID_SIMULATED',
      d3Disp,
      d3Paid,
      '-7 days'
    ).lastInsertRowid;
    insertStage.run(ord3Id, 'LOT_PLEDGED', new Date(Date.now() - 168 * 3600000).toISOString(), 'Soybean lot pledged.');
    insertStage.run(ord3Id, 'GRADED_WEIGHED', new Date(Date.now() - 156 * 3600000).toISOString(), 'Graded Grade A; weighed 64.5 quintals.');
    insertStage.run(ord3Id, 'TRUCK_DISPATCHED', d3Disp, 'Buyer pickup truck MH-42-AG-1904 dispatched.');
    insertStage.run(ord3Id, 'PAYMENT_CONFIRMED', d3Paid, 'Simulated payment settled (Demo).');
    insertSlip.run(ord3Id, 65, 64.5, 'Grade A', Math.round(64.5 * 4760), new Date(Date.now() - 156 * 3600000).toISOString());

    // 10. Seed Market Transactions for Impact KPIs
    const insertImpactTx = db.prepare(`
      INSERT INTO market_transactions (order_id, solo_benchmark_price, actual_net_price, pledged_quantity, matched_quantity, spoilage_deadline, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', '+5 days'), 1, datetime('now', ?))
    `);
    insertImpactTx.run(ord1Id, 2060, 2245, 30, 30, '-2 days');
    insertImpactTx.run(ord2Id, 2690, 2910, 50, 50, '-5 days');
    insertImpactTx.run(ord3Id, 4440, 4715, 65, 64.5, '-7 days');

    // 11. Seed Warehouses
    const insertWarehouse = db.prepare(`
      INSERT INTO warehouses (name, village, district, state, latitude, longitude, registration_status, registration_number, storage_type, capacity, available_capacity, monthly_cost_per_quintal, supported_crops, contact_phone, active)
      VALUES (?, ?, ?, 'Maharashtra', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const wh1Id = insertWarehouse.run(
      'Lasalgaon Kisan Cold Storage',
      'Lasalgaon',
      'Nashik',
      20.1490,
      74.2310,
      'PENDING_VERIFICATION',
      'DEMO-WDRA-001',
      'Cold & Ventilated Onion Chawl',
      5000,
      3400,
      45,
      'Onion,Tomato',
      '02550-241100 (Demo)'
    ).lastInsertRowid;

    const wh2Id = insertWarehouse.run(
      'Pune AgriHub Dry Warehouse',
      'Wagholi',
      'Pune',
      18.5800,
      73.9800,
      'PENDING_VERIFICATION',
      'DEMO-WDRA-002',
      'Dry Scientific Warehouse',
      8000,
      5200,
      32,
      'Onion,Soybean,Wheat',
      '020-27051234 (Demo)'
    ).lastInsertRowid;

    const wh3Id = insertWarehouse.run(
      'Baramati Krishi Godown',
      'Baramati',
      'Pune',
      18.1550,
      74.5810,
      'PENDING_VERIFICATION',
      'DEMO-WDRA-003',
      'Controlled Atmosphere Storage',
      4000,
      2850,
      40,
      'Onion,Tomato,Wheat',
      '02112-223456 (Demo)'
    ).lastInsertRowid;

    insertWarehouse.run(
      'Ahmednagar Sahakari Storage',
      'Ahmednagar',
      'Ahmednagar',
      19.0980,
      74.7520,
      'PENDING_VERIFICATION',
      'DEMO-WDRA-004',
      'FPO Cooperative Godown',
      6000,
      4100,
      28,
      'Soybean,Wheat,Onion',
      '0241-2345678 (Demo)'
    );

    // 12. Seed Warehouse Receipts
    const insertReceipt = db.prepare(`
      INSERT INTO warehouse_receipts (receipt_id, farmer_id, warehouse_id, crop_id, grade, quantity, moisture_status, quality_status, storage_start_date, valid_until, storage_cost_per_quintal, status, listed_quantity, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, date('now', ?), date('now', ?), ?, ?, 0, 1)
    `);
    insertReceipt.run(
      'ML-WR-2026-001',
      rameshId,
      wh1Id,
      cropIds['Onion'],
      'Grade A',
      40,
      '12.5% (Optimal - Demo)',
      'Passed Demo Quality Inspection',
      '-15 days',
      '+75 days',
      45,
      'STORED'
    );
    insertReceipt.run(
      'ML-WR-2026-002',
      rameshId,
      wh2Id,
      cropIds['Soybean'],
      'Grade A',
      30,
      'Pending Inspection',
      'Awaiting Deposit Confirmation',
      '0 days',
      '+60 days',
      32,
      'BOOKED'
    );
    insertReceipt.run(
      'ML-WR-2026-003',
      sunitaId,
      wh3Id,
      cropIds['Wheat'],
      'Grade B',
      25,
      '11.0% (Optimal - Demo)',
      'Deposited & Sealed (Demo)',
      '-10 days',
      '+80 days',
      40,
      'DEPOSITED'
    );

    // 13. Seed Reminders
    const insertReminder = db.prepare(`
      INSERT INTO reminders (user_id, reminder_type, title, description, crop_id, mandi_id, target_price, condition, trigger_at, status, sms_enabled, whatsapp_enabled, voice_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), ?, ?, ?, ?)
    `);
    insertReminder.run(
      rameshId,
      'TARGET_PRICE_ALERT',
      'Onion crosses ₹2,400/q at Lasalgaon',
      'Notify when Lasalgaon Grade A Onion modal price goes above ₹2,400/quintal.',
      cropIds['Onion'],
      mandiIds['Lasalgaon'],
      2400,
      'ABOVE',
      '+1 day',
      'ACTIVE',
      1,
      1,
      0
    );
    insertReminder.run(
      rameshId,
      'GROUP_PICKUP',
      'Niphad Onion Collective Truck Loading',
      'Keep packed crates ready at Niphad FPO collection center by 7:00 AM.',
      cropIds['Onion'],
      null,
      null,
      null,
      '+2 days',
      'ACTIVE',
      1,
      0,
      1
    );
    insertReminder.run(
      rameshId,
      'WAREHOUSE_EXPIRY',
      'Check storage validity for ML-WR-2026-001',
      'Review market prices before 90-day cold storage period ends.',
      cropIds['Onion'],
      null,
      null,
      null,
      '+60 days',
      'ACTIVE',
      0,
      1,
      0
    );
    insertReminder.run(
      rameshId,
      'PAYMENT_CONFIRMATION',
      'Wheat Order ML-ORD-2026-102 Settled',
      'Simulated bank settlement of ₹1,47,500 completed.',
      cropIds['Wheat'],
      null,
      null,
      null,
      '-3 days',
      'COMPLETED',
      1,
      1,
      0
    );

    // 14. Seed Audit Log entry
    db.prepare(`
      INSERT INTO audit_logs (user_id, entity_type, entity_id, action, details)
      VALUES (?, 'SYSTEM', 0, 'INITIAL_SEED', 'Automatic Maharashtra demo data initialized.')
    `).run(rameshId);
  });

  runSeed();
  return { seeded: true, message: 'Seeded realistic Maharashtra demo data.' };
}
