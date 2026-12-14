import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import {
  api,
  buildUpiPaymentUrl,
  CATEGORIES,
  formatINR,
  TABLE_NUMBERS,
} from '../utils/api';
import { getSocket } from '../utils/socket';
import { VegBadge } from '../components/VegBadge';
import { OrderStatusScreen } from '../components/OrderStatusScreen';
import { StarRatingModal } from '../components/StarRatingModal';

const FALLBACK_FOOD_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#f5f5f4"/><circle cx="200" cy="145" r="56" fill="#fed7aa"/><text x="200" y="240" font-family="sans-serif" font-size="18" fill="#78716c" text-anchor="middle">Freshly Prepared</text></svg>`
  );

export function CustomerMenuPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const rawTable = Number(searchParams.get('table'));
  const tableNumber =
    Number.isInteger(rawTable) && rawTable >= 1 && rawTable <= 20 ? rawTable : null;

  const [menuItems, setMenuItems] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);

  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Pay Online (UPI/Card)');
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [restaurantSettings, setRestaurantSettings] = useState({
    hotelName: 'Saffron & Stone Hotel',
    upiId: 'saffronstone@okicici',
    upiMerchantName: 'Saffron & Stone Hotel',
  });
  const [kitchenNotes, setKitchenNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');

  const [activeOrder, setActiveOrder] = useState(null);
  const [viewMode, setViewMode] = useState('menu'); // 'menu' | 'status'
  const [showRatingModal, setShowRatingModal] = useState(false);

  // Load menu + current active/unreviewed order for this table
  useEffect(() => {
    let mounted = true;
    async function loadInitial() {
      setLoadingMenu(true);
      try {
        const [items, settings] = await Promise.all([
          api.getMenu(),
          api.getSettings().catch(() => null),
        ]);
        if (mounted) {
          setMenuItems(items);
          if (settings) setRestaurantSettings(settings);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setLoadingMenu(false);
      }
    }
    loadInitial();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setActiveOrder(null);
    setShowRatingModal(false);
    setViewMode('menu');
    if (!tableNumber) return;
    let mounted = true;

    async function loadTableOrder() {
      try {
        const latest = await api.getLatestTableOrder(tableNumber);
        if (!mounted) return;
        if (latest) {
          setActiveOrder(latest);
          setViewMode('status');
          if (
            latest.status === 'Completed' &&
            !latest.reviewSubmitted &&
            !latest.reviewDismissed
          ) {
            setShowRatingModal(true);
          }
        } else {
          setActiveOrder(null);
          setViewMode('menu');
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadTableOrder();

    return () => {
      mounted = false;
    };
  }, [tableNumber]);

  // Real-time Socket.IO listeners
  useEffect(() => {
    const socket = getSocket();
    if (tableNumber) {
      socket.emit('join:role', `table:${tableNumber}`);
    }

    const handleMenuUpdate = async () => {
      try {
        const items = await api.getMenu();
        setMenuItems(items);
      } catch (err) {
        console.error(err);
      }
    };

    const handleOrderUpdate = (updatedOrder) => {
      if (!updatedOrder || Number(updatedOrder.tableNumber) !== Number(tableNumber)) return;

      setActiveOrder((prev) => {
        if (prev && prev._id === updatedOrder._id) {
          if (
            updatedOrder.status === 'Completed' &&
            !updatedOrder.reviewSubmitted &&
            !updatedOrder.reviewDismissed
          ) {
            setShowRatingModal(true);
          }
          return updatedOrder;
        }
        if (!prev && updatedOrder.status !== 'Completed') {
          return updatedOrder;
        }
        return prev;
      });
    };

    const handleSettingsUpdated = (nextSettings) => {
      if (nextSettings) setRestaurantSettings(nextSettings);
    };

    socket.on('menu:updated', handleMenuUpdate);
    socket.on('order:updated', handleOrderUpdate);
    socket.on('settings:updated', handleSettingsUpdated);

    return () => {
      socket.off('menu:updated', handleMenuUpdate);
      socket.off('order:updated', handleOrderUpdate);
      socket.off('settings:updated', handleSettingsUpdated);
    };
  }, [tableNumber]);

  // Keep cart valid if an item goes out of stock
  useEffect(() => {
    if (menuItems.length === 0) return;
    const stockMap = new Map(menuItems.map((m) => [m._id, m]));
    setCart((prev) => {
      let changed = false;
      const next = {};
      for (const [id, qty] of Object.entries(prev)) {
        const item = stockMap.get(id);
        if (item && item.inStock && qty > 0) {
          next[id] = qty;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [menuItems]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      if (vegOnly && !item.isVeg) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [menuItems, activeCategory, vegOnly, searchQuery]);

  const cartEntries = useMemo(() => {
    const itemMap = new Map(menuItems.map((m) => [m._id, m]));
    return Object.entries(cart)
      .map(([id, qty]) => {
        const item = itemMap.get(id);
        return item ? { item, quantity: qty } : null;
      })
      .filter(Boolean);
  }, [cart, menuItems]);

  const cartCount = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartEntries]
  );

  const subtotal = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [cartEntries]
  );
  const gstAmount = Math.round(subtotal * 0.05 * 100) / 100;
  const totalWithGst = Math.round((subtotal + gstAmount) * 100) / 100;

  const updateCartQty = (id, delta) => {
    setCart((prev) => {
      const nextQty = (prev[id] || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: nextQty };
    });
  };

  const upiIntentUrl = useMemo(
    () =>
      buildUpiPaymentUrl({
        upiId: restaurantSettings.upiId,
        merchantName: restaurantSettings.upiMerchantName || restaurantSettings.hotelName,
        amount: totalWithGst,
        note: `Table ${tableNumber || ''} Order`,
      }),
    [restaurantSettings, totalWithGst, tableNumber]
  );

  const submitOrder = async (overridePaymentMethod) => {
    const activePaymentMethod = overridePaymentMethod || paymentMethod;
    if (!tableNumber || cartEntries.length === 0) return;

    if (
      activePaymentMethod === 'Pay Online (UPI/Card)' &&
      utrNumber.trim().length < 4
    ) {
      setOrderError(
        'Please enter your UPI Reference / UTR number (minimum 4 digits/chars) after completing payment.'
      );
      return;
    }

    setPlacingOrder(true);
    setOrderError('');
    try {
      const payload = {
        tableNumber,
        items: cartEntries.map(({ item, quantity }) => ({
          menuItemId: item._id,
          name: item.name,
          quantity,
        })),
        paymentMethod: activePaymentMethod,
        utrNumber:
          activePaymentMethod === 'Pay Online (UPI/Card)' ? utrNumber.trim() : '',
        notes: kitchenNotes,
      };
      const created = await api.createOrder(payload);
      setCart({});
      setKitchenNotes('');
      setUtrNumber('');
      setCartOpen(false);
      setUpiModalOpen(false);
      setActiveOrder(created);
      setViewMode('status');
    } catch (err) {
      setOrderError(err.message || 'Unable to place order. Please try again.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCheckoutClick = () => {
    setOrderError('');
    if (paymentMethod === 'Pay Online (UPI/Card)') {
      setUpiModalOpen(true);
    } else {
      submitOrder();
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(restaurantSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleReviewSubmit = async (orderId, reviewPayload) => {
    const res = await api.submitOrderReview(orderId, reviewPayload);
    if (res?.order) {
      setActiveOrder(res.order);
    }
  };

  const handleCloseRatingModal = (wasSubmitted) => {
    const orderToDismiss = activeOrder;
    setShowRatingModal(false);
    setActiveOrder(null);
    setViewMode('menu');
    if (!wasSubmitted && orderToDismiss && !orderToDismiss.reviewSubmitted) {
      api.dismissOrderReview(orderToDismiss._id).catch(() => {});
    }
  };

  // Fallback screen if URL doesn't have ?table=1..20
  if (!tableNumber) {
    return (
      <div className="min-h-screen bg-stone-50 px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
            <Utensils className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-stone-900">
            Select Your Table
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Scan the QR code on your table, or choose your table number (1–20) below to open the menu.
          </p>
          <div className="mt-5 grid grid-cols-4 gap-2.5">
            {TABLE_NUMBERS.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => navigate(`/menu?table=${num}`)}
                className="rounded-xl border border-stone-200 bg-stone-50 py-3 text-sm font-bold text-stone-800 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700"
              >
                T{num}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-28">
      {/* Top Sticky Header with Auto-Detected Table Number */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-brand-600">
              Saffron &amp; Stone Hotel
            </p>
            <h1 className="font-display text-lg font-bold leading-tight text-stone-900">
              In-Dining Digital Menu
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Table {tableNumber}
            </div>
          </div>
        </div>

        {/* Toggle between Menu & Live Order if an order exists */}
        {activeOrder && (
          <div className="mx-auto flex max-w-2xl gap-2 px-4 pb-3">
            <button
              type="button"
              onClick={() => setViewMode('status')}
              className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                viewMode === 'status'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              Live Order ({activeOrder.status})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('menu')}
              className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                viewMode === 'menu'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              Browse Menu
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      {viewMode === 'status' && activeOrder ? (
        <OrderStatusScreen
          order={activeOrder}
          onOrderMore={() => {
            if (activeOrder.status === 'Completed') {
              setActiveOrder(null);
            }
            setViewMode('menu');
          }}
        />
      ) : (
        <main className="mx-auto max-w-2xl px-4 pt-4">
          {/* Search + Veg Filter */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes, biryani, chai..."
                className="w-full rounded-2xl border border-stone-200 bg-white py-2.5 pl-10 pr-4 text-sm text-stone-800 outline-none focus:border-brand-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition ${
                vegOnly
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-stone-200 bg-white text-stone-700'
              }`}
            >
              <VegBadge isVeg={true} />
              Veg Only
            </button>
          </div>

          {/* Category Pills */}
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {['All', ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                  activeCategory === cat
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Menu Items */}
          {loadingMenu ? (
            <div className="flex flex-col items-center justify-center py-20 text-stone-400">
              <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
              <p className="mt-2 text-sm font-medium">Loading fresh menu...</p>
            </div>
          ) : filteredMenu.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-stone-700">No dishes match your filter.</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('All');
                  setVegOnly(false);
                  setSearchQuery('');
                }}
                className="mt-3 text-xs font-bold text-brand-600 hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {filteredMenu.map((item) => {
                const qty = cart[item._id] || 0;
                const disabled = !item.inStock;

                return (
                  <article
                    key={item._id}
                    className={`flex gap-3.5 rounded-3xl border bg-white p-3.5 shadow-sm transition ${
                      disabled
                        ? 'border-stone-200/70 opacity-65'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    {/* Dish Details */}
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <VegBadge isVeg={item.isVeg} />
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                            {item.category}
                          </span>
                          {!item.inStock && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Out of Stock
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1 text-base font-bold leading-snug text-stone-900">
                          {item.name}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-500">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-base font-extrabold text-stone-900">
                          {formatINR(item.price)}
                        </span>

                        {disabled ? (
                          <span className="rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-400">
                            Unavailable
                          </span>
                        ) : qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateCartQty(item._id, 1)}
                            className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-4 py-1.5 text-xs font-extrabold text-brand-700 transition hover:bg-brand-600 hover:text-white active:scale-95"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            ADD
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-2 py-1 text-white shadow-sm">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item._id, -1)}
                              aria-label={`Remove one ${item.name}`}
                              className="rounded-lg p-1 hover:bg-brand-700"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[1.25rem] text-center text-xs font-extrabold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item._id, 1)}
                              aria-label={`Add one ${item.name}`}
                              className="rounded-lg p-1 hover:bg-brand-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Dish Photo */}
                    <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-stone-100">
                      <img
                        src={item.image || FALLBACK_FOOD_SVG}
                        alt={item.name}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_FOOD_SVG;
                        }}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* Sticky Bottom Cart Bar */}
      {cartCount > 0 && viewMode === 'menu' && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/80 bg-white/95 p-3 backdrop-blur-md">
          <div className="mx-auto max-w-2xl">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-stone-900 px-5 py-3.5 text-white shadow-xl transition hover:bg-stone-800 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <p className="text-xs font-semibold text-stone-300">
                    {cartCount} {cartCount === 1 ? 'Item' : 'Items'} • Table {tableNumber}
                  </p>
                  <p className="text-sm font-extrabold">
                    {formatINR(totalWithGst)}{' '}
                    <span className="text-[11px] font-medium text-stone-400">
                      (incl. GST)
                    </span>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-300">
                View Cart
                <ChevronRight className="h-4 w-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-stone-950/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <div>
                <h2 className="font-display text-xl font-bold text-stone-900">
                  Your Table {tableNumber} Cart
                </h2>
                <p className="text-xs text-stone-500">
                  Review items, GST &amp; choose payment mode
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-full bg-stone-100 p-2 text-stone-600 hover:bg-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Items */}
              <div className="space-y-3">
                {cartEntries.map(({ item, quantity }) => (
                  <div
                    key={item._id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-stone-100 bg-stone-50/70 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <VegBadge isVeg={item.isVeg} />
                        <p className="truncate text-sm font-bold text-stone-900">
                          {item.name}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {formatINR(item.price)} each
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item._id, -1)}
                          className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[1.2rem] text-center text-xs font-bold">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item._id, 1)}
                          className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="w-16 text-right text-sm font-bold text-stone-900">
                        {formatINR(item.price * quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Special Notes */}
              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Cooking Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={kitchenNotes}
                  onChange={(e) => setKitchenNotes(e.target.value)}
                  placeholder="e.g. Less spicy, no onion, extra chutney"
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-800 outline-none focus:border-brand-500 focus:bg-white"
                />
              </div>

              {/* Bill Breakdown with GST */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs">
                <div className="flex justify-between text-stone-600">
                  <span>Item Subtotal</span>
                  <span className="font-semibold">{formatINR(subtotal)}</span>
                </div>
                <div className="mt-1.5 flex justify-between text-stone-600">
                  <span>GST (5% — CGST 2.5% + SGST 2.5%)</span>
                  <span className="font-semibold">{formatINR(gstAmount)}</span>
                </div>
                <div className="mt-2.5 flex justify-between border-t border-dashed border-stone-300 pt-2.5 text-base font-extrabold text-stone-900">
                  <span>Grand Total</span>
                  <span>{formatINR(totalWithGst)}</span>
                </div>
              </div>

              {/* Checkout Options */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-500">
                  Select Payment Option
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Pay Online (UPI/Card)')}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                      paymentMethod === 'Pay Online (UPI/Card)'
                        ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20'
                        : 'border-stone-200 bg-white hover:bg-stone-50'
                    }`}
                  >
                    <CreditCard className="h-5 w-5 shrink-0 text-brand-600" />
                    <div>
                      <p className="text-xs font-bold text-stone-900">
                        Pay Online (UPI/Card)
                      </p>
                      <p className="text-[11px] text-stone-500">Instant confirmation</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Pay at Counter (Cash)')}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                      paymentMethod === 'Pay at Counter (Cash)'
                        ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20'
                        : 'border-stone-200 bg-white hover:bg-stone-50'
                    }`}
                  >
                    <Wallet className="h-5 w-5 shrink-0 text-stone-700" />
                    <div>
                      <p className="text-xs font-bold text-stone-900">
                        Pay at Counter (Cash)
                      </p>
                      <p className="text-[11px] text-stone-500">Pay after your meal</p>
                    </div>
                  </button>
                </div>
              </div>

              {orderError && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {orderError}
                </p>
              )}
            </div>

            <div className="border-t border-stone-100 bg-white p-4">
              <button
                type="button"
                disabled={placingOrder || cartEntries.length === 0}
                onClick={handleCheckoutClick}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 disabled:opacity-60"
              >
                {placingOrder ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Placing Order...
                  </>
                ) : paymentMethod === 'Pay Online (UPI/Card)' ? (
                  `Proceed to Pay ${formatINR(totalWithGst)}`
                ) : (
                  `Place Order • ${formatINR(totalWithGst)}`
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Business UPI Payment Modal */}
      {upiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                Direct Business UPI (0% Fee)
              </span>
              <button
                type="button"
                onClick={() => setUpiModalOpen(false)}
                className="rounded-full p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="mt-3 font-display text-xl font-bold text-stone-900">
              Pay {formatINR(totalWithGst)} via UPI
            </h3>
            <p className="mt-1 text-xs text-stone-500">
              Table {tableNumber} • Paying directly to{' '}
              <span className="font-semibold text-stone-700">
                {restaurantSettings.upiMerchantName || restaurantSettings.hotelName}
              </span>
            </p>

            {/* Dynamic UPI QR + Direct App Intent */}
            <div className="mt-4 flex flex-col items-center rounded-2xl border border-stone-200 bg-stone-50 p-4 text-center">
              <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
                <QRCodeCanvas
                  value={upiIntentUrl}
                  size={168}
                  level="M"
                  includeMargin={false}
                />
              </div>

              <p className="mt-2.5 text-xs font-medium text-stone-600">
                Scan QR with any UPI app, or tap below:
              </p>

              <a
                href={upiIntentUrl}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-stone-800"
              >
                <ExternalLink className="h-4 w-4 text-brand-400" />
                Open GPay / PhonePe / Paytm ({formatINR(totalWithGst)})
              </a>

              <div className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-left">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase text-stone-400">
                    Merchant UPI ID
                  </p>
                  <p className="truncate font-mono text-xs font-semibold text-stone-800">
                    {restaurantSettings.upiId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-200"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* UTR Verification Input */}
            <div className="mt-4">
              <label
                htmlFor="utr-input"
                className="block text-xs font-bold text-stone-800"
              >
                Enter UPI Reference / UTR Number (after paying)
              </label>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Enter the 12-digit UTR or last 4 digits shown in GPay/PhonePe so our counter can verify instantly.
              </p>
              <input
                id="utr-input"
                type="text"
                maxLength={30}
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g. 412890123456 or 3456"
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 font-mono text-sm text-stone-900 outline-none focus:border-brand-500"
              />
            </div>

            {orderError && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {orderError}
              </p>
            )}

            <button
              type="button"
              disabled={placingOrder}
              onClick={() => submitOrder('Pay Online (UPI/Card)')}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-60"
            >
              {placingOrder ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              I Have Paid — Place Order
            </button>

            <button
              type="button"
              disabled={placingOrder}
              onClick={() => {
                setPaymentMethod('Pay at Counter (Cash)');
                setOrderError('');
                submitOrder('Pay at Counter (Cash)');
              }}
              className="mt-2.5 w-full rounded-2xl border border-stone-200 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-50"
            >
              UPI didn&apos;t open? Switch to Pay at Counter (Cash)
            </button>
          </div>
        </div>
      )}

      {/* Automatic 1-5 Star Rating & Review Modal when Order is Completed */}
      {showRatingModal && activeOrder && (
        <StarRatingModal
          order={activeOrder}
          onSubmit={handleReviewSubmit}
          onClose={handleCloseRatingModal}
        />
      )}
    </div>
  );
}
