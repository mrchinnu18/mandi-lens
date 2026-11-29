import React, { useState, useEffect, useCallback } from 'react';
import { Calculator, MapPin, Truck, ShieldCheck, AlertTriangle, ArrowUpDown, TrendingUp } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR, formatDateTime } from '../utils/format';
import ListenButton from '../components/ListenButton';

export default function MandisCalculatorPage() {
  const { t, localizeCrop, language, mode, speak, calculatorDraft, setCalculatorDraft, setLastCalculationSummary } =
    useApp();

  const [villages, setVillages] = useState([]);
  const [crops, setCrops] = useState([]);
  const [form, setForm] = useState({
    village: calculatorDraft.village || 'Niphad',
    crop: calculatorDraft.crop || 'Onion',
    grade: calculatorDraft.grade || 'Grade A',
    quantity: calculatorDraft.quantity || '20',
    transportType: calculatorDraft.transportType || 'Shared FPO Truck',
    sortBy: 'net_realization',
  });

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/villages'), api.get('/crops')])
      .then(([vRes, cRes]) => {
        setVillages(vRes.data?.data?.villages || []);
        setCrops(cRes.data?.data?.crops || []);
      })
      .catch(() => {});
  }, []);

  const runCalculation = useCallback(
    async (payload) => {
      const qtyNum = Number(payload.quantity);
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
        setError('Please enter a valid crop quantity (greater than 0 quintals).');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const res = await api.post('/calculate-net-profit', {
          village: payload.village,
          crop: payload.crop,
          grade: payload.grade,
          quantity: qtyNum,
          transportType: payload.transportType,
          sortBy: payload.sortBy,
        });
        const data = res.data.data;
        setResult(data);
        setLastCalculationSummary(data.summary);
        if (mode === 'voice' && data.summary?.bestNetOption && payload.speakOnResult) {
          const b = data.summary.bestNetOption;
          speak(
            `Best option is ${b.name}, ${b.distanceKm} kilometers away. Estimated net take-home is ${b.netTakeHome} rupees, or ${b.netPerQuintal} rupees per quintal.`
          );
        }
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [setLastCalculationSummary]
  );

  // Sync if Voice Assistant populated calculatorDraft
  useEffect(() => {
    if (calculatorDraft.autoRunSignal > 0) {
      const updated = {
        ...form,
        village: calculatorDraft.village || form.village,
        crop: calculatorDraft.crop || form.crop,
        grade: calculatorDraft.grade || form.grade,
        quantity: calculatorDraft.quantity || form.quantity,
        transportType: calculatorDraft.transportType || form.transportType,
      };
      setForm(updated);
      if (updated.quantity) {
        runCalculation(updated);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculatorDraft.autoRunSignal]);

  // Initial load calculation
  useEffect(() => {
    runCalculation({ ...form, speakOnResult: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    setCalculatorDraft((prev) => ({
      ...prev,
      village: form.village,
      crop: form.crop,
      grade: form.grade,
      quantity: form.quantity,
      transportType: form.transportType,
    }));
    runCalculation({ ...form, speakOnResult: true });
  };

  const handleSortChange = (nextSort) => {
    const updated = { ...form, sortBy: nextSort };
    setForm(updated);
    runCalculation(updated);
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Calculator className="w-7 h-7 text-emerald-700" />
              {t('calculator.title')}
            </h1>
            <p className="text-gray-600 mt-1">{t('calculator.subtitle')}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
            Illustrative Demo Market Data
          </span>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">{t('calculator.villageLabel')}</label>
            <input
              list="mh-villages"
              value={form.village}
              onChange={(e) => setForm({ ...form, village: e.target.value })}
              required
              className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white"
            />
            <datalist id="mh-villages">
              {villages.map((v) => (
                <option key={v.id} value={v.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">{t('calculator.cropLabel')}</label>
            <select
              value={form.crop}
              onChange={(e) => setForm({ ...form, crop: e.target.value })}
              className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white"
            >
              {(crops.length ? crops : [{ name: 'Onion' }, { name: 'Tomato' }, { name: 'Soybean' }, { name: 'Wheat' }]).map(
                (c) => (
                  <option key={c.name} value={c.name}>
                    {localizeCrop(c.name)}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">{t('calculator.gradeLabel')}</label>
            <select
              value={form.grade}
              onChange={(e) => setForm({ ...form, grade: e.target.value })}
              className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white"
            >
              <option value="Grade A">{t('grades.Grade A')}</option>
              <option value="Grade B">{t('grades.Grade B')}</option>
              <option value="Grade C">{t('grades.Grade C')}</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">{t('calculator.quantityLabel')}</label>
            <input
              type="number"
              min="1"
              max="5000"
              step="0.5"
              required
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">{t('calculator.transportLabel')}</label>
            <select
              value={form.transportType}
              onChange={(e) => setForm({ ...form, transportType: e.target.value })}
              className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white"
            >
              <option value="Own Vehicle">{t('transport.Own Vehicle')}</option>
              <option value="Mini-Truck">{t('transport.Mini-Truck')}</option>
              <option value="Shared FPO Truck">{t('transport.Shared FPO Truck')}</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white px-6"
            >
              <Calculator className="w-5 h-5" />
              {loading ? t('loading') : t('calculator.calculateBtn')}
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-gray-600 flex items-center gap-1">
                <ArrowUpDown className="w-4 h-4" /> Sort:
              </span>
              {[
                { key: 'net_realization', label: t('calculator.sortNet') },
                { key: 'distance', label: t('calculator.sortDistance') },
                { key: 'headline_price', label: t('calculator.sortHeadline') },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => handleSortChange(s.key)}
                  className={`px-3.5 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                    form.sortBy === s.key
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </form>

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 font-semibold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Highest Headline Price vs Highest Actual Take-Home Comparison */}
      {result?.summary?.bestNetOption && result?.summary?.highestHeadlineOption && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card-surface p-5 border-2 border-emerald-500 bg-emerald-50/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-200 px-2.5 py-1 rounded-full">
                {t('calculator.bestTakeHomeTitle')}
              </span>
              <ListenButton
                text={`Best actual take-home is at ${result.summary.bestNetOption.name}. Estimated net profit is ${result.summary.bestNetOption.netTakeHome} rupees, or ${result.summary.bestNetOption.netPerQuintal} rupees per quintal.`}
              />
            </div>
            <div className="text-xl font-extrabold text-gray-900 mt-2">{result.summary.bestNetOption.name}</div>
            <div className="text-4xl font-extrabold text-emerald-700 mt-1">
              {formatINR(result.summary.bestNetOption.netTakeHome)}
            </div>
            <div className="text-sm text-gray-700 mt-1">
              {formatINR(result.summary.bestNetOption.netPerQuintal)}/q net • Headline:{' '}
              {formatINR(result.summary.bestNetOption.headlinePrice)}/q • {result.summary.bestNetOption.distanceKm} km
            </div>
          </div>

          <div className="card-surface p-5 bg-amber-50/60 border border-amber-300">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900 bg-amber-200 px-2.5 py-1 rounded-full">
                {t('calculator.highestHeadlineTitle')}
              </span>
              <TrendingUp className="w-5 h-5 text-amber-700" />
            </div>
            <div className="text-xl font-extrabold text-gray-900 mt-2">
              {result.summary.highestHeadlineOption.name}
            </div>
            <div className="text-3xl font-extrabold text-gray-900 mt-1">
              {formatINR(result.summary.highestHeadlineOption.headlinePrice)}/q
            </div>
            <div className="text-sm text-gray-700 mt-1">
              Actual Net Take-Home: <strong>{formatINR(result.summary.highestHeadlineOption.netTakeHome)}</strong> •{' '}
              {result.summary.highestHeadlineOption.distanceKm} km
              {result.summary.netAdvantageVsHighestHeadline > 0 && (
                <span className="block text-emerald-800 font-bold mt-1">
                  Choosing {result.summary.bestNetOption.name} saves you{' '}
                  {formatINR(result.summary.netAdvantageVsHighestHeadline)} more net cash!
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Disclaimer 1 */}
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold flex items-center gap-2">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
        <span>{t('calculator.disclaimer')}</span>
      </div>

      {/* Ranked Mandi & Direct Buyer Results */}
      <div className="space-y-4">
        {(result?.results || []).map((opt, idx) => {
          const speechSummary = `${opt.name}, ${opt.distanceKm} kilometers away. Headline price ${opt.headlinePrice} rupees per quintal. Estimated net take-home for ${result.quantity} quintals is ${opt.netTakeHome} rupees, or ${opt.netPerQuintal} rupees per quintal. Data source: ${opt.source}.`;
          return (
            <div
              key={opt.optionId}
              className={`card-surface p-5 ${
                idx === 0 && form.sortBy === 'net_realization' ? 'border-2 border-emerald-600' : ''
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
                      #{idx + 1}
                    </span>
                    <h3 className="text-xl font-extrabold text-gray-900">{opt.name}</h3>
                    {opt.channelType === 'DIRECT_BUYER' ? (
                      opt.isVerifiedBuyer ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {t('calculator.verifiedBuyer')}
                        </span>
                      ) : (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-200 text-gray-800">
                          {t('calculator.unverifiedBuyer')}
                        </span>
                      )
                    ) : (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
                        APMC Mandi
                      </span>
                    )}
                    {opt.pickupIncluded && (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                        Free Farm Pickup
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-sm text-gray-600 mt-1.5 flex-wrap">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-4 h-4 text-emerald-700" />
                      {opt.distanceKm} km • {opt.district}
                    </span>
                    <span>
                      {localizeCrop(opt.crop)} • {opt.grade}
                    </span>
                    <span className="flex items-center gap-1">
                      <Truck className="w-4 h-4" />
                      {t(`transport.${result.transportType}`)}
                    </span>
                  </div>
                </div>

                <div className="md:text-right">
                  <div className="text-xs font-bold uppercase text-gray-500">{t('calculator.netTakeHome')}</div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-emerald-700">
                    {formatINR(opt.netTakeHome)}
                  </div>
                  <div className="text-sm font-bold text-emerald-800">
                    {formatINR(opt.netPerQuintal)} / quintal net
                  </div>
                </div>
              </div>

              {/* Financial Breakdown Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4 pt-4 border-t border-gray-200 text-sm">
                <div className="p-2.5 rounded-xl bg-gray-50">
                  <div className="text-xs text-gray-500">{t('calculator.headlinePrice')}</div>
                  <div className="font-bold text-gray-900">{formatINR(opt.headlinePrice)}/q</div>
                </div>
                <div className="p-2.5 rounded-xl bg-gray-50">
                  <div className="text-xs text-gray-500">{t('calculator.grossValue')}</div>
                  <div className="font-bold text-gray-900">{formatINR(opt.grossValue)}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-red-50/70">
                  <div className="text-xs text-red-700">{t('calculator.transportCost')}</div>
                  <div className="font-bold text-red-800">-{formatINR(opt.transportCost)}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-red-50/70">
                  <div className="text-xs text-red-700">{t('calculator.hamaliCost')}</div>
                  <div className="font-bold text-red-800">-{formatINR(opt.hamaliCost)}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-red-50/70">
                  <div className="text-xs text-red-700">{t('calculator.tolaiCost')}</div>
                  <div className="font-bold text-red-800">-{formatINR(opt.tolaiCost)}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-red-50/70">
                  <div className="text-xs text-red-700">
                    {t('calculator.adatFee')} ({opt.adatFeePct}%)
                  </div>
                  <div className="font-bold text-red-800">-{formatINR(opt.adatFee)}</div>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                <div>
                  <strong>{t('calculator.source')}:</strong> {opt.source} • <strong>{t('calculator.updatedAt')}:</strong>{' '}
                  {formatDateTime(opt.updatedAt, language)}
                </div>
                <ListenButton text={speechSummary} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
