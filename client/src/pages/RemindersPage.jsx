import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Plus, Trash2, CheckCircle2, Edit3, RefreshCw, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatINR } from '../utils/format';
import ListenButton from '../components/ListenButton';

export default function RemindersPage() {
  const { t, localizeCrop, language, showToast } = useApp();

  const [reminders, setReminders] = useState([]);
  const [logs, setLogs] = useState([]);
  const [crops, setCrops] = useState([]);
  const [mandis, setMandis] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    reminderType: 'TARGET_PRICE_ALERT',
    title: '',
    description: '',
    cropId: 1,
    mandiId: 2,
    targetPrice: '2500',
    condition: 'ABOVE',
    smsEnabled: true,
    whatsappEnabled: true,
    voiceEnabled: false,
  });

  const loadData = useCallback(async () => {
    try {
      const [rRes, cRes, mRes] = await Promise.all([api.get('/reminders'), api.get('/crops'), api.get('/mandis')]);
      setReminders(rRes.data?.data?.reminders || []);
      setLogs(rRes.data?.data?.notificationLogs || []);
      setCrops(cRes.data?.data?.crops || []);
      setMandis(mRes.data?.data?.mandis || []);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveReminder = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        ...form,
        cropId: form.cropId ? Number(form.cropId) : null,
        mandiId: form.mandiId ? Number(form.mandiId) : null,
        targetPrice: form.reminderType === 'TARGET_PRICE_ALERT' ? Number(form.targetPrice) : null,
      };
      if (editingId) {
        await api.put(`/reminders/${editingId}`, payload);
        showToast('Reminder updated!');
      } else {
        await api.post('/reminders', payload);
        showToast('Reminder created!');
      }
      setShowModal(false);
      setEditingId(null);
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckTargetPrices = async () => {
    setBusy(true);
    try {
      const res = await api.post('/reminders/check-target-prices');
      showToast(res.data?.message || 'Checked target prices');
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async (id) => {
    try {
      await api.post(`/reminders/${id}/complete`);
      showToast('Reminder marked completed');
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this reminder?')) return;
    try {
      await api.delete(`/reminders/${id}`);
      showToast('Reminder deleted');
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      reminderType: r.reminder_type,
      title: r.title,
      description: r.description || '',
      cropId: r.crop_id || 1,
      mandiId: r.mandi_id || 2,
      targetPrice: r.target_price ? String(r.target_price) : '2500',
      condition: r.condition || 'ABOVE',
      smsEnabled: Boolean(r.sms_enabled),
      whatsappEnabled: Boolean(r.whatsapp_enabled),
      voiceEnabled: Boolean(r.voice_enabled),
    });
    setShowModal(true);
  };

  const triggeredList = reminders.filter((r) => r.status === 'TRIGGERED');
  const activeList = reminders.filter((r) => r.status === 'ACTIVE');
  const completedList = reminders.filter((r) => r.status === 'COMPLETED');

  const renderSection = (title, items, badgeColor) => (
    <div className="card-surface p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-gray-900">{title}</h2>
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${badgeColor}`}>{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-gray-500">None in this category.</p>
      ) : (
        <div className="space-y-3">
          {items.map((r) => {
            const speech = `${r.title}. ${r.description || ''} Status: ${r.status}.`;
            return (
              <div key={r.id} className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {r.reminder_type.replace(/_/g, ' ')}
                      </span>
                      {r.target_price && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          Target: {r.condition} {formatINR(r.target_price)}/q
                        </span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-gray-900 text-base mt-1">{r.title}</h3>
                    {r.description && <p className="text-sm text-gray-600">{r.description}</p>}
                    {r.triggered_message && (
                      <p className="text-sm font-semibold text-red-700 mt-1">{r.triggered_message}</p>
                    )}
                    <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-2">
                      <span>Date: {formatDateTime(r.trigger_at || r.created_at, language)}</span>
                      {Boolean(r.sms_enabled) && <span>• SMS (Simulated)</span>}
                      {Boolean(r.whatsapp_enabled) && <span>• WhatsApp (Simulated)</span>}
                      {Boolean(r.voice_enabled) && <span>• Voice Call (Simulated)</span>}
                    </div>
                  </div>
                  <ListenButton text={speech} />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {r.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => handleComplete(r.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t('reminders.markDone')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Bell className="w-7 h-7 text-emerald-700" />
              {t('reminders.title')}
            </h1>
            <p className="text-gray-600 mt-1">{t('reminders.subtitle')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckTargetPrices}
              className="touch-btn bg-amber-400 hover:bg-amber-300 text-emerald-950 text-sm"
            >
              <RefreshCw className="w-4 h-4" />
              {t('reminders.checkPrices')}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({
                  reminderType: 'TARGET_PRICE_ALERT',
                  title: 'Notify when Onion crosses ₹2,400/q',
                  description: 'Alert me to sell or publish lot.',
                  cropId: 1,
                  mandiId: 2,
                  targetPrice: '2400',
                  condition: 'ABOVE',
                  smsEnabled: true,
                  whatsappEnabled: true,
                  voiceEnabled: false,
                });
                setShowModal(true);
              }}
              className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white text-sm"
            >
              <Plus className="w-4 h-4" />
              {t('reminders.addReminder')}
            </button>
          </div>
        </div>

        <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t('reminders.simulatedChannels')}</span>
        </div>
      </div>

      {loading ? (
        <div className="card-surface p-8 text-center font-semibold text-gray-600">{t('loading')}</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {renderSection('Triggered Alerts', triggeredList, 'bg-red-100 text-red-800')}
          {renderSection('Active Reminders', activeList, 'bg-emerald-100 text-emerald-800')}
          {renderSection('Completed Reminders', completedList, 'bg-gray-200 text-gray-800')}

          {/* Simulated Notification History */}
          <div className="card-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-gray-900">Simulated Notification Dispatch Log</h2>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                Simulated Only
              </span>
            </div>
            {logs.length === 0 ? (
              <p className="text-sm text-gray-500">
                Tap “Check Target Prices Now” to evaluate active price alerts against illustrative market prices.
              </p>
            ) : (
              <div className="space-y-2">
                {logs.map((l) => (
                  <div key={l.id} className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs">
                    <div className="font-bold text-amber-950">
                      {l.channel} • {formatDateTime(l.created_at, language)}
                    </div>
                    <div className="text-gray-700 mt-0.5">{l.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Reminder Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveReminder} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-extrabold text-gray-900">
              {editingId ? 'Edit Reminder' : t('reminders.addReminder')}
            </h2>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Reminder Type</label>
              <select
                value={form.reminderType}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, reminderType: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
              >
                <option value="TARGET_PRICE_ALERT">Target Price Alert</option>
                <option value="GROUP_PICKUP">Group Pickup Reminder</option>
                <option value="TRUCK_DISPATCH">Truck Dispatch Reminder</option>
                <option value="NEW_BUYER_BID">New Buyer Bid Alert</option>
                <option value="PAYMENT_CONFIRMATION">Payment Confirmation Alert</option>
                <option value="WAREHOUSE_EXPIRY">Warehouse Expiry Reminder</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>

            {form.reminderType === 'TARGET_PRICE_ALERT' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Crop</label>
                  <select
                    value={form.cropId}
                    onChange={(e) => setForm({ ...form, cropId: e.target.value })}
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
                  <label className="block text-sm font-bold text-gray-700 mb-1">Mandi</label>
                  <select
                    value={form.mandiId}
                    onChange={(e) => setForm({ ...form, mandiId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                  >
                    {mandis.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Condition</label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                  >
                    <option value="ABOVE">Crosses Above</option>
                    <option value="BELOW">Drops Below</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Target Price (₹/q)</label>
                  <input
                    type="number"
                    required
                    min="100"
                    value={form.targetPrice}
                    onChange={(e) => setForm({ ...form, targetPrice: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300"
              />
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
              <div className="text-xs font-bold uppercase text-gray-600">
                Notification Channels (Simulated for Demo)
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.smsEnabled}
                  onChange={(e) => setForm({ ...form, smsEnabled: e.target.checked })}
                  className="w-4 h-4"
                />
                SMS Alert (Simulated)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.whatsappEnabled}
                  onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked })}
                  className="w-4 h-4"
                />
                WhatsApp Message (Simulated)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.voiceEnabled}
                  onChange={(e) => setForm({ ...form, voiceEnabled: e.target.checked })}
                  className="w-4 h-4"
                />
                Automated Voice Call (Simulated)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="touch-btn bg-gray-100 text-gray-800">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="touch-btn bg-emerald-700 text-white">
                Save Reminder
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
