import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  ChefHat,
  Download,
  Edit3,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  Lock,
  Plus,
  Printer,
  QrCode,
  Send,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  UtensilsCrossed,
  Volume2,
  X,
} from 'lucide-react';
import {
  api,
  buildUpiPaymentUrl,
  CATEGORIES,
  formatINR,
  getStoredAdminToken,
  setStoredAdminToken,
  TABLE_NUMBERS,
} from '../utils/api';
import { getSocket } from '../utils/socket';
import { playNotificationSound, unlockAudio } from '../utils/sound';
import { VegBadge } from '../components/VegBadge';

const STATUS_BADGE = {
  'Order Received': 'bg-amber-100 text-amber-800 border-amber-200',
  Preparing: 'bg-blue-100 text-blue-800 border-blue-200',
  Ready: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Served: 'bg-purple-100 text-purple-800 border-purple-200',
  Completed: 'bg-stone-100 text-stone-600 border-stone-200',
};

const EMPTY_FORM = {
  name: '',
  category: 'Starters',
  description: '',
  price: '',
  isVeg: true,
  image: '',
  inStock: true,
};

export function AdminDashboardPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'menu' | 'qr' | 'settings'
  const [orders, setOrders] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [selectedTableFilter, setSelectedTableFilter] = useState(null);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    hotelName: 'Saffron & Stone Hotel',
    upiId: 'saffronstone@okicici',
    upiMerchantName: 'Saffron & Stone Hotel',
    currentPin: '',
    newPin: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState('');

  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const [alertBanner, setAlertBanner] = useState(null);

  // Menu modal state
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [menuForm, setMenuForm] = useState(EMPTY_FORM);
  const [savingMenu, setSavingMenu] = useState(false);

  // QR code state
  const [qrBaseUrl, setQrBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'
  );
  const [lanIp, setLanIp] = useState(null);
  const [singlePrintTable, setSinglePrintTable] = useState(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    async function verifySessionAndLoad() {
      const token = getStoredAdminToken();
      if (token) {
        try {
          const session = await api.checkAdminSession();
          if (session?.authenticated) {
            setIsAuthenticated(true);
          } else {
            setStoredAdminToken('');
          }
        } catch {
          setStoredAdminToken('');
        }
      }
      setAuthChecked(true);
    }
    verifySessionAndLoad();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    async function loadAll() {
      try {
        const [ordersData, menuData, reviewsData, netData, settingsData] =
          await Promise.all([
            api.getOrders(),
            api.getMenu(),
            api.getReviews(),
            api.getNetworkInfo().catch(() => null),
            api.getSettings().catch(() => null),
          ]);
        setOrders(ordersData);
        setMenuItems(menuData);
        setReviews(reviewsData);
        if (settingsData) {
          setSettingsForm((prev) => ({
            ...prev,
            hotelName: settingsData.hotelName || prev.hotelName,
            upiId: settingsData.upiId || prev.upiId,
            upiMerchantName: settingsData.upiMerchantName || prev.upiMerchantName,
          }));
        }
        if (netData?.primaryIp) {
          setLanIp(netData.primaryIp);
          if (
            typeof window !== 'undefined' &&
            (window.location.hostname === 'localhost' ||
              window.location.hostname === '127.0.0.1')
          ) {
            const port = window.location.port ? `:${window.location.port}` : '';
            setQrBaseUrl(`http://${netData.primaryIp}${port}`);
          }
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadAll();
  }, [isAuthenticated]);

  useEffect(() => {
    const socket = getSocket();
    socket.emit('join:role', 'admin');

    const handleOrderCreated = (newOrder) => {
      setOrders((prev) => {
        if (prev.some((o) => o._id === newOrder._id)) return prev;
        return [newOrder, ...prev];
      });
      if (soundEnabledRef.current) {
        playNotificationSound('order');
      }
      setAlertBanner({
        type: 'order',
        title: `New Order from Table ${newOrder.tableNumber}!`,
        subtitle: `${newOrder.items.length} item(s) • ${formatINR(newOrder.totalAmount)} (${newOrder.paymentStatus})`,
      });
    };

    const handleOrderUpdated = (updatedOrder) => {
      setOrders((prev) => {
        const exists = prev.some((o) => o._id === updatedOrder._id);
        if (!exists) return [updatedOrder, ...prev];
        return prev.map((o) => (o._id === updatedOrder._id ? updatedOrder : o));
      });
      if (updatedOrder.status === 'Ready') {
        if (soundEnabledRef.current) {
          playNotificationSound('ready');
        }
        setAlertBanner({
          type: 'ready',
          title: `Table ${updatedOrder.tableNumber} Food is Ready!`,
          subtitle: 'Chef marked order ready to serve.',
        });
      }
    };

    const handleMenuUpdated = async () => {
      try {
        const items = await api.getMenu();
        setMenuItems(items);
      } catch (err) {
        console.error(err);
      }
    };

    const handleReviewCreated = (review) => {
      setReviews((prev) => [review, ...prev]);
    };

    socket.on('order:created', handleOrderCreated);
    socket.on('order:updated', handleOrderUpdated);
    socket.on('menu:updated', handleMenuUpdated);
    socket.on('review:created', handleReviewCreated);

    return () => {
      socket.off('order:created', handleOrderCreated);
      socket.off('order:updated', handleOrderUpdated);
      socket.off('menu:updated', handleMenuUpdated);
      socket.off('review:created', handleReviewCreated);
    };
  }, []);

  // Auto-dismiss alert banner after 8s
  useEffect(() => {
    if (!alertBanner) return;
    const t = setTimeout(() => setAlertBanner(null), 8000);
    return () => clearTimeout(t);
  }, [alertBanner]);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'Completed'),
    [orders]
  );

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'Completed').slice(0, 10),
    [orders]
  );

  // Map tableNumber -> active order (most recent active)
  const tableOrderMap = useMemo(() => {
    const map = new Map();
    for (const order of activeOrders) {
      if (!map.has(order.tableNumber)) {
        map.set(order.tableNumber, order);
      }
    }
    return map;
  }, [activeOrders]);

  const displayedActiveOrders = useMemo(() => {
    if (!selectedTableFilter) return activeOrders;
    return activeOrders.filter((o) => o.tableNumber === selectedTableFilter);
  }, [activeOrders, selectedTableFilter]);

  const handleAdminAuthError = (err) => {
    if (err?.status === 401) {
      setStoredAdminToken('');
      setIsAuthenticated(false);
      setPinError('Session expired or locked. Please enter Admin PIN.');
      return true;
    }
    return false;
  };

  const handlePinLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    setPinError('');
    try {
      const { token } = await api.adminLogin(pinInput);
      setStoredAdminToken(token);
      setIsAuthenticated(true);
      setPinInput('');
    } catch (err) {
      setPinError(err.message || 'Invalid Admin PIN');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLockAdmin = () => {
    setStoredAdminToken('');
    setIsAuthenticated(false);
    setPinInput('');
    setPinError('');
  };

  const handleStatusChange = async (orderId, nextStatus, paymentStatus) => {
    try {
      const updated = await api.updateOrderStatus(
        orderId,
        nextStatus,
        undefined,
        paymentStatus
      );
      setOrders((prev) => prev.map((o) => (o._id === updated._id ? updated : o)));
    } catch (err) {
      if (!handleAdminAuthError(err)) alert(err.message);
    }
  };

  const handleTogglePaid = async (order) => {
    const nextPayment = order.paymentStatus === 'Paid' ? 'Pending' : 'Paid';
    try {
      const updated = await api.updateOrderPayment(order._id, nextPayment);
      setOrders((prev) => prev.map((o) => (o._id === updated._id ? updated : o)));
    } catch (err) {
      if (!handleAdminAuthError(err)) alert(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsFeedback('');
    try {
      const res = await api.updateSettings(settingsForm);
      setSettingsForm((prev) => ({
        ...prev,
        hotelName: res.hotelName,
        upiId: res.upiId,
        upiMerchantName: res.upiMerchantName,
        currentPin: '',
        newPin: '',
      }));
      setSettingsFeedback(
        res.pinUpdated
          ? 'Settings and Admin PIN updated successfully!'
          : 'Business UPI & hotel settings saved!'
      );
    } catch (err) {
      if (!handleAdminAuthError(err)) {
        setSettingsFeedback(`Error: ${err.message}`);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  // Menu CRUD handlers
  const openAddMenuModal = () => {
    setEditingItem(null);
    setMenuForm(EMPTY_FORM);
    setMenuModalOpen(true);
  };

  const openEditMenuModal = (item) => {
    setEditingItem(item);
    setMenuForm({
      name: item.name,
      category: item.category,
      description: item.description,
      price: String(item.price),
      isVeg: item.isVeg,
      image: item.image || '',
      inStock: item.inStock,
    });
    setMenuModalOpen(true);
  };

  const handleSaveMenu = async (e) => {
    e.preventDefault();
    setSavingMenu(true);
    try {
      const payload = {
        ...menuForm,
        price: Number(menuForm.price),
      };
      if (editingItem) {
        await api.updateMenuItem(editingItem._id, payload);
      } else {
        await api.createMenuItem(payload);
      }
      const items = await api.getMenu();
      setMenuItems(items);
      setMenuModalOpen(false);
    } catch (err) {
      if (!handleAdminAuthError(err)) alert(err.message);
    } finally {
      setSavingMenu(false);
    }
  };

  const handleToggleStock = async (item) => {
    try {
      const updated = await api.toggleMenuStock(item._id, !item.inStock);
      setMenuItems((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
    } catch (err) {
      if (!handleAdminAuthError(err)) alert(err.message);
    }
  };

  const handleDeleteMenuItem = async (item) => {
    if (!window.confirm(`Remove "${item.name}" from the menu?`)) return;
    try {
      await api.deleteMenuItem(item._id);
      setMenuItems((prev) => prev.filter((m) => m._id !== item._id));
    } catch (err) {
      if (!handleAdminAuthError(err)) alert(err.message);
    }
  };

  // Download single QR card as PNG with table label
  const downloadQrPng = (tableNum) => {
    const sourceCanvas = document.getElementById(`qr-canvas-${tableNum}`);
    if (!sourceCanvas) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 400;
    exportCanvas.height = 480;
    const ctx = exportCanvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Saffron & Stone Hotel', 200, 48);

    ctx.fillStyle = '#ea6005';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`TABLE ${tableNum}`, 200, 90);

    ctx.drawImage(sourceCanvas, 65, 115, 270, 270);

    ctx.fillStyle = '#57534e';
    ctx.font = '18px sans-serif';
    ctx.fillText('Scan to Order & Pay', 200, 425);

    ctx.fillStyle = '#a8a29e';
    ctx.font = '13px monospace';
    ctx.fillText(`/menu?table=${tableNum}`, 200, 452);

    const link = document.createElement('a');
    link.download = `table-${tableNum}-qr.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  };

  const printSingleQr = (tableNum) => {
    setSinglePrintTable(tableNum);
    setTimeout(() => {
      window.print();
      setSinglePrintTable(null);
    }, 100);
  };

  const printAllQrs = () => {
    setSinglePrintTable(null);
    setTimeout(() => window.print(), 100);
  };

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const samplePreviewUpiUrl = useMemo(
    () =>
      buildUpiPaymentUrl({
        upiId: settingsForm.upiId,
        merchantName: settingsForm.upiMerchantName || settingsForm.hotelName,
        amount: 100,
        note: 'Sample Test Payment',
      }),
    [settingsForm.upiId, settingsForm.upiMerchantName, settingsForm.hotelName]
  );

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-950 text-stone-300">
        Checking Admin session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-950 px-4 py-10">
        <div className="w-full max-w-sm rounded-3xl border border-stone-800 bg-stone-900 p-7 text-white shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/20 text-brand-400">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-center font-display text-2xl font-bold">
            Admin PIN Lock
          </h1>
          <p className="mt-1 text-center text-xs text-stone-400">
            Enter your restaurant Admin PIN to access orders, UPI settings, and QR codes.
          </p>

          <form onSubmit={handlePinLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-bold uppercase tracking-wider text-stone-400"
              >
                Admin PIN
              </label>
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                autoFocus
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN (default: 1234)"
                className="mt-1.5 w-full rounded-2xl border border-stone-700 bg-stone-950 px-4 py-3 text-center font-mono text-lg tracking-widest text-white outline-none focus:border-brand-500"
              />
            </div>

            {pinError && (
              <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-center text-xs font-semibold text-rose-300">
                {pinError}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-2xl bg-brand-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 disabled:opacity-60"
            >
              {loggingIn ? 'Verifying...' : 'Unlock Admin Dashboard'}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link to="/" className="text-xs text-stone-400 hover:text-white">
              ← Back to Hotel Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-stone-100"
      onClick={() => unlockAudio()}
    >
      {/* Top Admin Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-stone-900 text-brand-400">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-stone-900">
                Admin Command Center
              </h1>
              <p className="text-xs text-stone-500">
                20-Table Real-Time Operations • Saffron &amp; Stone
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNotificationSound('order');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                soundEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-stone-200 bg-stone-100 text-stone-500'
              }`}
            >
              {soundEnabled ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              {soundEnabled ? 'Sound Alerts ON' : 'Muted'}
            </button>

            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playNotificationSound('order');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Test Sound
            </button>

            <Link
              to="/kitchen"
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-stone-800"
            >
              <ChefHat className="h-3.5 w-3.5 text-brand-400" />
              Kitchen Display
            </Link>

            <button
              type="button"
              onClick={handleLockAdmin}
              title="Lock Admin Dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-rose-50 hover:text-rose-700"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'orders'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            Tables &amp; Orders ({activeOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'menu'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            Menu Management ({menuItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qr')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'qr'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <QrCode className="h-4 w-4" />
            QR Code Generator (20 Tables)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'settings'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Settings className="h-4 w-4" />
            UPI &amp; PIN Settings
          </button>
        </div>
      </header>

      {/* Live Notification Toast */}
      {alertBanner && (
        <div className="no-print fixed right-4 top-24 z-50 w-full max-w-sm animate-bounce rounded-2xl border border-brand-300 bg-stone-900 p-4 text-white shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold">{alertBanner.title}</p>
                <p className="mt-0.5 text-xs text-stone-300">{alertBanner.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlertBanner(null)}
              className="text-stone-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* TAB 1: 20 TABLES GRID & ACTIVE ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            {/* 20 Tables Overview Grid */}
            <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-stone-900">
                    20-Table Floor Map
                  </h2>
                  <p className="text-xs text-stone-500">
                    Click any occupied table to filter its orders ({tableOrderMap.size}/20 tables active)
                  </p>
                </div>
                {selectedTableFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedTableFilter(null)}
                    className="rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-200"
                  >
                    Show All Tables
                  </button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-4 gap-2.5 sm:grid-cols-5 md:grid-cols-10">
                {TABLE_NUMBERS.map((num) => {
                  const order = tableOrderMap.get(num);
                  const isSelected = selectedTableFilter === num;
                  const isReady = order?.status === 'Ready';

                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setSelectedTableFilter((prev) => (prev === num ? null : num))
                      }
                      className={`relative flex flex-col items-center justify-center rounded-2xl border p-3 text-center transition ${
                        isSelected
                          ? 'border-stone-900 bg-stone-900 text-white ring-2 ring-stone-900/20'
                          : isReady
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : order
                              ? 'border-brand-300 bg-brand-50 text-brand-900'
                              : 'border-stone-200 bg-stone-50 text-stone-500 hover:bg-stone-100'
                      }`}
                    >
                      <span className="text-xs font-extrabold">T{num}</span>
                      <span className="mt-1 text-[10px] font-semibold">
                        {order ? formatINR(order.totalAmount) : 'Free'}
                      </span>
                      {order && (
                        <span
                          className={`mt-1 inline-block h-2 w-2 rounded-full ${
                            isReady
                              ? 'animate-ping bg-emerald-500'
                              : order.status === 'Order Received'
                                ? 'bg-amber-500'
                                : 'bg-blue-500'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Active Orders */}
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-stone-900">
                  {selectedTableFilter
                    ? `Active Orders — Table ${selectedTableFilter}`
                    : `Incoming & Active Orders (${displayedActiveOrders.length})`}
                </h2>
              </div>

              {displayedActiveOrders.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
                  No active orders right now. Orders placed from table QR menus will appear here instantly.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {displayedActiveOrders.map((order) => (
                    <div
                      key={order._id}
                      className={`flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-sm ${
                        order.status === 'Ready'
                          ? 'border-emerald-400 ring-2 ring-emerald-200'
                          : order.status === 'Order Received'
                            ? 'border-amber-300'
                            : 'border-stone-200'
                      }`}
                    >
                      <div>
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-xl bg-stone-900 px-3 py-1 text-sm font-extrabold text-white">
                                Table {order.tableNumber}
                              </span>
                              <span className="font-mono text-xs text-stone-400">
                                {order.orderNumber}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-stone-400">
                              {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              • {order.paymentMethod}
                            </p>
                          </div>

                          <span
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                              STATUS_BADGE[order.status] || 'bg-stone-100'
                            }`}
                          >
                            {order.status === 'Ready' ? 'Ready to Serve!' : order.status}
                          </span>
                        </div>

                        {/* Ordered Items */}
                        <div className="mt-4 space-y-2 border-y border-stone-100 py-3">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${item.menuItemId}-${idx}`}
                              className="flex items-center justify-between text-sm"
                            >
                              <div className="flex items-center gap-2">
                                <VegBadge isVeg={item.isVeg} />
                                <span className="font-semibold text-stone-800">
                                  {item.quantity} × {item.name}
                                </span>
                              </div>
                              <span className="text-xs font-bold text-stone-600">
                                {formatINR(item.price * item.quantity)}
                              </span>
                            </div>
                          ))}
                          {order.notes && (
                            <p className="mt-2 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                              Note: {order.notes}
                            </p>
                          )}
                        </div>

                        {/* Total & Payment Status */}
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-[11px] text-stone-400">
                              Total (incl. 5% GST)
                            </p>
                            <p className="text-lg font-extrabold text-stone-900">
                              {formatINR(order.totalAmount)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleTogglePaid(order)}
                            title="Click to verify/toggle Paid status"
                            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                              order.paymentStatus === 'Paid'
                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                : order.paymentStatus === 'Pending Verification'
                                  ? 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                                  : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                            }`}
                          >
                            Payment: {order.paymentStatus}
                          </button>
                        </div>

                        {order.utrNumber && (
                          <div
                            className={`mt-2.5 flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                              order.paymentStatus === 'Paid'
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'border border-blue-200 bg-blue-50 text-blue-900'
                            }`}
                          >
                            <span className="font-semibold">
                              UPI UTR: <span className="font-mono font-bold">{order.utrNumber}</span>
                            </span>
                            {order.paymentStatus !== 'Paid' && (
                              <button
                                type="button"
                                onClick={() => handleTogglePaid(order)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-800"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Verify Paid
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Workflow Action Buttons */}
                      <div className="mt-4 flex flex-wrap gap-2 pt-2">
                        {order.status === 'Order Received' &&
                          order.paymentStatus === 'Pending Verification' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(order._id, 'Preparing', 'Paid')
                              }
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Verify &amp; Send to Kitchen
                            </button>
                          )}

                        {order.status === 'Order Received' &&
                          order.paymentStatus !== 'Pending Verification' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(order._id, 'Preparing')}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
                            >
                              <Send className="h-3.5 w-3.5" />
                              Send to Kitchen
                            </button>
                          )}

                        {(order.status === 'Preparing' || order.status === 'Ready') && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(order._id, 'Served')}
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-bold text-white shadow-sm ${
                              order.status === 'Ready'
                                ? 'bg-emerald-600 hover:bg-emerald-700'
                                : 'bg-stone-700 hover:bg-stone-800'
                            }`}
                          >
                            <UtensilsCrossed className="h-3.5 w-3.5" />
                            Mark Served
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleStatusChange(order._id, 'Completed')}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-stone-900 px-3 py-2.5 text-xs font-bold text-white hover:bg-stone-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          Mark Completed
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Completed Orders & Guest Reviews */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
                <h3 className="text-base font-bold text-stone-900">
                  Recently Completed Orders
                </h3>
                {completedOrders.length === 0 ? (
                  <p className="mt-3 text-xs text-stone-500">
                    Completed orders will appear here.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-stone-100">
                    {completedOrders.map((o) => (
                      <div
                        key={o._id}
                        className="flex items-center justify-between py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-bold text-stone-900">
                            Table {o.tableNumber}
                          </span>{' '}
                          <span className="text-stone-400">({o.orderNumber})</span>
                          <p className="text-stone-500">
                            {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-stone-900">
                            {formatINR(o.totalAmount)}
                          </p>
                          <span className="text-[11px] font-semibold text-emerald-600">
                            {o.paymentStatus}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-stone-900">
                    Guest Ratings &amp; Reviews
                  </h3>
                  {avgRating && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      {avgRating} / 5 ({reviews.length})
                    </span>
                  )}
                </div>
                {reviews.length === 0 ? (
                  <p className="mt-3 text-xs text-stone-500">
                    Ratings submitted by customers after order completion will appear here live.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {reviews.slice(0, 6).map((rev) => (
                      <div
                        key={rev._id}
                        className="rounded-2xl border border-stone-100 bg-stone-50 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-stone-800">
                            Table {rev.tableNumber}
                          </span>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3.5 w-3.5 ${
                                  s <= rev.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-stone-300'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        {rev.comment && (
                          <p className="mt-1 text-xs text-stone-600">{rev.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: MENU MANAGEMENT */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-stone-900">
                  Digital Menu Management
                </h2>
                <p className="text-xs text-stone-500">
                  Changes sync immediately to all 20 table QR menus in real time.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddMenuModal}
                className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                Add New Dish
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {menuItems.map((item) => (
                <div
                  key={item._id}
                  className={`flex flex-col justify-between rounded-3xl border bg-white p-4 shadow-sm ${
                    item.inStock ? 'border-stone-200' : 'border-rose-200 bg-rose-50/30'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <VegBadge isVeg={item.isVeg} />
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-600">
                          {item.category}
                        </span>
                      </div>
                      <span className="text-base font-extrabold text-stone-900">
                        {formatINR(item.price)}
                      </span>
                    </div>

                    <h3 className="mt-2 text-base font-bold text-stone-900">
                      {item.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                    <button
                      type="button"
                      onClick={() => handleToggleStock(item)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        item.inStock
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                      }`}
                    >
                      {item.inStock ? 'In Stock' : 'Out of Stock'}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditMenuModal(item)}
                        className="rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-100"
                        title="Edit dish"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMenuItem(item)}
                        className="rounded-xl border border-stone-200 p-2 text-rose-600 hover:bg-rose-50"
                        title="Delete dish"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: QR CODE GENERATOR FOR 20 TABLES */}
        {activeTab === 'qr' && (
          <div className="space-y-5">
            <div className="no-print flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex-1 min-w-[240px]">
                <h2 className="text-lg font-bold text-stone-900">
                  Table QR Code Generator (Tables 1–20)
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Each QR points to <code className="rounded bg-stone-100 px-1">/menu?table=N</code>. Change the Base URL below to your server IP or domain before printing for mobile scanning.
                </p>
                <div className="mt-3 max-w-xl">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Base URL for QR Links
                  </label>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <input
                      type="url"
                      value={qrBaseUrl}
                      onChange={(e) => setQrBaseUrl(e.target.value.replace(/\/$/, ''))}
                      className="min-w-[240px] flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 font-mono text-xs text-stone-800 outline-none focus:border-brand-500 focus:bg-white"
                    />
                    {lanIp && (
                      <button
                        type="button"
                        onClick={() => {
                          const port = window.location.port ? `:${window.location.port}` : '';
                          setQrBaseUrl(`http://${lanIp}${port}`);
                        }}
                        className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
                      >
                        Use Wi-Fi IP ({lanIp})
                      </button>
                    )}
                  </div>
                  {qrBaseUrl.includes('localhost') && (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-700">
                      Note: Mobile phones cannot scan localhost. Use your PC&apos;s Wi-Fi IP (e.g. http://192.168.x.x:5173) or a tunnel URL.
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={printAllQrs}
                className="inline-flex items-center gap-2 rounded-2xl bg-stone-900 px-5 py-3 text-xs font-bold text-white shadow-sm hover:bg-stone-800"
              >
                <Printer className="h-4 w-4" />
                Print All 20 QR Cards
              </button>
            </div>

            <div className="print-grid grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {TABLE_NUMBERS.map((num) => {
                const targetUrl = `${qrBaseUrl}/menu?table=${num}`;
                const hideInSinglePrint =
                  singlePrintTable !== null && singlePrintTable !== num;

                return (
                  <div
                    key={num}
                    className={`print-card flex flex-col items-center rounded-3xl border border-stone-200 bg-white p-5 text-center shadow-sm ${
                      hideInSinglePrint ? 'no-print' : ''
                    }`}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-widest text-brand-600">
                      Saffron &amp; Stone
                    </p>
                    <h3 className="mt-0.5 font-display text-xl font-bold text-stone-900">
                      Table {num}
                    </h3>

                    <div className="mt-3 rounded-2xl border border-stone-100 bg-white p-3">
                      <QRCodeCanvas
                        id={`qr-canvas-${num}`}
                        value={targetUrl}
                        size={160}
                        level="H"
                        includeMargin={false}
                      />
                    </div>

                    <p className="mt-2.5 text-xs font-semibold text-stone-600">
                      Scan to View Menu &amp; Order
                    </p>
                    <a
                      href={`/menu?table=${num}`}
                      target="_blank"
                      rel="noreferrer"
                      className="no-print mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-brand-600 hover:underline"
                    >
                      /menu?table={num}
                      <ExternalLink className="h-3 w-3" />
                    </a>

                    <div className="no-print mt-4 flex w-full gap-2">
                      <button
                        type="button"
                        onClick={() => downloadQrPng(num)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => printSingleQr(num)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-900 py-2 text-xs font-bold text-white hover:bg-stone-800"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: BUSINESS UPI & ADMIN PIN SETTINGS */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleSaveSettings}
              className="space-y-5 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm lg:col-span-2"
            >
              <div>
                <h2 className="text-lg font-bold text-stone-900">
                  Restaurant UPI &amp; Security Settings
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Configure your verified Business UPI ID (GPay for Business / PhonePe Business / Paytm Business) so all table payments go directly to the restaurant bank account with 0% commission.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-stone-700">
                    Hotel / Restaurant Name
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.hotelName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, hotelName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700">
                    UPI Merchant Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.upiMerchantName}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        upiMerchantName: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Business / Merchant UPI ID
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.upiId}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, upiId: e.target.value })
                  }
                  placeholder="e.g. myrestaurant@okicici or Q123456@ybl"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand-500"
                />
                <p className="mt-1 text-[11px] text-amber-700">
                  Tip: Use a Business/Merchant UPI ID rather than a personal one so GPay/PhonePe links work reliably and announce payments on your Soundbox.
                </p>
              </div>

              <div className="border-t border-stone-100 pt-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-brand-600" />
                  <h3 className="text-sm font-bold text-stone-900">
                    Change Admin PIN (Optional)
                  </h3>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700">
                      Current PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={settingsForm.currentPin}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, currentPin: e.target.value })
                      }
                      placeholder="Current PIN"
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700">
                      New PIN (4–8 digits)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={settingsForm.newPin}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, newPin: e.target.value })
                      }
                      placeholder="Leave blank to keep current"
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm outline-none focus:border-brand-500"
                    />
                  </div>
                </div>
              </div>

              {settingsFeedback && (
                <p
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                    settingsFeedback.startsWith('Error:')
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {settingsFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-2xl bg-brand-600 px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
              >
                {savingSettings ? 'Saving Settings...' : 'Save UPI & Security Settings'}
              </button>
            </form>

            {/* Live ₹100 Test UPI QR Preview */}
            <div className="flex flex-col items-center justify-center rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-sm">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-700">
                Live ₹100 Test QR Preview
              </span>
              <h3 className="mt-3 font-display text-lg font-bold text-stone-900">
                {settingsForm.upiMerchantName || settingsForm.hotelName}
              </h3>
              <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-3">
                <QRCodeCanvas
                  value={samplePreviewUpiUrl}
                  size={170}
                  level="M"
                  includeMargin={false}
                />
              </div>
              <p className="mt-3 font-mono text-xs font-semibold text-stone-700">
                {settingsForm.upiId}
              </p>
              <p className="mt-1 text-[11px] text-stone-500">
                Scan with your own phone to verify the recipient name and UPI ID before going live.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Add/Edit Menu Item Modal */}
      {menuModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-display text-xl font-bold text-stone-900">
                {editingItem ? 'Edit Dish' : 'Add New Dish'}
              </h3>
              <button
                type="button"
                onClick={() => setMenuModalOpen(false)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMenu} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-stone-700">Dish Name</label>
                <input
                  required
                  type="text"
                  value={menuForm.name}
                  onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })}
                  placeholder="e.g. Truffle Mushroom Kulcha"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700">Category</label>
                  <select
                    value={menuForm.category}
                    onChange={(e) => setMenuForm({ ...menuForm, category: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700">
                    Price (₹ INR)
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={menuForm.price}
                    onChange={(e) => setMenuForm({ ...menuForm, price: e.target.value })}
                    placeholder="290"
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Description
                </label>
                <textarea
                  required
                  rows={2}
                  value={menuForm.description}
                  onChange={(e) =>
                    setMenuForm({ ...menuForm, description: e.target.value })
                  }
                  placeholder="Short appetizing description..."
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Image URL (Optional)
                </label>
                <input
                  type="url"
                  value={menuForm.image}
                  onChange={(e) => setMenuForm({ ...menuForm, image: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-xs outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-stone-700">
                  <input
                    type="checkbox"
                    checked={menuForm.isVeg}
                    onChange={(e) =>
                      setMenuForm({ ...menuForm, isVeg: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-stone-300 text-emerald-600"
                  />
                  Vegetarian Dish
                </label>

                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-stone-700">
                  <input
                    type="checkbox"
                    checked={menuForm.inStock}
                    onChange={(e) =>
                      setMenuForm({ ...menuForm, inStock: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-stone-300 text-brand-600"
                  />
                  In Stock
                </label>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setMenuModalOpen(false)}
                  className="flex-1 rounded-2xl border border-stone-200 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMenu}
                  className="flex-1 rounded-2xl bg-brand-600 py-2.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {savingMenu ? 'Saving...' : editingItem ? 'Update Dish' : 'Add Dish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
