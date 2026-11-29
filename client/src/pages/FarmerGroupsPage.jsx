import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Plus, Truck, CheckCircle2, Send, Search, AlertCircle } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR } from '../utils/format';
import ListenButton from '../components/ListenButton';

export default function FarmerGroupsPage() {
  const { t, localizeCrop, showToast, user } = useApp();
  const navigate = useNavigate();

  const [groups, setGroups] = useState([]);
  const [crops, setCrops] = useState([]);
  const [villageFilter, setVillageFilter] = useState('');
  const [cropFilter, setCropFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selected group for Transport Comparison & Payout Split drawer
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [transportData, setTransportData] = useState(null);
  const [payoutData, setPayoutData] = useState(null);

  // Create Group Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    village: user?.village || 'Niphad',
    cropId: 1,
    targetQuantity: '100',
    minGrade: 'Grade A',
    description: '',
    initialPledge: '20',
  });

  // Join Group Modal
  const [joinTargetGroup, setJoinTargetGroup] = useState(null);
  const [pledgeQty, setPledgeQty] = useState('20');
  const [submitting, setSubmitting] = useState(false);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (villageFilter.trim()) params.village = villageFilter.trim();
      if (cropFilter) params.cropId = cropFilter;
      const [gRes, cRes] = await Promise.all([api.get('/groups', { params }), api.get('/crops')]);
      const list = gRes.data?.data?.groups || [];
      setGroups(list);
      setCrops(cRes.data?.data?.crops || []);
      if (!selectedGroupId && list.length > 0) {
        setSelectedGroupId(list[0].id);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [villageFilter, cropFilter, selectedGroupId]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const loadGroupAnalytics = useCallback(async (groupId) => {
    if (!groupId) return;
    try {
      const [tRes, pRes] = await Promise.all([
        api.get(`/groups/${groupId}/transport-comparison`),
        api.get(`/groups/${groupId}/payout-split`),
      ]);
      setTransportData(tRes.data?.data);
      setPayoutData(pRes.data?.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (selectedGroupId) loadGroupAnalytics(selectedGroupId);
  }, [selectedGroupId, loadGroupAnalytics]);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/groups', {
        ...createForm,
        cropId: Number(createForm.cropId),
        targetQuantity: Number(createForm.targetQuantity),
        initialPledge: Number(createForm.initialPledge || 0),
      });
      showToast(res.data?.message || 'Farmer group created!');
      setShowCreateModal(false);
      setCreateForm({ ...createForm, name: '', description: '' });
      await fetchGroups();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinGroup = async (e) => {
    e.preventDefault();
    if (!joinTargetGroup) return;
    setSubmitting(true);
    try {
      const res = await api.post(`/groups/${joinTargetGroup.id}/join`, {
        pledgedQuantity: Number(pledgeQty),
      });
      showToast(res.data?.message || 'Joined group!');
      const gId = joinTargetGroup.id;
      setJoinTargetGroup(null);
      await fetchGroups();
      setSelectedGroupId(gId);
      await loadGroupAnalytics(gId);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishLot = async (group) => {
    setSubmitting(true);
    try {
      const res = await api.post(`/groups/${group.id}/publish-lot`);
      showToast(res.data?.message || 'Combined lot published to Live Bidding!');
      await fetchGroups();
      navigate('/bidding');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) || groups[0];

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Users className="w-7 h-7 text-emerald-700" />
              {t('groups.title')}
            </h1>
            <p className="text-gray-600 mt-1">{t('groups.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white shrink-0"
          >
            <Plus className="w-5 h-5" />
            {t('groups.createGroup')}
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <div className="relative">
            <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
              placeholder={t('groups.searchVillage')}
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-300 bg-white"
            />
          </div>
          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white"
          >
            <option value="">{t('groups.allCrops')}</option>
            {crops.map((c) => (
              <option key={c.id} value={c.id}>
                {localizeCrop(c.name)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
          <AlertCircle className="w-5 h-5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="card-surface p-8 text-center font-semibold text-gray-600">{t('loading')}</div>
      ) : groups.length === 0 ? (
        <div className="card-surface p-8 text-center text-gray-600">No farmer groups matched your search.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Group List */}
          <div className="lg:col-span-3 space-y-4">
            {groups.map((g) => {
              const speech = `${g.name} in ${g.village}. Crop: ${localizeCrop(g.crop_name)}. Pooled ${g.total_quantity} out of ${g.target_quantity} quintals with ${g.member_count} farmers. Estimated shared transport savings ${g.transport_summary.savings_percentage} percent.`;
              return (
                <div
                  key={g.id}
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`card-surface p-5 cursor-pointer transition ${
                    selectedGroup?.id === g.id ? 'border-2 border-emerald-600 bg-emerald-50/20' : 'hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xl font-extrabold text-gray-900">{g.name}</h2>
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            g.status === 'OPEN'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {g.status}
                        </span>
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        {g.village} • {localizeCrop(g.crop_name)} • Min {g.min_grade} • {g.member_count} {t('groups.members')}
                      </div>
                    </div>
                    <ListenButton text={speech} />
                  </div>

                  {g.description && <p className="text-sm text-gray-600 mt-2">{g.description}</p>}

                  {/* Progress bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-sm font-bold mb-1">
                      <span className="text-emerald-800">
                        {t('groups.pooledQty')}: {g.total_quantity} / {g.target_quantity} q
                      </span>
                      <span className="text-gray-600">
                        {t('groups.remainingQty')}: {g.remaining_quantity} q
                      </span>
                    </div>
                    <div className="w-full h-3.5 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${g.progress_percentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                      Shared FPO Truck Savings: ~{g.transport_summary.savings_percentage}% ({formatINR(g.transport_summary.savings)})
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {g.status === 'OPEN' && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setJoinTargetGroup(g);
                              setPledgeQty(String(Math.min(20, Math.max(1, g.remaining_quantity || 10))));
                            }}
                            className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white text-sm px-4"
                          >
                            {t('groups.joinGroup')}
                          </button>
                          <button
                            type="button"
                            disabled={submitting || g.total_quantity <= 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePublishLot(g);
                            }}
                            className="touch-btn bg-amber-400 hover:bg-amber-300 text-emerald-950 text-sm px-4"
                          >
                            <Send className="w-4 h-4" />
                            {t('groups.publishLot')}
                          </button>
                        </>
                      )}
                      {g.status === 'PUBLISHED' && (
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-800">
                          <CheckCircle2 className="w-4 h-4" />
                          Published in Live Bidding
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Panel: Transport Comparison & Transparent Payout Split */}
          <div className="lg:col-span-2 space-y-4">
            {selectedGroup && (
              <>
                <div className="card-surface p-5">
                  <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2 mb-3">
                    <Truck className="w-5 h-5 text-emerald-700" />
                    {t('groups.transportComparison')}
                  </h3>
                  {transportData && (
                    <div className="space-y-3 text-sm">
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex justify-between">
                        <span>{t('groups.soloCost')} ({transportData.memberCount} solo trips)</span>
                        <strong className="text-red-800">{formatINR(transportData.soloTransportCost)}</strong>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between">
                        <span>{t('groups.sharedCost')} ({transportData.quantity}q pooled)</span>
                        <strong className="text-emerald-800">{formatINR(transportData.sharedFpoTransportCost)}</strong>
                      </div>
                      <div className="p-3.5 rounded-xl bg-emerald-700 text-white flex justify-between items-center">
                        <span className="font-bold">{t('groups.savings')}</span>
                        <span className="text-xl font-extrabold">
                          {formatINR(transportData.estimatedSavings)} ({transportData.savingsPercentage}%)
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="card-surface p-5">
                  <h3 className="text-lg font-extrabold text-gray-900 mb-1">{t('groups.payoutSplit')}</h3>
                  {payoutData && (
                    <>
                      <p className="text-xs text-gray-600 mb-3">
                        Basis: {payoutData.priceBasis} ({formatINR(payoutData.pricePerQuintal)}/q • Total:{' '}
                        {formatINR(payoutData.totalEstimatedValue)})
                      </p>
                      <div className="space-y-2">
                        {payoutData.payoutSplit.map((m) => (
                          <div
                            key={m.userId}
                            className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2 text-sm"
                          >
                            <div>
                              <div className="font-bold text-gray-900">{m.displayName}</div>
                              <div className="text-xs text-gray-600">
                                {m.pledgedQuantity} q • {m.sharePercentage}% share
                              </div>
                            </div>
                            <div className="font-extrabold text-emerald-700 text-base">
                              {formatINR(m.estimatedPayout)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreateGroup} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <h2 className="text-xl font-extrabold text-gray-900">{t('groups.createGroup')}</h2>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Group Name *</label>
              <input
                type="text"
                required
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                placeholder="e.g. Yeola Red Onion Pool"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Village *</label>
                <input
                  type="text"
                  required
                  value={createForm.village}
                  onChange={(e) => setCreateForm({ ...createForm, village: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Crop *</label>
                <select
                  value={createForm.cropId}
                  onChange={(e) => setCreateForm({ ...createForm, cropId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                >
                  {crops.map((c) => (
                    <option key={c.id} value={c.id}>
                      {localizeCrop(c.name)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Target Quantity (q) *</label>
                <input
                  type="number"
                  min="5"
                  required
                  value={createForm.targetQuantity}
                  onChange={(e) => setCreateForm({ ...createForm, targetQuantity: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Your Pledge (q)</label>
                <input
                  type="number"
                  min="0"
                  value={createForm.initialPledge}
                  onChange={(e) => setCreateForm({ ...createForm, initialPledge: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Minimum Quality Grade</label>
              <select
                value={createForm.minGrade}
                onChange={(e) => setCreateForm({ ...createForm, minGrade: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
              >
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
                <option value="Grade C">Grade C</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Description (Optional)</label>
              <textarea
                rows={2}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="touch-btn bg-gray-100 text-gray-800"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="touch-btn bg-emerald-700 text-white">
                {t('groups.createGroup')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Join Group Modal */}
      {joinTargetGroup && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleJoinGroup} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h2 className="text-xl font-extrabold text-gray-900">
              {t('groups.joinGroup')}: {joinTargetGroup.name}
            </h2>
            <p className="text-sm text-gray-600">
              Remaining target capacity: <strong>{joinTargetGroup.remaining_quantity} quintals</strong> ({localizeCrop(joinTargetGroup.crop_name)})
            </p>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">{t('groups.pledgeQty')}</label>
              <input
                type="number"
                min="1"
                max={joinTargetGroup.remaining_quantity}
                step="0.5"
                required
                value={pledgeQty}
                onChange={(e) => setPledgeQty(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJoinTargetGroup(null)}
                className="touch-btn bg-gray-100 text-gray-800"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="touch-btn bg-emerald-700 text-white">
                {t('groups.sellTogether')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
