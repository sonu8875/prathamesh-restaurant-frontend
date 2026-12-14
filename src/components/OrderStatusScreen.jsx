import { CheckCircle2, ChefHat, Clock, Receipt, Sparkles, UtensilsCrossed } from 'lucide-react';
import { formatINR } from '../utils/api';
import { VegBadge } from './VegBadge';

const STEPS = [
  {
    key: 'Order Received',
    label: 'Order Received',
    sub: 'Sent to front desk for confirmation',
    icon: Clock,
  },
  {
    key: 'Preparing',
    label: 'Preparing',
    sub: 'Chef is freshly preparing your dishes',
    icon: ChefHat,
  },
  {
    key: 'Served',
    label: 'Served',
    sub: 'Enjoy your meal at your table',
    icon: UtensilsCrossed,
  },
];

function getStepIndex(status) {
  if (status === 'Order Received') return 0;
  if (status === 'Preparing' || status === 'Ready') return 1;
  if (status === 'Served' || status === 'Completed') return 2;
  return 0;
}

export function OrderStatusScreen({ order, onOrderMore }) {
  if (!order) return null;

  const activeIdx = getStepIndex(order.status);
  const isReady = order.status === 'Ready';
  const isCompleted = order.status === 'Completed';

  return (
    <div className="mx-auto max-w-lg px-4 pb-24 pt-4">
      {/* Live Status Card */}
      <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-stone-900 px-5 py-5 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">
                Live Order Status
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold">
                {isReady
                  ? 'Food is Ready!'
                  : isCompleted
                    ? 'Order Completed'
                    : order.status}
              </h2>
            </div>
            <div className="rounded-2xl bg-white/10 px-3.5 py-2 text-right backdrop-blur">
              <p className="text-[11px] text-stone-300">Order No.</p>
              <p className="font-mono text-sm font-bold text-white">
                {order.orderNumber}
              </p>
            </div>
          </div>

          {isReady && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-medium text-emerald-200">
              <Sparkles className="h-4 w-4 shrink-0" />
              Your dishes are plated and on their way to Table {order.tableNumber}!
            </div>
          )}
        </div>

        {/* Stepper */}
        <div className="px-5 py-6">
          <div className="space-y-5">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isDone = idx < activeIdx || isCompleted;
              const isCurrent = idx === activeIdx && !isCompleted;

              return (
                <div key={step.key} className="relative flex items-start gap-4">
                  {idx < STEPS.length - 1 && (
                    <div
                      className={`absolute left-5 top-10 h-8 w-0.5 ${
                        idx < activeIdx || isCompleted ? 'bg-emerald-500' : 'bg-stone-200'
                      }`}
                    />
                  )}
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                      isDone
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : isCurrent
                          ? 'border-brand-500 bg-brand-50 text-brand-600 ring-4 ring-brand-100'
                          : 'border-stone-200 bg-stone-50 text-stone-400'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                  </div>
                  <div className="pt-0.5">
                    <div className="flex items-center gap-2">
                      <p
                        className={`text-sm font-bold ${
                          isDone || isCurrent ? 'text-stone-900' : 'text-stone-400'
                        }`}
                      >
                        {step.label}
                      </p>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-600" />
                          {isReady ? 'Ready to Serve' : 'In Progress'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">{step.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Order Summary Receipt */}
      <div className="mt-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-brand-600" />
            <h3 className="text-sm font-bold text-stone-900">Order Summary</h3>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              order.paymentStatus === 'Paid'
                ? 'bg-emerald-100 text-emerald-700'
                : order.paymentStatus === 'Pending Verification'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            {order.paymentStatus === 'Paid'
              ? 'Paid'
              : order.paymentStatus === 'Pending Verification'
                ? 'UPI Verification Pending'
                : 'Pay at Counter (Pending)'}
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          {order.items.map((item, i) => (
            <div key={`${item.menuItemId}-${i}`} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <VegBadge isVeg={item.isVeg} />
                <span className="font-medium text-stone-800">
                  {item.quantity} × {item.name}
                </span>
              </div>
              <span className="font-semibold text-stone-700">
                {formatINR(item.price * item.quantity)}
              </span>
            </div>
          ))}
        </div>

        {order.notes && (
          <div className="mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
            <span className="font-semibold">Kitchen Note:</span> {order.notes}
          </div>
        )}

        <div className="mt-4 space-y-1.5 border-t border-dashed border-stone-200 pt-3 text-xs text-stone-600">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatINR(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>GST (5%)</span>
            <span>{formatINR(order.gstAmount)}</span>
          </div>
          <div className="flex justify-between pt-1 text-base font-extrabold text-stone-900">
            <span>Total Bill</span>
            <span>{formatINR(order.totalAmount)}</span>
          </div>
          <p className="pt-1 text-[11px] text-stone-400">
            Payment Mode: {order.paymentMethod}
            {order.utrNumber ? ` • UTR: ${order.utrNumber}` : ''}
          </p>
        </div>
      </div>

      {/* Browse Menu / New Order Button */}
      <button
        type="button"
        onClick={onOrderMore}
        className="mt-4 w-full rounded-2xl border border-stone-300 bg-white py-3.5 text-sm font-bold text-stone-800 shadow-sm transition hover:bg-stone-100"
      >
        {isCompleted ? 'Start a New Order' : 'Browse Menu'}
      </button>
    </div>
  );
}
