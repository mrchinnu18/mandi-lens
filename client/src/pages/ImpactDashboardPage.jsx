import React, { useState, useEffect, useCallback } from 'react';
import { BarChart3, TrendingUp, Users, Clock, CheckCircle2, RefreshCw } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR, formatDateTime } from '../utils/format';

export default function ImpactDashboardPage() {
  const { t, language, showToast } = useApp();
  const [metrics, setMetrics] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const res = await api.get('/impact-metrics', { params });
      setMetrics(res.data?.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, showToast]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const kpis = metrics?.kpis;

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <BarChart3 className="w-7 h-7 text-emerald-700" />
              {t('impact.title')}
            </h1>
            <p className="text-gray-600 mt-1">{t('impact.subtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start Date"
              className="px-3 py-2 rounded-xl border border-gray-300 text-sm bg-white"
            />
            <span className="text-gray-500 text-sm">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End Date"
              className="px-3 py-2 rounded-xl border border-gray-300 text-sm bg-white"
            />
            <button
              type="button"
              onClick={loadMetrics}
              className="touch-btn bg-emerald-700 text-white text-sm px-4"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        {metrics && (
          <div className="mt-3 pt-3 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
            <div>
              <strong>Data Freshness:</strong> {formatDateTime(metrics.calculatedAt, language)}
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
                Seeded Demo Records: {metrics.dataBreakdown.demoRecords}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">
                Live Operational Records: {metrics.dataBreakdown.operationalRecords}
              </span>
            </div>
          </div>
        )}
      </div>

      {loading || !kpis ? (
        <div className="card-surface p-8 text-center font-semibold text-gray-600">{t('loading')}</div>
      ) : (
        <>
          {/* Four Dynamic KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card-surface p-5 border-l-4 border-l-emerald-600">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-700">{t('impact.kpi1')}</h2>
                <TrendingUp className="w-6 h-6 text-emerald-700" />
              </div>
              <div className="text-4xl font-extrabold text-emerald-700 mt-2">
                +{formatINR(kpis.priceDiscovery.averageExtraPerQuintal)}/q
              </div>
              <div className="text-sm font-semibold text-gray-700 mt-1">
                Total extra farmer realization: {formatINR(kpis.priceDiscovery.totalExtraEarnings)} across{' '}
                {kpis.priceDiscovery.transactionCount} transactions
              </div>
              <div className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-100">
                Formula: {kpis.priceDiscovery.formula}
              </div>
            </div>

            <div className="card-surface p-5 border-l-4 border-l-blue-600">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-700">{t('impact.kpi2')}</h2>
                <Users className="w-6 h-6 text-blue-700" />
              </div>
              <div className="text-4xl font-extrabold text-gray-900 mt-2">
                {kpis.collectiveLotsMatched.groupsMatched} Groups • {kpis.collectiveLotsMatched.totalQuintalsPooled} q
              </div>
              <div className="text-sm font-semibold text-gray-700 mt-1">
                {kpis.collectiveLotsMatched.distinctFarmersBenefited} distinct farmers participated •{' '}
                {kpis.collectiveLotsMatched.matchedOrderQuintals} q matched in orders
              </div>
              <div className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-100">
                Formula: {kpis.collectiveLotsMatched.formula}
              </div>
            </div>

            <div className="card-surface p-5 border-l-4 border-l-amber-500">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-700">{t('impact.kpi3')}</h2>
                <Clock className="w-6 h-6 text-amber-600" />
              </div>
              <div className="text-4xl font-extrabold text-gray-900 mt-2">
                {kpis.paymentCycleTime.averageHours !== null
                  ? `${kpis.paymentCycleTime.averageHours} hrs`
                  : 'No settled orders yet'}
              </div>
              <div className="text-sm font-semibold text-gray-700 mt-1">
                {kpis.paymentCycleTime.averageDays !== null
                  ? `(~${kpis.paymentCycleTime.averageDays} days) across ${kpis.paymentCycleTime.settledOrderCount} settled orders`
                  : 'Advance an order to Payment Confirmed in Trade Tracker to measure cycle time.'}
              </div>
              <div className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-100">
                Formula: {kpis.paymentCycleTime.formula}
              </div>
            </div>

            <div className="card-surface p-5 border-l-4 border-l-emerald-700">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-700">{kpis.matchedHarvestRate.label}</h2>
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <div className="text-4xl font-extrabold text-emerald-700 mt-2">
                {kpis.matchedHarvestRate.percentage}%
              </div>
              <div className="text-sm font-semibold text-gray-700 mt-1">
                {kpis.matchedHarvestRate.matchedQuantity} q matched out of {kpis.matchedHarvestRate.pledgedQuantity} q pledged
              </div>
              <div className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-100">
                Formula: {kpis.matchedHarvestRate.formula} (Measured against recorded deadline; physical spoilage not directly measured)
              </div>
            </div>
          </div>

          {/* Trend Chart */}
          <div className="card-surface p-5">
            <h2 className="text-lg font-extrabold text-gray-900 mb-1">
              Solo Benchmark vs. Actual Net Price Realization (₹/Quintal)
            </h2>
            <p className="text-xs text-gray-600 mb-4">
              Generated directly from `market_transactions` and `orders` in SQLite.
            </p>
            {metrics.trends?.length > 0 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.trends}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="crop_name" />
                    <YAxis />
                    <Tooltip formatter={(val) => `₹${val}/q`} />
                    <Legend />
                    <Bar dataKey="solo_benchmark_price" name="Solo Benchmark (₹/q)" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="actual_net_price" name="MandiLens Net Realization (₹/q)" fill="#15803d" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-gray-500 py-8 text-center">No transaction records in selected date range.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
