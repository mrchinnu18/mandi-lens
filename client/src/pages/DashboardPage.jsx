import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calculator,
  Users,
  Gavel,
  Warehouse,
  Bell,
  TrendingUp,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR, formatDateTime } from '../utils/format';
import ListenButton from '../components/ListenButton';

export default function DashboardPage() {
  const { user, t, localizeCrop, language } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('/dashboard', { params: { village: user?.village || 'Niphad' } })
      .then((res) => {
        if (active) {
          setData(res.data.data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.village, user?.id]);

  if (loading) {
    return (
      <div className="card-surface p-8 text-center text-gray-600 font-semibold">{t('loading')}</div>
    );
  }

  if (error) {
    return (
      <div className="card-surface p-6 bg-red-50 border-red-200 text-red-800 flex items-center gap-3">
        <AlertCircle className="w-6 h-6 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const rec = data?.recommendedOption;

  return (
    <div className="space-y-5">
      {/* Welcome & Quick Action Grid */}
      <div className="card-surface p-5 bg-gradient-to-br from-emerald-900 to-emerald-800 text-white border-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-bold mb-2">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {data?.village}, Maharashtra • {t('demoDataBadge')}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              {t('welcome')}, {user ? user.display_name : 'Kisan'}
            </h1>
            <p className="text-emerald-100 mt-1 text-base">{t('dashboard.title')}</p>
          </div>
          {rec && (
            <div className="bg-white/10 backdrop-blur rounded-2xl p-4 border border-white/20 min-w-[260px]">
              <div className="text-xs uppercase tracking-wider text-emerald-200 font-bold">
                {t('dashboard.recommendedMandi')} (20q {localizeCrop('Onion')})
              </div>
              <div className="text-xl font-extrabold text-white mt-0.5">{rec.name}</div>
              <div className="text-3xl font-extrabold text-amber-300 mt-1">
                {formatINR(rec.netTakeHome)}
              </div>
              <div className="text-xs text-emerald-100">
                {t('dashboard.bestNetRealization')} • {formatINR(rec.netPerQuintal)}/q ({rec.distanceKm} km)
              </div>
            </div>
          )}
        </div>

        {/* 4 Simple Farmer Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <Link
            to="/mandis"
            className="touch-btn bg-white text-emerald-900 hover:bg-emerald-50 justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-700" />
              {t('dashboard.openCalculator')}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/groups"
            className="touch-btn bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-500 justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-300" />
              {t('dashboard.openGroups')}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/bidding"
            className="touch-btn bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-500 justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <Gavel className="w-5 h-5 text-amber-300" />
              {t('dashboard.openBidding')}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/storage"
            className="touch-btn bg-amber-400 hover:bg-amber-300 text-emerald-950 justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <Warehouse className="w-5 h-5" />
              {t('dashboard.openStorage')}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Key Operational Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/groups" className="card-surface p-4 hover:border-emerald-500 transition">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-gray-600">{t('dashboard.activeGroups')}</span>
            <Users className="w-5 h-5 text-emerald-700" />
          </div>
          <div className="text-3xl font-extrabold text-gray-900 mt-2">{data?.activeGroups?.c || 0}</div>
          <div className="text-sm text-emerald-700 font-semibold mt-1">
            {data?.activeGroups?.qty || 0} {t('dashboard.quintals')} pooled
          </div>
        </Link>

        <Link to="/bidding" className="card-surface p-4 hover:border-emerald-500 transition">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-gray-600">{t('dashboard.incomingBids')}</span>
            <Gavel className="w-5 h-5 text-emerald-700" />
          </div>
          <div className="text-3xl font-extrabold text-gray-900 mt-2">{data?.incomingBids || 0}</div>
          <div className="text-sm text-emerald-700 font-semibold mt-1">
            {data?.openLots || 0} open lots active
          </div>
        </Link>

        <Link to="/storage" className="card-surface p-4 hover:border-emerald-500 transition">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-gray-600">{t('dashboard.storedCrops')}</span>
            <Warehouse className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-3xl font-extrabold text-gray-900 mt-2">
            {data?.storedCropSummary?.total_quintals || 0} q
          </div>
          <div className="text-sm text-gray-600 mt-1">
            {data?.storedCropSummary?.count || 0} demo receipt(s)
          </div>
        </Link>

        <Link to="/reminders" className="card-surface p-4 hover:border-emerald-500 transition">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-gray-600">{t('dashboard.upcomingReminders')}</span>
            <Bell className="w-5 h-5 text-orange-600" />
          </div>
          <div className="text-3xl font-extrabold text-gray-900 mt-2">
            {data?.upcomingReminders?.length || 0}
          </div>
          <div className="text-sm text-orange-700 font-semibold mt-1">Active & triggered alerts</div>
        </Link>
      </div>

      {/* Market Highlights + Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card-surface p-5">
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-gray-900">{t('dashboard.marketHighlights')}</h2>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
              Illustrative Demo Market Data
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(data?.marketHighlights || []).map((item) => {
              const speech = `${localizeCrop(item.crop_name)} top modal price at ${item.mandi_name} is ${item.modal_price} rupees per quintal.`;
              return (
                <div key={item.crop_name} className="p-4 rounded-xl bg-[#f7faf6] border border-emerald-100 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-gray-900 text-lg">{localizeCrop(item.crop_name)}</div>
                    <div className="text-sm text-gray-600">{item.mandi_name} (Grade A)</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {item.source} • {formatDateTime(item.updated_at, language)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-emerald-700">{formatINR(item.modal_price)}/q</div>
                    <ListenButton text={speech} className="mt-1.5" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900">{t('dashboard.upcomingReminders')}</h2>
            <Link to="/reminders" className="text-sm font-bold text-emerald-700 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-2.5">
            {(data?.upcomingReminders || []).length === 0 ? (
              <p className="text-sm text-gray-500">No active alerts right now.</p>
            ) : (
              data.upcomingReminders.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-gray-900">{r.title}</span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                        r.status === 'TRIGGERED' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{r.description}</p>
                </div>
              ))
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-gray-200 flex items-center gap-2 text-xs text-gray-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{t('calculator.disclaimer')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
