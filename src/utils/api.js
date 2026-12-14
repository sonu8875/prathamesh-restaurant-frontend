const API_BASE = `${import.meta.env.VITE_API_URL}/api`;

const ADMIN_TOKEN_KEY = 'saffron_admin_token';

export function getStoredAdminToken() {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request(path, options = {}) {
  const token = getStoredAdminToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'x-admin-token': token } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getMenu: () => request('/menu'),
  createMenuItem: (payload) =>
    request('/menu', { method: 'POST', body: JSON.stringify(payload) }),
  updateMenuItem: (id, payload) =>
    request(`/menu/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleMenuStock: (id, inStock) =>
    request(`/menu/${id}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ inStock }),
    }),
  deleteMenuItem: (id) => request(`/menu/${id}`, { method: 'DELETE' }),
  seedMenu: () => request('/menu/seed', { method: 'POST' }),

  getOrders: (params = '') => request(`/orders${params ? `?${params}` : ''}`),
  getLatestTableOrder: (tableNumber) => request(`/orders/table/${tableNumber}/latest`),
  getOrderById: (id) => request(`/orders/${id}`),
  createOrder: (payload) =>
    request('/orders', { method: 'POST', body: JSON.stringify(payload) }),
  updateOrderStatus: (id, status, markPaid, paymentStatus) =>
    request(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, markPaid, paymentStatus }),
    }),
  updateOrderPayment: (id, paymentStatus) =>
    request(`/orders/${id}/payment`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus }),
    }),
  submitOrderReview: (id, payload) =>
    request(`/orders/${id}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dismissOrderReview: (id) =>
    request(`/orders/${id}/review/dismiss`, {
      method: 'POST',
    }),

  getReviews: () => request('/reviews'),
  getNetworkInfo: () => request('/network-info'),

  adminLogin: (pin) =>
    request('/admin/login', { method: 'POST', body: JSON.stringify({ pin }) }),
  checkAdminSession: () => request('/admin/session'),
  getSettings: () => request('/admin/settings'),
  updateSettings: (payload) =>
    request('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),
};

export function buildUpiPaymentUrl({ upiId, merchantName, amount, note }) {
  const params = new URLSearchParams({
    pa: upiId || 'saffronstone@okicici',
    pn: merchantName || 'Saffron & Stone Hotel',
    am: Number(amount || 0).toFixed(2),
    cu: 'INR',
    tn: note || 'Restaurant Table Order',
  });
  return `upi://pay?${params.toString()}`;
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export const CATEGORIES = ['Starters', 'Main Course', 'Beverages', 'Desserts'];
export const TABLE_NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1);
