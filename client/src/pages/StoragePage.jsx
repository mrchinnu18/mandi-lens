import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Warehouse,
  TrendingUp,
  FileCheck2,
  Landmark,
  Gavel,
  AlertTriangle,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR, formatDate } from '../utils/format';
import ListenButton from '../components/ListenButton';

export default function StoragePage() {
  const { t, localizeCrop, language, showToast, user } = useApp();
  const navigate = useNavigate();

  const [tab, setTab] = useState('warehouses'); // 'warehouses' | 'compare' | 'receipts'
  const [warehouses, setWarehouses] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [crops, setCrops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Warehouse filters
  const [filters, setFilters] = useState({ location: '', crop: '', maxCost: '', minCapacity: '' });

  // Booking Modal
  const [bookTarget, setBookTarget] = useState(null);
  const [bookForm, setBookForm] = useState({ cropId: 1, grade: 'Grade A', quantity: '25', months: '2' });

  // Storage vs Sell Today Calculator
  const [compareForm, setCompareForm] = useState({
    cropId: 1,
    grade: 'Grade A',
    quantity: '30',
    currentPrice: '2350',
    expectedFuturePrice: '2900',
    storageMonths: '2',
    monthlyStorageCost: '45',
  });
  const [compareResult, setCompareResult] = useState(null);

  // Loan LTV adjustment per receipt
  const [ltvPct, setLtvPct] = useState(70);

  const loadStorageData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { village: user?.village || 'Niphad' };
      if (filters.location) params.location = filters.location;
      if (filters.crop) params.crop = filters.crop;
      if (filters.maxCost) params.maxCost = filters.maxCost;
      if (filters.minCapacity) params.minCapacity = filters.minCapacity;

      const [wRes, rRes, cRes] = await Promise.all([
        api.get('/warehouses', { params }),
        api.get('/warehouse-receipts'),
        api.get('/crops'),
      ]);
      setWarehouses(wRes.data?.data?.warehouses || []);
      setReceipts(rRes.data?.data?.receipts || []);
      setCrops(cRes.data?.data?.crops || []);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [filters, user?.village, showToast]);

  useEffect(() => {
    loadStorageData();
  }, [loadStorageData]);

  const handleCompare = async (e) => {
    e?.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/storage/compare', {
        cropId: Number(compareForm.cropId),
        grade: compareForm.grade,
        quantity: Number(compareForm.quantity),
        currentPrice: Number(compareForm.currentPrice),
        expectedFuturePrice: Number(compareForm.expectedFuturePrice),
        storageMonths: Number(compareForm.storageMonths),
        monthlyStorageCost: Number(compareForm.monthlyStorageCost),
      });
      setCompareResult(res.data?.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    handleCompare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBookStorage = async (e) => {
    e.preventDefault();
    if (!bookTarget) return;
    setBusy(true);
    try {
      const res = await api.post('/warehouse-receipts', {
        warehouseId: bookTarget.id,
        cropId: Number(bookForm.cropId),
        grade: bookForm.grade,
        quantity: Number(bookForm.quantity),
        months: Number(bookForm.months),
      });
      showToast(res.data?.message || 'Storage booked!');
      setBookTarget(null);
      setTab('receipts');
      await loadStorageData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeposit = async (receiptId) => {
    setBusy(true);
    try {
      const res = await api.post(`/warehouse-receipts/${receiptId}/confirm-deposit`);
      showToast(res.data?.message || 'Deposit confirmed!');
      await loadStorageData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLoanEnquiry = async (receiptId) => {
    setBusy(true);
    try {
      const res = await api.post(`/warehouse-receipts/${receiptId}/loan-enquiry`, { ltv: ltvPct });
      showToast(res.data?.message || 'Loan information request recorded.');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleListForBidding = async (receiptId) => {
    setBusy(true);
    try {
      const res = await api.post(`/warehouse-receipts/${receiptId}/list-for-bidding`);
      showToast(res.data?.message || 'Stored crop listed in Live Bidding!');
      navigate('/bidding');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
          <Warehouse className="w-7 h-7 text-emerald-700" />
          {t('storage.title')}
        </h1>
        <p className="text-gray-600 mt-1">{t('storage.subtitle')}</p>

        {/* Sub-navigation tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4">
          <button
            type="button"
            onClick={() => setTab('warehouses')}
            className={`touch-btn text-sm border ${
              tab === 'warehouses'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-gray-50 text-gray-800 border-gray-200'
            }`}
          >
            <Warehouse className="w-4 h-4" />
            {t('storage.warehousesTitle')}
          </button>
          <button
            type="button"
            onClick={() => setTab('compare')}
            className={`touch-btn text-sm border ${
              tab === 'compare'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-gray-50 text-gray-800 border-gray-200'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            {t('storage.compareTitle')}
          </button>
          <button
            type="button"
            onClick={() => setTab('receipts')}
            className={`touch-btn text-sm border ${
              tab === 'receipts'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-gray-50 text-gray-800 border-gray-200'
            }`}
          >
            <FileCheck2 className="w-4 h-4" />
            {t('storage.myReceipts')} ({receipts.length})
          </button>
        </div>
      </div>

      {/* TAB 1: NEARBY WAREHOUSES */}
      {tab === 'warehouses' && (
        <div className="space-y-4">
          <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Location / District..."
              value={filters.location}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl border border-gray-300"
            />
            <select
              value={filters.crop}
              onChange={(e) => setFilters({ ...filters, crop: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
            >
              <option value="">All Supported Crops</option>
              <option value="Onion">Onion</option>
              <option value="Tomato">Tomato</option>
              <option value="Soybean">Soybean</option>
              <option value="Wheat">Wheat</option>
            </select>
            <input
              type="number"
              placeholder="Max ₹/q/month"
              value={filters.maxCost}
              onChange={(e) => setFilters({ ...filters, maxCost: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl border border-gray-300"
            />
            <input
              type="number"
              placeholder="Min capacity (q)"
              value={filters.minCapacity}
              onChange={(e) => setFilters({ ...filters, minCapacity: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl border border-gray-300"
            />
          </div>

          {loading ? (
            <div className="card-surface p-8 text-center font-semibold text-gray-600">{t('loading')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {warehouses.map((w) => {
                const speech = `${w.name} in ${w.village}, ${w.district}, ${w.distanceKm} kilometers away. Storage cost is ${w.monthly_cost_per_quintal} rupees per quintal per month. Available capacity ${w.available_capacity} quintals.`;
                return (
                  <div key={w.id} className="card-surface p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-xl font-extrabold text-gray-900">{w.name}</h2>
                          <div className="text-sm text-gray-600 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-4 h-4 text-emerald-700" />
                            {w.village}, {w.district} • {w.distanceKm} km
                          </div>
                        </div>
                        <ListenButton text={speech} />
                      </div>

                      <div className="mt-2 inline-block text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                        {w.wdra_label}
                      </div>

                      <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                          <div className="text-xs text-gray-600">Storage Cost</div>
                          <div className="text-xl font-extrabold text-emerald-700">
                            {formatINR(w.monthly_cost_per_quintal)}/q/mo
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                          <div className="text-xs text-gray-600">Available Capacity</div>
                          <div className="text-xl font-extrabold text-gray-900">
                            {w.available_capacity} / {w.capacity} q
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 text-sm text-gray-700 space-y-1">
                        <div>
                          <strong>Type:</strong> {w.storage_type}
                        </div>
                        <div>
                          <strong>Supported Crops:</strong> {w.supported_crops}
                        </div>
                        <div>
                          <strong>Contact:</strong> {w.contact_phone}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBookTarget(w)}
                      className="touch-btn w-full bg-emerald-700 hover:bg-emerald-800 text-white"
                    >
                      {t('storage.bookStorage')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SELL TODAY VS STORE & WAIT ESTIMATOR */}
      {tab === 'compare' && (
        <div className="space-y-4">
          <form onSubmit={handleCompare} className="card-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Crop</label>
              <select
                value={compareForm.cropId}
                onChange={(e) => setCompareForm({ ...compareForm, cropId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
              >
                {crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {localizeCrop(c.name)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Quantity (q)</label>
              <input
                type="number"
                min="1"
                required
                value={compareForm.quantity}
                onChange={(e) => setCompareForm({ ...compareForm, quantity: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Current Price (₹/q)</label>
              <input
                type="number"
                min="100"
                required
                value={compareForm.currentPrice}
                onChange={(e) => setCompareForm({ ...compareForm, currentPrice: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Expected Future Price (₹/q)</label>
              <input
                type="number"
                min="100"
                required
                value={compareForm.expectedFuturePrice}
                onChange={(e) => setCompareForm({ ...compareForm, expectedFuturePrice: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Storage Duration</label>
              <select
                value={compareForm.storageMonths}
                onChange={(e) => setCompareForm({ ...compareForm, storageMonths: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
              >
                <option value="1">1 Month</option>
                <option value="2">2 Months</option>
                <option value="3">3 Months</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Storage Cost (₹/q/month)</label>
              <input
                type="number"
                min="0"
                required
                value={compareForm.monthlyStorageCost}
                onChange={(e) => setCompareForm({ ...compareForm, monthlyStorageCost: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button type="submit" disabled={busy} className="touch-btn w-full bg-emerald-700 text-white">
                Compare Sell Today vs Store & Wait
              </button>
            </div>
          </form>

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <span>{t('storage.futureDisclaimer')}</span>
          </div>

          {compareResult && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="card-surface p-5">
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-100 text-gray-800">
                  Option 1: Sell Today (Actual Current Estimate)
                </span>
                <div className="text-3xl font-extrabold text-gray-900 mt-3">
                  {formatINR(compareResult.sellToday.estimatedNetProfit)}
                </div>
                <div className="text-sm text-gray-600 mt-2 space-y-1">
                  <div>Gross Sale Value: {formatINR(compareResult.sellToday.grossSaleValue)}</div>
                  <div>Estimated Selling Costs: -{formatINR(compareResult.sellToday.estimatedSellingCosts)}</div>
                </div>
              </div>

              <div className="card-surface p-5 border-2 border-emerald-600 bg-emerald-50/40">
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-200 text-amber-950">
                  Option 2: Store & Sell Later (Future Estimate)
                </span>
                <div className="text-3xl font-extrabold text-emerald-700 mt-3">
                  {formatINR(compareResult.storeAndWait.estimatedFutureNetProfit)}
                </div>
                <div className="text-sm text-gray-700 mt-2 space-y-1">
                  <div>Future Gross Sale: {formatINR(compareResult.storeAndWait.futureGrossSaleValue)}</div>
                  <div>Total Storage Cost ({compareResult.storageMonths} mo): -{formatINR(compareResult.storeAndWait.totalStorageCost)}</div>
                  <div>Estimated Selling Costs: -{formatINR(compareResult.storeAndWait.estimatedFutureSellingCosts)}</div>
                </div>
                <div className="mt-3 pt-3 border-t border-emerald-200 text-sm font-bold text-emerald-900">
                  Difference vs Selling Today:{' '}
                  <span className={compareResult.difference >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                    {compareResult.difference >= 0 ? '+' : ''}
                    {formatINR(compareResult.difference)}
                  </span>
                  <div className="text-xs text-gray-700 mt-1">
                    Break-even future price needed: <strong>{formatINR(compareResult.breakEvenFuturePrice)}/q</strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY WAREHOUSE RECEIPTS WALLET & PLEDGE LOAN ESTIMATOR */}
      {tab === 'receipts' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold flex items-center justify-between flex-wrap gap-2">
            <span>{t('storage.receiptDisclaimer')}</span>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold">Illustrative LTV %:</label>
              <select
                value={ltvPct}
                onChange={(e) => setLtvPct(Number(e.target.value))}
                className="px-2 py-1 rounded-lg border border-amber-300 bg-white text-sm"
              >
                <option value={60}>60%</option>
                <option value={70}>70% (Standard Demo)</option>
                <option value={75}>75%</option>
              </select>
            </div>
          </div>

          {receipts.length === 0 ? (
            <div className="card-surface p-8 text-center text-gray-600">
              No warehouse receipts yet. Book storage in the Nearby Warehouses tab!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {receipts.map((r) => {
                const estLoan = Math.round(r.estimated_crop_value * (ltvPct / 100));
                const speech = `Digital Demo Warehouse Receipt ${r.receipt_id}. ${r.quantity} quintals of ${r.crop_name} at ${r.warehouse_name}. Status ${r.status}. Estimated crop value ${r.estimated_crop_value} rupees. Illustrative loan estimate at ${ltvPct} percent is ${estLoan} rupees.`;
                return (
                  <div key={r.id} className="card-surface p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-gray-200 pb-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-lg text-gray-900">{r.receipt_id}</span>
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                              r.status === 'STORED' || r.status === 'DEPOSITED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.status === 'RELEASED'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-emerald-800 mt-0.5">
                          {localizeCrop(r.crop_name)} • {r.quantity} q ({r.grade})
                        </div>
                        <div className="text-xs text-gray-600">
                          {r.warehouse_name} ({r.warehouse_village}) • Farmer: {r.farmer_name}
                        </div>
                      </div>
                      <ListenButton text={speech} />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <div>
                        <span className="text-gray-500">Storage Start:</span>{' '}
                        <strong>{formatDate(r.storage_start_date, language)}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Valid Until:</span>{' '}
                        <strong>{formatDate(r.valid_until, language)}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Moisture:</span> <strong>{r.moisture_status}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Quality:</span> <strong>{r.quality_status}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Storage Rate:</span>{' '}
                        <strong>{formatINR(r.storage_cost_per_quintal)}/q/mo</strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Est. Crop Value:</span>{' '}
                        <strong>{formatINR(r.estimated_crop_value)}</strong>
                      </div>
                    </div>

                    {/* Instant Pledge-Loan Estimator */}
                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-blue-950 flex items-center gap-1.5">
                          <Landmark className="w-4 h-4 text-blue-700" />
                          Instant Pledge-Loan Estimator ({ltvPct}% LTV)
                        </span>
                        <span className="text-xl font-extrabold text-blue-900">{formatINR(estLoan)}</span>
                      </div>
                      <p className="text-[11px] text-blue-900">{t('storage.loanDisclaimer')}</p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleLoanEnquiry(r.id)}
                        className="touch-btn bg-white hover:bg-blue-100 text-blue-900 border border-blue-300 text-xs px-3 py-2 w-full"
                      >
                        {t('storage.loanInfo')} (Enquiry Only — No Aadhaar/Bank Details)
                      </button>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2">
                      {r.status === 'BOOKED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleConfirmDeposit(r.id)}
                          className="touch-btn flex-1 bg-amber-400 hover:bg-amber-300 text-emerald-950 text-sm"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {t('storage.confirmDeposit')}
                        </button>
                      )}
                      {['DEPOSITED', 'STORED'].includes(r.status) && r.available_to_list > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleListForBidding(r.id)}
                          className="touch-btn flex-1 bg-emerald-700 hover:bg-emerald-800 text-white text-sm"
                        >
                          <Gavel className="w-4 h-4" />
                          {t('storage.listForBidding')}
                        </button>
                      )}
                      {r.available_to_list <= 0 && (
                        <div className="w-full text-center text-xs font-bold text-blue-800 bg-blue-50 py-2 rounded-xl">
                          Already listed or released for bidding (double-selling prevented)
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-gray-500 text-center">{t('storage.receiptDisclaimer')}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Book Storage Modal */}
      {bookTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleBookStorage} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <h2 className="text-xl font-extrabold text-gray-900">Book Storage at {bookTarget.name}</h2>
            <p className="text-sm text-gray-600">
              Rate: <strong>{formatINR(bookTarget.monthly_cost_per_quintal)}/q/month</strong> • Available:{' '}
              <strong>{bookTarget.available_capacity} q</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Crop</label>
                <select
                  value={bookForm.cropId}
                  onChange={(e) => setBookForm({ ...bookForm, cropId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                >
                  {crops.map((c) => (
                    <option key={c.id} value={c.id}>
                      {localizeCrop(c.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Grade</label>
                <select
                  value={bookForm.grade}
                  onChange={(e) => setBookForm({ ...bookForm, grade: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                >
                  <option value="Grade A">Grade A</option>
                  <option value="Grade B">Grade B</option>
                  <option value="Grade C">Grade C</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Quantity (q)</label>
                <input
                  type="number"
                  min="1"
                  max={bookTarget.available_capacity}
                  required
                  value={bookForm.quantity}
                  onChange={(e) => setBookForm({ ...bookForm, quantity: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Duration</label>
                <select
                  value={bookForm.months}
                  onChange={(e) => setBookForm({ ...bookForm, months: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                >
                  <option value="1">1 Month</option>
                  <option value="2">2 Months</option>
                  <option value="3">3 Months</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookTarget(null)} className="touch-btn bg-gray-100 text-gray-800">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="touch-btn bg-emerald-700 text-white">
                Confirm Demo Booking
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
