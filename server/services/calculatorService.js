import db from '../database/db.js';

export function haversineKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 35;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Road distance approximation ~1.22x straight-line distance
  return Math.max(2, Math.round(R * c * 1.22));
}

export function getVillageCoords(villageName) {
  if (!villageName) {
    return db.prepare('SELECT * FROM villages WHERE name = ?').get('Niphad');
  }
  const exact = db.prepare('SELECT * FROM villages WHERE LOWER(name) = LOWER(?)').get(villageName.trim());
  if (exact) return exact;
  const partial = db.prepare('SELECT * FROM villages WHERE LOWER(name) LIKE LOWER(?)').get(`%${villageName.trim()}%`);
  if (partial) return partial;
  // Default Maharashtra central coordinates fallback if unknown village typed
  return { name: villageName.trim(), district: 'Maharashtra', latitude: 19.35, longitude: 74.35 };
}

export function computeTransportCost(distanceKm, transportType, quantityQuintals) {
  const qty = Math.max(1, Number(quantityQuintals));
  if (transportType === 'Own Vehicle') {
    // Fuel + minor maintenance: ₹16/km round trip + ₹12/q loading
    return Math.round(distanceKm * 16 + qty * 12);
  }
  if (transportType === 'Shared FPO Truck') {
    // Pooled rate: ₹3.8 per quintal per km (min ₹28/q) — significant collective savings
    const perQuintal = Math.max(28, distanceKm * 3.8);
    return Math.round(perQuintal * qty);
  }
  // Default: 'Mini-Truck' hired solo (100% of truck fixed + per-km cost borne by single farmer)
  // Base dispatch ₹650 + ₹34/km + ₹15/q
  return Math.round(650 + distanceKm * 34 + qty * 15);
}

export function calculateNetProfitOptions({ village, cropId, cropName, grade, quantity, transportType, sortBy = 'net_realization' }) {
  const origin = getVillageCoords(village);
  const qty = Number(quantity);

  let cropRow;
  if (cropId) {
    cropRow = db.prepare('SELECT * FROM crops WHERE id = ?').get(Number(cropId));
  } else if (cropName) {
    cropRow = db.prepare('SELECT * FROM crops WHERE LOWER(name) = LOWER(?)').get(cropName.trim());
  }
  if (!cropRow) {
    throw new Error('Selected crop was not found.');
  }

  const normalizedGrade = grade || 'Grade A';

  // 1. APMC Mandis
  const mandiRows = db.prepare(`
    SELECT m.id as mandi_id, m.name, m.village, m.district, m.latitude, m.longitude, m.market_type,
           mp.min_price, mp.max_price, mp.modal_price, mp.source, mp.is_simulated, mp.updated_at
    FROM mandis m
    JOIN market_prices mp ON mp.mandi_id = m.id
    WHERE mp.crop_id = ? AND mp.grade = ?
  `).all(cropRow.id, normalizedGrade);

  const mandiOptions = mandiRows.map((m) => {
    const distanceKm = haversineKm(origin.latitude, origin.longitude, m.latitude, m.longitude);
    const headlinePrice = Math.round(m.modal_price);
    const grossValue = Math.round(qty * headlinePrice);
    const transportCost = computeTransportCost(distanceKm, transportType, qty);
    // Standard APMC deductions (modeled estimates):
    // Hamali (loading/unloading): ₹18/quintal
    // Tolai (weighing): ₹8/quintal
    // Adat + APMC Cess: 2.0% of gross value
    const hamaliCost = Math.round(qty * 18);
    const tolaiCost = Math.round(qty * 8);
    const adatFeePct = 2.0;
    const adatFee = Math.round(grossValue * (adatFeePct / 100));
    const netTakeHome = Math.round(grossValue - transportCost - hamaliCost - tolaiCost - adatFee);
    const netPerQuintal = Math.round(netTakeHome / qty);

    return {
      optionId: `mandi-${m.mandi_id}`,
      channelType: 'APMC_MANDI',
      name: m.name,
      district: m.district,
      isVerifiedBuyer: false,
      distanceKm,
      crop: cropRow.name,
      cropId: cropRow.id,
      grade: normalizedGrade,
      headlinePrice,
      minPrice: m.min_price,
      maxPrice: m.max_price,
      grossValue,
      transportCost,
      hamaliCost,
      tolaiCost,
      adatFee,
      adatFeePct,
      netTakeHome,
      netPerQuintal,
      pickupIncluded: false,
      source: m.source,
      isSimulated: Boolean(m.is_simulated),
      updatedAt: m.updated_at,
    };
  });

  // 2. Direct Buyers
  const buyerRows = db.prepare(`
    SELECT b.id as buyer_id, b.name, b.village, b.district, b.latitude, b.longitude,
           b.is_verified, b.adat_fee_pct, b.payment_terms,
           bp.offered_price, bp.pickup_included, bp.source, bp.is_simulated, bp.updated_at
    FROM direct_buyers b
    JOIN direct_buyer_prices bp ON bp.buyer_id = b.id
    WHERE b.active = 1 AND bp.crop_id = ? AND bp.grade = ?
  `).all(cropRow.id, normalizedGrade);

  const buyerOptions = buyerRows.map((b) => {
    const distanceKm = haversineKm(origin.latitude, origin.longitude, b.latitude, b.longitude);
    const headlinePrice = Math.round(b.offered_price);
    const grossValue = Math.round(qty * headlinePrice);
    // If buyer includes pickup, transport cost is 0; otherwise farmer pays transport
    const transportCost = b.pickup_included ? 0 : computeTransportCost(distanceKm, transportType, qty);
    const hamaliCost = b.pickup_included ? Math.round(qty * 8) : Math.round(qty * 15);
    const tolaiCost = b.is_verified ? 0 : Math.round(qty * 6);
    const adatFeePct = Number(b.adat_fee_pct || 0);
    const adatFee = Math.round(grossValue * (adatFeePct / 100));
    const netTakeHome = Math.round(grossValue - transportCost - hamaliCost - tolaiCost - adatFee);
    const netPerQuintal = Math.round(netTakeHome / qty);

    return {
      optionId: `buyer-${b.buyer_id}`,
      channelType: 'DIRECT_BUYER',
      name: b.name,
      district: b.district,
      isVerifiedBuyer: Boolean(b.is_verified),
      paymentTerms: b.payment_terms,
      distanceKm,
      crop: cropRow.name,
      cropId: cropRow.id,
      grade: normalizedGrade,
      headlinePrice,
      grossValue,
      transportCost,
      hamaliCost,
      tolaiCost,
      adatFee,
      adatFeePct,
      netTakeHome,
      netPerQuintal,
      pickupIncluded: Boolean(b.pickup_included),
      source: b.source,
      isSimulated: Boolean(b.is_simulated),
      updatedAt: b.updated_at,
    };
  });

  const combined = [...mandiOptions, ...buyerOptions];

  if (sortBy === 'distance') {
    combined.sort((a, b) => a.distanceKm - b.distanceKm || b.netTakeHome - a.netTakeHome);
  } else if (sortBy === 'headline_price') {
    combined.sort((a, b) => b.headlinePrice - a.headlinePrice || b.netTakeHome - a.netTakeHome);
  } else {
    combined.sort((a, b) => b.netTakeHome - a.netTakeHome);
  }

  const bestNetOption = [...combined].sort((a, b) => b.netTakeHome - a.netTakeHome)[0] || null;
  const highestHeadlineOption = [...combined].sort((a, b) => b.headlinePrice - a.headlinePrice)[0] || null;

  return {
    origin: {
      village: origin.name,
      district: origin.district,
    },
    crop: cropRow,
    grade: normalizedGrade,
    quantity: qty,
    transportType,
    sortBy,
    results: combined,
    summary: {
      bestNetOption,
      highestHeadlineOption,
      netAdvantageVsHighestHeadline:
        bestNetOption && highestHeadlineOption
          ? bestNetOption.netTakeHome - highestHeadlineOption.netTakeHome
          : 0,
    },
  };
}
