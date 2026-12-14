import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChefHat, Clock, LayoutGrid } from 'lucide-react';
import { api } from '../utils/api';
import { getSocket } from '../utils/socket';
import { playNotificationSound, unlockAudio } from '../utils/sound';
import { VegBadge } from '../components/VegBadge';

export function KitchenDisplayPage() {
  const [orders, setOrders] = useState([]);
  const [nowMs, setNowMs] = useState(Date.now());
  const [markingId, setMarkingId] = useState(null);

  useEffect(() => {
    async function loadKitchenOrders() {
      try {
        const data = await api.getOrders('status=Preparing');
        setOrders(data);
      } catch (err) {
        console.error(err);
      }
    }
    loadKitchenOrders();

    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socket.emit('join:role', 'kitchen');

    const handleOrderUpdated = (updated) => {
      if (!updated) return;
      setOrders((prev) => {
        const exists = prev.some((o) => o._id === updated._id);
        if (updated.status === 'Preparing') {
          if (!exists) {
            playNotificationSound('order');
            return [...prev, updated];
          }
          return prev.map((o) => (o._id === updated._id ? updated : o));
        }
        return prev.filter((o) => o._id !== updated._id);
      });
    };

    socket.on('order:updated', handleOrderUpdated);
    return () => {
      socket.off('order:updated', handleOrderUpdated);
    };
  }, []);

  // Oldest approved order first (FIFO for kitchen)
  const kitchenQueue = useMemo(() => {
    return [...orders].sort(
      (a, b) =>
        new Date(a.sentToKitchenAt || a.createdAt) -
        new Date(b.sentToKitchenAt || b.createdAt)
    );
  }, [orders]);

  const handleMarkReady = async (orderId) => {
    setMarkingId(orderId);
    try {
      await api.updateOrderStatus(orderId, 'Ready');
      setOrders((prev) => prev.filter((o) => o._id !== orderId));
    } catch (err) {
      alert(err.message);
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <div
      className="min-h-screen bg-stone-950 text-stone-100"
      onClick={() => unlockAudio()}
    >
      {/* Kitchen Header */}
      <header className="border-b border-stone-800 bg-stone-900/90 px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 text-stone-950">
              <ChefHat className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                Kitchen Display System
              </h1>
              <p className="text-sm text-stone-400">
                Showing Admin-approved orders in preparation ({kitchenQueue.length} active)
              </p>
            </div>
          </div>

          <Link
            to="/admin"
            className="inline-flex items-center gap-2 rounded-2xl border border-stone-700 bg-stone-800 px-4 py-2.5 text-sm font-bold text-stone-200 hover:bg-stone-700"
          >
            <LayoutGrid className="h-4 w-4" />
            Admin Dashboard
          </Link>
        </div>
      </header>

      {/* Kitchen Tickets Grid */}
      <main className="mx-auto max-w-7xl p-6">
        {kitchenQueue.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-stone-800 bg-stone-900/40 py-28 text-center">
            <ChefHat className="h-16 w-16 text-stone-600" />
            <h2 className="mt-4 font-display text-3xl font-bold text-stone-300">
              All Caught Up!
            </h2>
            <p className="mt-2 text-base text-stone-500">
              Orders approved by Admin (&ldquo;Send to Kitchen&rdquo;) will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {kitchenQueue.map((order) => {
              const startedAt = new Date(order.sentToKitchenAt || order.createdAt).getTime();
              const elapsedMins = Math.max(0, Math.floor((nowMs - startedAt) / 60000));

              return (
                <div
                  key={order._id}
                  className="flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-stone-700 bg-stone-900 shadow-2xl"
                >
                  <div>
                    {/* Giant Table Banner */}
                    <div className="flex items-center justify-between bg-brand-600 px-6 py-4 text-white">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-widest text-amber-100">
                          Ticket {order.orderNumber}
                        </p>
                        <h2 className="text-4xl font-black tracking-tight">
                          TABLE {order.tableNumber}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-2xl bg-black/25 px-3.5 py-2 text-base font-bold">
                        <Clock className="h-5 w-5" />
                        <span>{elapsedMins}m</span>
                      </div>
                    </div>

                    {/* Large-Text Dish List */}
                    <div className="divide-y divide-stone-800 px-6 py-4">
                      {order.items.map((item, idx) => (
                        <div
                          key={`${item.menuItemId}-${idx}`}
                          className="flex items-center gap-4 py-4"
                        >
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-stone-800 text-2xl font-black text-brand-400">
                            {item.quantity}×
                          </span>
                          <div className="flex-1">
                            <div className="flex items-center gap-2.5">
                              <VegBadge isVeg={item.isVeg} />
                              <p className="text-2xl font-bold leading-tight text-white">
                                {item.name}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {order.notes && (
                      <div className="mx-6 mb-4 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-lg font-semibold text-amber-200">
                        Chef Note: {order.notes}
                      </div>
                    )}
                  </div>

                  {/* Giant Mark Ready Button */}
                  <div className="p-5 pt-2">
                    <button
                      type="button"
                      disabled={markingId === order._id}
                      onClick={() => handleMarkReady(order._id)}
                      className="flex w-full items-center justify-center gap-3 rounded-2xl bg-emerald-500 py-4 text-xl font-black text-stone-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-7 w-7" />
                      {markingId === order._id ? 'Updating...' : 'MARK READY'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
