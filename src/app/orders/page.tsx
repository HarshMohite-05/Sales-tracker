'use client';

import React, { useState, useEffect } from 'react';
import LoadError from '@/components/ui/LoadError';
import AppShell from '@/components/layout/AppShell';
import Link from 'next/link';
import { AlertTriangle, Trash2 } from 'lucide-react';
import OrderDetails from '@/components/orders/OrderDetails';
import LostOrders from '@/components/orders/LostOrders';
import { useRecordFilters } from '@/components/ui/RecordFilter';
import RecordSearch from '@/components/ui/RecordSearch';

type OrderView = 'ALL' | 'CONFIRMED' | 'EXECUTION_PENDING' | 'EXECUTION_COMPLETED' | 'WON' | 'LOST';

/**
 * Where an order stands: just confirmed (no execution step done yet), execution under way, or every
 * execution step done (or not needed). Cancelled orders are in none of these.
 */
function executionState(order: any): 'CONFIRMED' | 'EXECUTION_PENDING' | 'EXECUTION_COMPLETED' | null {
  if (order.orderStatus === 'CANCELLED') return null;
  const steps: any[] = order.executionSteps || [];
  if (order.orderStatus === 'COMPLETED' || (steps.length > 0 && steps.every((s) => s.status !== 'PENDING'))) return 'EXECUTION_COMPLETED';
  return steps.some((s) => s.status === 'DONE') ? 'EXECUTION_PENDING' : 'CONFIRMED';
}

const VIEWS: { key: OrderView; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'CONFIRMED', label: 'Order confirmed' },
  { key: 'EXECUTION_PENDING', label: 'Execution pending' },
  { key: 'EXECUTION_COMPLETED', label: 'Execution completed' },
  { key: 'WON', label: 'Order won' },
  { key: 'LOST', label: 'Order lost' },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [lost, setLost] = useState<any[]>([]);
  const [view, setView] = useState<OrderView>('ALL');
  // Order won: every confirmed order that is not cancelled
  const inView = (o: any) => (view === 'ALL' ? true : view === 'WON' ? o.orderStatus !== 'CANCELLED' : executionState(o) === view);
  const viewOrders = view === 'LOST' ? [] : orders.filter(inView);
  const countOf = (key: OrderView) =>
    key === 'ALL'
      ? orders.length + lost.length
      : key === 'LOST'
      ? lost.length
      : key === 'WON'
      ? orders.filter((o) => o.orderStatus !== 'CANCELLED').length
      : orders.filter((o) => executionState(o) === key).length;
  const orderFilter = useRecordFilters(viewOrders);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);

  async function loadData() {
    setLoadError(null);
    setLoading(true);
    try {
      const [res, lostRes] = await Promise.all([fetch('/api/orders'), fetch('/api/enquiries?stage=LOST')]);
      if (!res.ok) throw new Error(`Unable to load records (${res.status}). Please try again.`);
      if (res.ok) setOrders((await res.json()).orders || []);
      if (!lostRes.ok) throw new Error('Unable to load lost requirements. Please try again.');
      if (lostRes.ok) setLost((await lostRes.json()).enquiries || []);
    } catch (error: any) { setLoadError(error.message || 'Connection failed. Please try again.'); }
    setLoading(false);
  }

  useEffect(() => {
    loadData();
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUserRole(data?.user?.role ?? null))
      .catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="space-y-5">
        <LoadError message={loadError} onRetry={loadData} />
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Orders</h1>
          <span className="text-xs font-semibold text-slate-500">
            {orders.length} confirmed · {lost.length} lost
          </span>
        </div>

        <div role="tablist" aria-label="Show orders" className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              role="tab"
              aria-selected={view === v.key}
              onClick={() => setView(v.key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                view === v.key
                  ? v.key === 'LOST'
                    ? 'bg-rose-600 text-white'
                    : v.key === 'WON'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {v.label}
              <span className={`rounded-full px-1.5 text-[10px] ${view === v.key ? 'bg-white/25' : 'bg-slate-100 text-slate-600'}`}>
                {loading ? '…' : countOf(v.key)}
              </span>
            </button>
          ))}
        </div>

        {view !== 'LOST' && <RecordSearch {...orderFilter} />}
        {view !== 'LOST' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-100">
          {loadError ? null : loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading...</div>
          ) : orderFilter.rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{viewOrders.length ? 'No orders match these filters.' : 'No orders here.'}</div>
          ) : (
            orderFilter.rows.map((ord) => (
              <div key={ord.id} className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-3 text-xs">
                <div className="flex-1 min-w-0">
                  <OrderStateBadge order={ord} />
                  <OrderDetails order={ord} showClient />
                </div>

                <div className="self-start flex flex-col items-end gap-2">
                  {/* Payments are ticked off on the client's Payments tab */}
                  <Link
                    href={`/clients/${ord.clientId}?tab=payments`}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-xl font-semibold text-xs"
                  >
                    Open
                  </Link>
                  <DeleteOrder order={ord} onDeleted={loadData} />
                </div>
              </div>
            ))
          )}
        </div>
        )}

        {/* Lost orders: requirements marked Order Lost */}
        {(view === 'ALL' || view === 'LOST') && (
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Lost Orders</h2>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4">
            {loading ? <p className="text-xs text-slate-500">Loading...</p> : <LostOrders enquiries={lost} showClient />}
          </div>
        </div>
        )}
      </div>
    </AppShell>
  );
}

function OrderStateBadge({ order }: { order: any }) {
  const state = executionState(order);
  if (!state) return <span className="mb-1 inline-block rounded px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-600">Cancelled</span>;
  const style = {
    CONFIRMED: 'bg-sky-100 text-sky-800',
    EXECUTION_PENDING: 'bg-amber-100 text-amber-800',
    EXECUTION_COMPLETED: 'bg-emerald-100 text-emerald-800',
  }[state];
  return (
    <span className={`mb-1 inline-block rounded px-2 py-0.5 text-[10px] font-bold ${style}`}>
      {VIEWS.find((v) => v.key === state)!.label}
    </span>
  );
}

/** Delete for one accessible order; it moves to the Recycle Bin. Orders with payments that count can't be deleted. */
function DeleteOrder({ order, onDeleted }: { order: any; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete');
      setConfirming(false);
      onDeleted();
    } catch (err: any) {
      setError(err.message);
    }
    setDeleting(false);
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setConfirming(true);
          setError(null);
        }}
        className="text-slate-500 hover:text-rose-600 font-semibold flex items-center space-x-1"
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>Delete</span>
      </button>
    );
  }

  return (
    <div className="w-64 p-2.5 rounded-lg border border-rose-200 bg-rose-50 space-y-2 text-left">
      <p className="font-bold text-rose-800 flex items-center space-x-1.5">
        <AlertTriangle className="h-4 w-4" />
        <span>Delete order {order.orderNumber}?</span>
      </p>
      <p className="text-rose-700">
        Its quotation goes back to Approved and its requirement back to the stage before Won. It moves to the Recycle Bin,
        where you can restore it for 5 days.
      </p>
      {error && <p className="font-semibold text-rose-700">{error}</p>}
      <div className="flex justify-end space-x-2">
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="px-3 py-1 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700"
        >
          No, keep it
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-60"
        >
          {deleting ? 'Deleting...' : 'Yes, delete'}
        </button>
      </div>
    </div>
  );
}
