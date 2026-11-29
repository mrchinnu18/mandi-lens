import React, { useState, useEffect, useCallback } from 'react';
import { Truck, CheckCircle2, FileText, ArrowRightCircle, Clock, ShieldCheck } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINR, formatDateTime, formatDate } from '../utils/format';
import ListenButton from '../components/ListenButton';

const STAGES = ['LOT_PLEDGED', 'GRADED_WEIGHED', 'TRUCK_DISPATCHED', 'PAYMENT_CONFIRMED'];

export default function TradeTrackerPage() {
  const { t, localizeCrop, language, showToast } = useApp();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [slipOrder, setSlipOrder] = useState(null);

  const fetchOrders = useCallback(async () => {
    try {
      const res = await api.get('/orders');
      setOrders(res.data?.data?.orders || []);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleAdvanceStage = async (order) => {
    setBusyId(order.id);
    try {
      const res = await api.post(`/orders/${order.id}/advance-stage`, {});
      showToast(res.data?.message || 'Order stage updated!');
      await fetchOrders();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Truck className="w-7 h-7 text-emerald-700" />
              {t('orders.title')}
            </h1>
            <p className="text-gray-600 mt-1">{t('orders.subtitle')}</p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900">
            Payment Confirmation is Simulated (Demo)
          </span>
        </div>
      </div>

      {loading ? (
        <div className="card-surface p-8 text-center font-semibold text-gray-600">{t('loading')}</div>
      ) : orders.length === 0 ? (
        <div className="card-surface p-8 text-center text-gray-600">
          No orders yet. Accept a buyer bid in Live Bidding to create an order.
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const currentStageIdx = STAGES.indexOf(order.status);
            const speech = `Order ${order.order_reference} for ${order.quantity} quintals of ${order.crop_name} with buyer ${order.buyer_name}. Agreed price ${order.agreed_price} rupees per quintal. Total value ${order.total_amount} rupees. Current stage: ${t(`orders.stages.${order.status}`)}. Payment status: ${order.payment_status}.`;

            return (
              <div key={order.id} className="card-surface p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-lg text-gray-900">{order.order_reference}</span>
                      {order.is_demo && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          Demo Order
                        </span>
                      )}
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          order.payment_status.includes('PAID')
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        Payment: {order.payment_status}
                      </span>
                    </div>
                    <div className="text-base font-bold text-gray-800 mt-1">
                      {localizeCrop(order.crop_name)} • {order.quantity} q ({order.grade || 'Grade A'}) • Buyer:{' '}
                      {order.buyer_name}
                      {Boolean(order.buyer_verified) && (
                        <ShieldCheck className="w-4 h-4 text-emerald-700 inline ml-1" />
                      )}
                    </div>
                    <div className="text-sm text-gray-600">
                      Expected Pickup: {formatDate(order.expected_pickup_date, language)} • Agreed Price:{' '}
                      <strong>{formatINR(order.agreed_price)}/q</strong>
                    </div>
                  </div>

                  <div className="md:text-right">
                    <div className="text-xs font-bold uppercase text-gray-500">Expected Total Value</div>
                    <div className="text-3xl font-extrabold text-emerald-700">{formatINR(order.total_amount)}</div>
                    <div className="mt-2 flex md:justify-end gap-2 flex-wrap">
                      <ListenButton text={speech} />
                      {order.weighing_slip && (
                        <button
                          type="button"
                          onClick={() => setSlipOrder(order)}
                          className="touch-btn bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 text-sm px-3.5 py-2"
                        >
                          <FileText className="w-4 h-4" />
                          {t('orders.weighingSlip')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4-Stage Visual Transaction Timeline */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {STAGES.map((stageKey, idx) => {
                    const stageRecord = (order.stages || []).find((s) => s.stage === stageKey);
                    const done = idx <= currentStageIdx;
                    return (
                      <div
                        key={stageKey}
                        className={`p-3.5 rounded-xl border ${
                          done ? 'bg-emerald-50 border-emerald-400' : 'bg-gray-50 border-gray-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {done ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                          ) : (
                            <Clock className="w-5 h-5 text-gray-400 shrink-0" />
                          )}
                          <span className={`font-bold text-sm ${done ? 'text-emerald-950' : 'text-gray-500'}`}>
                            {idx + 1}. {t(`orders.stages.${stageKey}`)}
                          </span>
                        </div>
                        {stageRecord ? (
                          <div className="mt-2 text-xs text-gray-700 space-y-1">
                            <div className="font-semibold text-emerald-800">
                              {formatDateTime(stageRecord.completed_at, language)}
                            </div>
                            <div>{stageRecord.details}</div>
                          </div>
                        ) : (
                          <div className="mt-2 text-xs text-gray-400">Pending next stage</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Advance Demo Stage Button */}
                {currentStageIdx < STAGES.length - 1 && (
                  <div className="pt-2 flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs text-gray-600">
                      Demo simulation: advances order by exactly 1 validated stage and records timestamps.
                    </span>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleAdvanceStage(order)}
                      className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white text-sm"
                    >
                      <ArrowRightCircle className="w-5 h-5" />
                      {busyId === order.id ? t('loading') : t('orders.advanceDemoBtn')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Digital Weighing Slip Modal */}
      {slipOrder?.weighing_slip && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-emerald-200">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2">
                <FileText className="w-6 h-6 text-emerald-700" />
                {t('orders.weighingSlip')}
              </h2>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                Demo Slip
              </span>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Order ID</span>
                <strong>{slipOrder.order_reference}</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Crop & Grade</span>
                <strong>
                  {localizeCrop(slipOrder.crop_name)} ({slipOrder.weighing_slip.grade})
                </strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Initial Pledged Quantity</span>
                <strong>{slipOrder.weighing_slip.initial_quantity} q</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Actual Weighed Quantity</span>
                <strong>{slipOrder.weighing_slip.actual_quantity} q</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Weight Difference</span>
                <strong
                  className={
                    slipOrder.weighing_slip.actual_quantity - slipOrder.weighing_slip.initial_quantity >= 0
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }
                >
                  {(slipOrder.weighing_slip.actual_quantity - slipOrder.weighing_slip.initial_quantity).toFixed(2)} q
                </strong>
              </div>
              <div className="flex justify-between py-2 bg-emerald-50 px-3 rounded-xl">
                <span className="font-bold text-emerald-900">Final Agreed Amount</span>
                <strong className="text-xl text-emerald-700">{formatINR(slipOrder.weighing_slip.final_amount)}</strong>
              </div>
              <div className="text-xs text-gray-500 text-right">
                Timestamp: {formatDateTime(slipOrder.weighing_slip.created_at, language)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSlipOrder(null)}
              className="touch-btn w-full bg-emerald-700 text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
