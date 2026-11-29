import db from '../database/db.js';

export function calculateImpactMetrics({ startDate, endDate } = {}) {
  const dateFilters = [];
  const params = [];

  if (startDate) {
    dateFilters.push('datetime(mt.created_at) >= datetime(?)');
    params.push(startDate);
  }
  if (endDate) {
    dateFilters.push('datetime(mt.created_at) <= datetime(?, "+1 day")');
    params.push(endDate);
  }
  const whereClause = dateFilters.length > 0 ? `WHERE ${dateFilters.join(' AND ')}` : '';

  // KPI 1: Price Discovery Improvements
  const kpi1Row = db.prepare(`
    SELECT
      COUNT(*) as tx_count,
      SUM(CASE WHEN mt.is_demo = 1 THEN 1 ELSE 0 END) as demo_count,
      SUM(CASE WHEN mt.is_demo = 0 THEN 1 ELSE 0 END) as live_count,
      AVG(mt.actual_net_price - mt.solo_benchmark_price) as avg_improvement_per_q,
      SUM((mt.actual_net_price - mt.solo_benchmark_price) * mt.matched_quantity) as total_extra_earnings
    FROM market_transactions mt
    ${whereClause}
      ${whereClause ? 'AND' : 'WHERE'} mt.solo_benchmark_price IS NOT NULL
      AND mt.actual_net_price IS NOT NULL
  `).get(...params);

  // KPI 2: Collective Lots Matched
  const groupStats = db.prepare(`
    SELECT
      COUNT(DISTINCT CASE WHEN fg.status = 'PUBLISHED' OR o.id IS NOT NULL THEN fg.id END) as collective_groups_matched,
      COALESCE(SUM(DISTINCT fg.total_quantity), 0) as total_group_quintals,
      (SELECT COALESCE(SUM(total_quantity), 0) FROM farmer_groups) as total_pooled_quintals,
      (SELECT COUNT(DISTINCT user_id) FROM group_members) as distinct_farmers_in_groups
    FROM farmer_groups fg
    LEFT JOIN lots l ON l.group_id = fg.id
    LEFT JOIN orders o ON o.lot_id = l.id
  `).get();

  const orderFarmersRow = db.prepare(`
    SELECT COUNT(DISTINCT farmer_id) as order_farmers,
           COALESCE(SUM(quantity), 0) as matched_order_quintals
    FROM orders
  `).get();

  const distinctFarmersBenefited = db.prepare(`
    SELECT COUNT(*) as total FROM (
      SELECT user_id as fid FROM group_members
      UNION
      SELECT farmer_id as fid FROM orders WHERE farmer_id IS NOT NULL
    )
  `).get().total;

  // KPI 3: Payment Cycle Time (dispatched_at -> payment_confirmed_at)
  const orderDateFilters = [];
  const orderParams = [];
  if (startDate) {
    orderDateFilters.push('datetime(o.created_at) >= datetime(?)');
    orderParams.push(startDate);
  }
  if (endDate) {
    orderDateFilters.push('datetime(o.created_at) <= datetime(?, "+1 day")');
    orderParams.push(endDate);
  }
  const orderWhere = orderDateFilters.length > 0 ? `AND ${orderDateFilters.join(' AND ')}` : '';

  const kpi3Row = db.prepare(`
    SELECT
      COUNT(*) as settled_count,
      AVG((julianday(o.payment_confirmed_at) - julianday(o.dispatched_at)) * 24.0) as avg_hours,
      MIN((julianday(o.payment_confirmed_at) - julianday(o.dispatched_at)) * 24.0) as min_hours,
      MAX((julianday(o.payment_confirmed_at) - julianday(o.dispatched_at)) * 24.0) as max_hours
    FROM orders o
    WHERE o.dispatched_at IS NOT NULL
      AND o.payment_confirmed_at IS NOT NULL
      ${orderWhere}
  `).get(...orderParams);

  // KPI 4: Pledged produce matched before recorded deadline
  const kpi4Row = db.prepare(`
    SELECT
      COALESCE(SUM(mt.pledged_quantity), 0) as total_pledged_qty,
      COALESCE(SUM(mt.matched_quantity), 0) as total_matched_qty
    FROM market_transactions mt
    ${whereClause}
  `).get(...params);

  const matchedPct =
    kpi4Row.total_pledged_qty > 0
      ? Number(((kpi4Row.total_matched_qty / kpi4Row.total_pledged_qty) * 100).toFixed(1))
      : 0;

  // Historical trend rows for chart
  const trendRows = db.prepare(`
    SELECT
      o.order_reference,
      c.name as crop_name,
      date(mt.created_at) as tx_date,
      mt.solo_benchmark_price,
      mt.actual_net_price,
      ROUND(mt.actual_net_price - mt.solo_benchmark_price, 1) as extra_per_quintal,
      mt.pledged_quantity,
      mt.matched_quantity,
      mt.is_demo
    FROM market_transactions mt
    JOIN orders o ON o.id = mt.order_id
    JOIN crops c ON c.id = o.crop_id
    ${whereClause}
    ORDER BY datetime(mt.created_at) ASC
  `).all(...params);

  const avgHours = kpi3Row.avg_hours !== null ? Number(kpi3Row.avg_hours.toFixed(1)) : null;

  return {
    calculatedAt: new Date().toISOString(),
    dataBreakdown: {
      totalTransactions: kpi1Row.tx_count || 0,
      demoRecords: kpi1Row.demo_count || 0,
      operationalRecords: kpi1Row.live_count || 0,
    },
    kpis: {
      priceDiscovery: {
        averageExtraPerQuintal: kpi1Row.avg_improvement_per_q !== null ? Math.round(kpi1Row.avg_improvement_per_q) : 0,
        totalExtraEarnings: kpi1Row.total_extra_earnings !== null ? Math.round(kpi1Row.total_extra_earnings) : 0,
        transactionCount: kpi1Row.tx_count || 0,
        formula: 'Average of (Actual Net Realization Per Quintal - Solo Sale Benchmark Per Quintal)',
      },
      collectiveLotsMatched: {
        groupsMatched: groupStats.collective_groups_matched || 0,
        totalQuintalsPooled: Number((groupStats.total_pooled_quintals || 0).toFixed(1)),
        matchedOrderQuintals: Number((orderFarmersRow.matched_order_quintals || 0).toFixed(1)),
        distinctFarmersBenefited: distinctFarmersBenefited || 0,
        formula: 'Distinct collective groups published/matched, total pooled quintals, and unique farmers in groups/orders',
      },
      paymentCycleTime: {
        averageHours: avgHours,
        averageDays: avgHours !== null ? Number((avgHours / 24).toFixed(2)) : null,
        settledOrderCount: kpi3Row.settled_count || 0,
        formula: 'Average time between Truck Dispatched and Payment Confirmed timestamps',
      },
      matchedHarvestRate: {
        label: 'Pledged produce matched before the recorded deadline',
        percentage: matchedPct,
        matchedQuantity: Number((kpi4Row.total_matched_qty || 0).toFixed(1)),
        pledgedQuantity: Number((kpi4Row.total_pledged_qty || 0).toFixed(1)),
        formula: 'Matched Pledged Quantity / Total Pledged Quantity × 100',
      },
    },
    trends: trendRows,
  };
}
