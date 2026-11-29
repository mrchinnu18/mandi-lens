import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gavel,
  ShieldCheck,
  AlertTriangle,
  Check,
  MessageSquarePlus,
  XCircle,
  Radio,
  Sparkles,
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR, formatDateTime } from '../utils/format';
import ListenButton from '../components/ListenButton';

export default function LiveBiddingPage() {
  const { t, localizeCrop, language, showToast } = useApp();
  const navigate = useNavigate();

  const [lots, setLots] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);

  // Counter-offer modal
  const [counterBid, setCounterBid] = useState(null);
  const [proposedPrice, setProposedPrice] = useState('');
  const [counterNote, setCounterNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Demo buyer simulation modal
  const [showSimBidModal, setShowSimBidModal] = useState(false);
  const [simBidForm, setSimBidForm] = useState({
    buyerId: '',
    pricePerQuintal: '',
    pickupIncluded: true,
    paymentTimeline: 'Within 24 hours',
  });

  const fetchLots = useCallback(async () => {
    try {
      const [lotsRes, buyersRes] = await Promise.all([api.get('/lots'), api.get('/direct-buyers')]);
      const list = lotsRes.data?.data?.lots || [];
      setLots(list);
      const bList = buyersRes.data?.data?.buyers || [];
      setBuyers(bList);
      if (bList.length && !simBidForm.buyerId) {
        setSimBidForm((prev) => ({ ...prev, buyerId: String(bList[0].id) }));
      }
      if (!selectedLotId && list.length > 0) {
        const firstOpen = list.find((l) => l.status === 'OPEN') || list[0];
        setSelectedLotId(firstOpen.id);
      }
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedLotId, simBidForm.buyerId]);

  useEffect(() => {
    fetchLots();
  }, [fetchLots]);

  // SSE subscription for real-time bid & negotiation updates + fallback polling
  useEffect(() => {
    if (!selectedLotId) return;
    let es;
    try {
      es = new EventSource(`/api/lots/${selectedLotId}/events`);
      es.addEventListener('connected', () => setLiveConnected(true));
      es.addEventListener('bid_update', () => {
        fetchLots();
      });
      es.onerror = () => setLiveConnected(false);
    } catch {
      setLiveConnected(false);
    }

    const poll = setInterval(fetchLots, 15000);
    return () => {
      clearInterval(poll);
      es?.close();
    };
  }, [selectedLotId, fetchLots]);

  const selectedLot = lots.find((l) => l.id === selectedLotId) || lots[0];

  const handleAcceptBid = async (bid) => {
    if (!window.confirm(`Accept ${bid.buyer_name}'s bid of ${formatINR(bid.price_per_quintal)}/q? This will lock the lot and create an order.`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await api.post(`/bids/${bid.id}/accept`);
      showToast(res.data?.message || 'Bid accepted! Order created.');
      await fetchLots();
      navigate('/orders');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendCounterOffer = async (e) => {
    e.preventDefault();
    if (!counterBid) return;
    setBusy(true);
    try {
      const res = await api.post(`/bids/${counterBid.id}/counter-offer`, {
        proposedPrice: Number(proposedPrice),
        note: counterNote,
      });
      showToast(res.data?.message || 'Counter-offer sent!');
      setCounterBid(null);
      setProposedPrice('');
      setCounterNote('');
      await fetchLots();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineBid = async (bid) => {
    if (!window.confirm(`Decline ${bid.buyer_name}'s offer of ${formatINR(bid.price_per_quintal)}/q?`)) {
      return;
    }
    setBusy(true);
    try {
      await api.post(`/bids/${bid.id}/decline`);
      showToast('Bid declined');
      await fetchLots();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateBuyerBid = async (e) => {
    e.preventDefault();
    if (!selectedLot) return;
    setBusy(true);
    try {
      await api.post(`/lots/${selectedLot.id}/bids`, {
        buyerId: Number(simBidForm.buyerId),
        pricePerQuintal: Number(simBidForm.pricePerQuintal),
        pickupIncluded: simBidForm.pickupIncluded,
        paymentTimeline: simBidForm.paymentTimeline,
        isDemo: true,
      });
      showToast('Simulated demo buyer bid received!');
      setShowSimBidModal(false);
      await fetchLots();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Gavel className="w-7 h-7 text-emerald-700" />
              {t('bidding.title')}
            </h1>
            <p className="text-gray-600 mt-1">{t('bidding.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                liveConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {liveConnected ? 'Live SSE Connected' : 'Auto-Sync Active'}
            </span>
          </div>
        </div>
      </div>

      {/* Mandatory Disclaimer 2 */}
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold flex items-center gap-2">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
        <span>{t('bidding.disclaimer')}</span>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800">{error}</div>
      )}

      {loading ? (
        <div className="card-surface p-8 text-center font-semibold text-gray-600">{t('loading')}</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Lots List */}
          <div className="lg:col-span-2 space-y-3">
            {lots.map((lot) => {
              const diff = lot.highest_bid && lot.reference_price ? lot.highest_bid - lot.reference_price : null;
              return (
                <div
                  key={lot.id}
                  onClick={() => setSelectedLotId(lot.id)}
                  className={`card-surface p-4 cursor-pointer transition ${
                    selectedLot?.id === lot.id ? 'border-2 border-emerald-600 bg-emerald-50/30' : 'hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-gray-500">LOT #{lot.id}</span>
                    <div className="flex items-center gap-1.5">
                      {lot.is_demo && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          Demo
                        </span>
                      )}
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          lot.status === 'OPEN' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {lot.status}
                      </span>
                    </div>
                  </div>

                  <h2 className="text-lg font-extrabold text-gray-900 mt-1">
                    {localizeCrop(lot.crop_name)} • {lot.quantity} q ({lot.grade})
                  </h2>
                  <div className="text-sm text-gray-600">
                    {lot.group_name ? `Group: ${lot.group_name}` : `Farmer: ${lot.farmer_name || 'Farmer'}`} • {lot.village}
                  </div>
                  {lot.warehouse_receipt_code && (
                    <div className="text-xs font-semibold text-amber-800 mt-1">
                      From Warehouse Receipt: {lot.warehouse_receipt_code}
                    </div>
                  )}

                  <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <div className="text-xs text-gray-500">{t('bidding.referencePrice')}</div>
                      <div className="font-bold text-gray-800">{formatINR(lot.reference_price)}/q</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">{t('bidding.highestBid')} ({lot.bid_count} bids)</div>
                      <div className="font-extrabold text-emerald-700">
                        {lot.highest_bid ? `${formatINR(lot.highest_bid)}/q` : 'No bids yet'}
                      </div>
                      {diff !== null && (
                        <div className={`text-xs font-bold ${diff >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                          {diff >= 0 ? `+${formatINR(diff)} above mandi` : `${formatINR(diff)} vs mandi`}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Lot & Incoming Buyer Bids */}
          <div className="lg:col-span-3">
            {selectedLot ? (
              <div className="card-surface p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-gray-900">
                      Lot #{selectedLot.id}: {localizeCrop(selectedLot.crop_name)} ({selectedLot.quantity} q, {selectedLot.grade})
                    </h2>
                    <p className="text-sm text-gray-600 mt-0.5">
                      {t('bidding.referencePrice')}: <strong>{formatINR(selectedLot.reference_price)}/q</strong> • Status:{' '}
                      <strong>{selectedLot.status}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <ListenButton
                      text={`Lot ${selectedLot.id}, ${selectedLot.quantity} quintals of ${selectedLot.crop_name}. Reference mandi price is ${selectedLot.reference_price} rupees per quintal. ${selectedLot.highest_bid ? `Current highest bid is ${selectedLot.highest_bid} rupees per quintal.` : 'There are no bids yet.'}`}
                    />
                    {selectedLot.status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSimBidForm((prev) => ({
                            ...prev,
                            pricePerQuintal: String(Math.round((selectedLot.highest_bid || selectedLot.reference_price || 2400) + 60)),
                          }));
                          setShowSimBidModal(true);
                        }}
                        className="touch-btn bg-amber-400 hover:bg-amber-300 text-emerald-950 text-sm"
                      >
                        <Sparkles className="w-4 h-4" />
                        {t('bidding.simulateBid')}
                      </button>
                    )}
                  </div>
                </div>

                {selectedLot.bids.length === 0 ? (
                  <div className="p-6 rounded-xl bg-gray-50 border border-gray-200 text-center text-gray-600">
                    {t('bidding.noBids')}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedLot.bids.map((bid) => (
                      <div
                        key={bid.id}
                        className={`p-4 rounded-2xl border ${
                          bid.status === 'ACCEPTED'
                            ? 'bg-emerald-50 border-emerald-500'
                            : bid.status === 'DECLINED' || bid.status === 'REJECTED'
                              ? 'bg-gray-50 border-gray-200 opacity-70'
                              : 'bg-white border-gray-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-lg font-extrabold text-gray-900">{bid.buyer_name}</span>
                              {bid.buyer_verified ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Verified Buyer
                                </span>
                              ) : (
                                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-700">
                                  Unverified Demo Buyer
                                </span>
                              )}
                              <span
                                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                  bid.status === 'ACCEPTED'
                                    ? 'bg-emerald-700 text-white'
                                    : bid.status === 'NEGOTIATING'
                                      ? 'bg-amber-200 text-amber-950'
                                      : bid.status === 'PENDING'
                                        ? 'bg-blue-100 text-blue-800'
                                        : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {bid.status}
                              </span>
                            </div>
                            <div className="text-sm text-gray-600 mt-1">
                              {t('bidding.pickupIncluded')}: <strong>{bid.pickup_included ? 'Yes' : 'No'}</strong> •{' '}
                              {t('bidding.paymentTimeline')}: <strong>{bid.payment_timeline}</strong>
                            </div>
                            <div className="text-xs text-gray-500 mt-0.5">
                              {formatDateTime(bid.created_at, language)} {bid.is_demo ? '• Demo Bid' : ''}
                            </div>
                          </div>

                          <div className="sm:text-right">
                            <div className="text-2xl font-extrabold text-emerald-700">
                              {formatINR(bid.price_per_quintal)}/q
                            </div>
                            <div className="text-sm font-semibold text-gray-700">
                              Total: {formatINR(bid.total_bid_value)}
                            </div>
                          </div>
                        </div>

                        {/* Counter-offer history */}
                        {bid.counter_offers?.length > 0 && (
                          <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 text-sm">
                            <div className="text-xs font-extrabold uppercase text-amber-900">Negotiation History</div>
                            {bid.counter_offers.map((co) => (
                              <div key={co.id} className="flex justify-between gap-2 text-amber-950">
                                <span>
                                  <strong>{co.farmer_name}</strong> proposed{' '}
                                  <strong>{formatINR(co.proposed_price)}/q</strong>
                                  {co.note ? ` — “${co.note}”` : ''}
                                </span>
                                <span className="text-xs text-amber-800 shrink-0">{co.status}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Actions */}
                        {selectedLot.status === 'OPEN' && ['PENDING', 'NEGOTIATING'].includes(bid.status) && (
                          <div className="mt-4 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAcceptBid(bid)}
                              className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white text-sm px-4"
                            >
                              <Check className="w-4 h-4" />
                              {t('bidding.acceptBid')}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setCounterBid(bid);
                                setProposedPrice(String(Math.round(bid.price_per_quintal + 50)));
                              }}
                              className="touch-btn bg-amber-400 hover:bg-amber-300 text-emerald-950 text-sm px-4"
                            >
                              <MessageSquarePlus className="w-4 h-4" />
                              {t('bidding.counterOffer')}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeclineBid(bid)}
                              className="touch-btn bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 text-sm px-4"
                            >
                              <XCircle className="w-4 h-4" />
                              {t('bidding.declineBid')}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="card-surface p-8 text-center text-gray-500">Select a lot to view buyer bids.</div>
            )}
          </div>
        </div>
      )}

      {/* Counter-Offer Modal */}
      {counterBid && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSendCounterOffer} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h2 className="text-xl font-extrabold text-gray-900">{t('bidding.counterOffer')}</h2>
            <p className="text-sm text-gray-600">
              Buyer: <strong>{counterBid.buyer_name}</strong> (Current Offer:{' '}
              <strong>{formatINR(counterBid.price_per_quintal)}/q</strong>)
            </p>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Proposed Price (₹/quintal) *</label>
              <input
                type="number"
                required
                min="100"
                value={proposedPrice}
                onChange={(e) => setProposedPrice(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Message / Terms (Optional)</label>
              <textarea
                rows={2}
                value={counterNote}
                onChange={(e) => setCounterNote(e.target.value)}
                placeholder="e.g. Grade A quality, farm gate pickup included."
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCounterBid(null)} className="touch-btn bg-gray-100 text-gray-800">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="touch-btn bg-emerald-700 text-white">
                Send Counter-Offer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Simulate Demo Buyer Bid Modal */}
      {showSimBidModal && selectedLot && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSimulateBuyerBid} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h2 className="text-xl font-extrabold text-gray-900">{t('bidding.simulateBid')}</h2>
            <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
              For hackathon demonstration: simulates an incoming buyer bid on Lot #{selectedLot.id} and broadcasts live via SSE.
            </p>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Demo Buyer</label>
              <select
                value={simBidForm.buyerId}
                onChange={(e) => setSimBidForm({ ...simBidForm, buyerId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
              >
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.is_verified ? '(Verified)' : '(Unverified)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Bid Price (₹/quintal)</label>
              <input
                type="number"
                required
                min="100"
                value={simBidForm.pricePerQuintal}
                onChange={(e) => setSimBidForm({ ...simBidForm, pricePerQuintal: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={simBidForm.pickupIncluded}
                onChange={(e) => setSimBidForm({ ...simBidForm, pickupIncluded: e.target.checked })}
                className="w-5 h-5"
              />
              Pickup Included
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSimBidModal(false)}
                className="touch-btn bg-gray-100 text-gray-800"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="touch-btn bg-emerald-700 text-white">
                Submit Demo Bid
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
