// Prefer relative API path in dev and use VITE_API_BASE to override in production
const API_BASE = import.meta.env.VITE_API_BASE || '/api';
// Derive the server origin (without /api suffix) for assets like /uploads
const API_ORIGIN = API_BASE.replace(/\/?api\/?$/, '');
// Export API_ORIGIN so other client modules (e.g., socket) can reuse the resolved backend origin
export { API_ORIGIN };

// Safely retrieve token from storage, ignoring legacy string values like "undefined" or "null"
const getToken = () => {
  try {
    const t = localStorage.getItem('token');
    if (!t || t === 'undefined' || t === 'null' || (typeof t === 'string' && t.trim() === '')) return null;
    return t;
  } catch {
    return null;
  }
};

const getScopedToken = (key) => {
  try {
    const t = localStorage.getItem(key);
    if (!t || t === 'undefined' || t === 'null' || (typeof t === 'string' && t.trim() === '')) return null;
    return t;
  } catch { return null }
}
// Admin tokens: support per-subrole storage to avoid clobbering across Admin/Cashier/Delivery
const getAdminToken = () => getScopedToken('admin_token')
const getAdminTokenScoped = (subrole) => getScopedToken(`admin_token_${subrole}`)
const getAdminUserScoped = (subrole) => {
  try {
    const u = localStorage.getItem(`admin_user_${subrole}`)
    if (!u || u === 'undefined' || u === 'null' || (typeof u === 'string' && u.trim() === '')) return null
    return JSON.parse(u)
  } catch { return null }
}
const adminActiveKey = 'admin_active'
const inferAdminScopeFromPath = () => {
  try {
    const p = typeof window !== 'undefined' ? window.location.pathname : ''
    if (p.startsWith('/delivery')) return 'delivery'
    if (p.startsWith('/cashier')) return 'cashier'
    return 'admin'
  } catch { return 'admin' }
}
const getActiveAdminSubrole = () => {
  try {
    const routeScope = inferAdminScopeFromPath()
    const stored = localStorage.getItem(adminActiveKey)
    // Prefer route-based scope; if it differs from stored, update stored+aliases
    const scope = routeScope || stored || 'admin'
    if (!stored || stored !== scope) setActiveAdminSubrole(scope)
    return scope
  } catch { return 'admin' }
}
const setActiveAdminSubrole = (subrole) => {
  try {
    const s = subrole || 'admin'
    localStorage.setItem(adminActiveKey, s)
    // keep backward-compat aliases in sync
    const aliasT = getAdminTokenScoped(s)
    const aliasU = getAdminUserScoped(s)
    if (aliasT) localStorage.setItem('admin_token', aliasT); else localStorage.removeItem('admin_token')
    if (aliasU) localStorage.setItem('admin_user', JSON.stringify(aliasU)); else localStorage.removeItem('admin_user')
  } catch {}
}
const getCustomerToken = () => getScopedToken('customer_token')

// Determine if a given API path+method is admin-only.
// Orders nuance:
// - Admin: GET /orders (board data), PATCH /orders/:id/status
// - Customer: POST /orders (create), GET /orders/me
const isAdminEndpoint = (path, method = 'GET') => {
  const p = String(path || '');
  const m = String(method || 'GET').toUpperCase();
  // Orders: admin-only when GET collection or PATCH status path
  if (p === '/orders' || p.startsWith('/orders?')) return m === 'GET';
  if (/^\/orders\/[^/]+\/status$/.test(p)) return true;
  if (/^\/orders\/[^/]+\/admin-cancel$/.test(p)) return true;
  if (/^\/orders\/[^/]+\/confirm-delivered$/.test(p)) {
    // POST: customer confirms delivered; PATCH: admin/delivery action
    return m !== 'POST';
  }
  // Admin can delete canceled orders: DELETE /orders/:id should be treated as admin endpoint
  if (/^\/orders\/[^/]+$/.test(p)) {
    if (m === 'DELETE') return true;
  }
  if (p === '/orders/pos') return true; // POS order creation (cashier/admin)
  if (p.startsWith('/orders/me')) return false;
  if (p === '/orders' && m === 'POST') return false; // customer creates order
  // Other known admin areas: keep as admin
  if (p.startsWith('/admin')) return true;
  if (p.startsWith('/settings') || p.startsWith('/analytics') || p.startsWith('/addons')) return true;
  if (p.startsWith('/bilao') || p.startsWith('/bilao-') || p.startsWith('/bilaoSets') || p.startsWith('/bilaoItems') || p.startsWith('/fixed-bilao')) return true;
  // Deliveries API is admin (delivery/admin subroles)
  if (p.startsWith('/deliveries')) return true;
  // Delivery riders management is admin only
  if (p.startsWith('/delivery-riders')) return true;
  // Customer admin endpoints (list and flag management)
  if (p.startsWith('/customers/admin')) return true;
  // Treat /menu as admin only for mutating requests (defensive); GET menu is public
  if (p.startsWith('/menu')) return ['POST','PUT','PATCH','DELETE'].includes(m) || (p === '/menu' && m === 'GET');
  // Feedbacks:
  // - Admin: GET /feedbacks (root list)
  // - Customer: GET /feedbacks/mine, POST /feedbacks
  if (p.startsWith('/feedbacks/ai-summary')) return true;
  if (p === '/feedbacks' || p.startsWith('/feedbacks?')) return m === 'GET';
  if (p.startsWith('/feedbacks/mine')) return false;
  if (p.startsWith('/feedbacks')) return false;
  return false;
}

export async function api(path, { method = 'GET', body, auth = false } = {}) {
  const isFormData = (typeof FormData !== 'undefined') && body instanceof FormData;
  const headers = {};
  if (!isFormData) headers['Content-Type'] = 'application/json';
  // Pre-flight: if this is an admin API, ensure an admin token/user exists, otherwise redirect
  if (auth && isAdminEndpoint(path, method)) {
    const scope = getActiveAdminSubrole();
    // Ensure aliases reflect current scope for legacy code
    setActiveAdminSubrole(scope);
    const u = getAdminUserScoped(scope) || Auth.user('admin') || Auth.user();
    const t = getAdminTokenScoped(scope) || getAdminToken();
    if (!t || !u || u.role !== 'admin') {
      try { Auth.clearRole('admin') } catch {}
      if (typeof window !== 'undefined') window.location.href = '/admin/login'
      throw new Error('Admin login required')
    }
  }
  // Pick role-appropriate token without cross-role fallback
  if (auth) {
    const tokenForRequest = isAdminEndpoint(path, method)
      ? (getAdminTokenScoped(getActiveAdminSubrole()) || getAdminToken())
      : getCustomerToken();
    if (tokenForRequest) headers['Authorization'] = `Bearer ${tokenForRequest}`;
  }
  const payload = isFormData ? body : (body ? JSON.stringify(body) : undefined);
  const res = await fetch(`${API_BASE}${path}`, { method, headers, body: payload });
  let data;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!res.ok) {
    let msg = data && data.message ? data.message : `Request failed (${res.status})`;
    // Append server-provided error details if present and not duplicated
    if (data && data.error && typeof data.error === 'string' && !msg.includes(data.error)) {
      msg += `: ${data.error}`;
    }
    // Friendly handling for auth failures
    if (res.status === 401 || res.status === 403) {
      const isAdminApi = isAdminEndpoint(path, method);
      try { Auth.clearRole(isAdminApi ? 'admin' : 'customer') } catch {}
      // Optional global toast
      if (typeof window !== 'undefined' && window.__APP_TOAST) {
        window.__APP_TOAST({ title: isAdminApi ? 'Admin login required' : 'Login required', body: 'Please sign in to continue.', type: 'warning' })
      } else if (typeof window !== 'undefined') {
        // Fallback minimal UX instead of alert storm
        console.warn(isAdminApi ? 'Admin login required' : 'Login required');
      }
      if (typeof window !== 'undefined') {
        window.location.href = isAdminApi ? '/admin/login' : '/login'
      }
    }
    const err = new Error(msg);
    // Attach raw response for richer client error handling if needed
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const Auth = {
  save: (token, user) => {
    // Persist role-specific tokens to avoid clobbering across roles
    if (user && user.role === 'admin') {
      const sub = user.adminRole || 'admin'
      localStorage.setItem(`admin_token_${sub}`, token)
      localStorage.setItem(`admin_user_${sub}`, JSON.stringify(user))
      // update active scope + legacy aliases for compatibility
      setActiveAdminSubrole(sub)
    } else {
      localStorage.setItem('customer_token', token);
      localStorage.setItem('customer_user', JSON.stringify(user));
    }
    // Keep generic keys only as the currently active context (best-effort)
    try {
      const scope = user?.role === 'admin' ? (user.adminRole || 'admin') : null
      if (scope) {
        localStorage.setItem('token', token)
        localStorage.setItem('user', JSON.stringify(user))
      } else {
        // For customer
        localStorage.setItem('token', token)
        localStorage.setItem('user', JSON.stringify(user))
      }
    } catch {}
  },
  migrate: () => {
    try {
      const genericU = localStorage.getItem('user');
      const genericT = localStorage.getItem('token');
      if (genericU && genericU !== 'undefined' && genericU !== 'null' && genericT && genericT !== 'undefined' && genericT !== 'null') {
        const parsed = JSON.parse(genericU);
        if (parsed && typeof parsed === 'object') {
          if (parsed.role === 'admin') {
            if (!localStorage.getItem('admin_user')) localStorage.setItem('admin_user', genericU);
            if (!localStorage.getItem('admin_token')) localStorage.setItem('admin_token', genericT);
          } else {
            if (!localStorage.getItem('customer_user')) localStorage.setItem('customer_user', genericU);
            if (!localStorage.getItem('customer_token')) localStorage.setItem('customer_token', genericT);
          }
        }
      }
    } catch {}
  },
  tokenFor: (role) => {
    if (role === 'admin') return getAdminTokenScoped(getActiveAdminSubrole()) || getAdminToken();
    if (role === 'customer') return getCustomerToken();
    return Auth.token();
  },
  clear: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    localStorage.removeItem('admin_token_admin');
    localStorage.removeItem('admin_token_cashier');
    localStorage.removeItem('admin_token_delivery');
    localStorage.removeItem('admin_user_admin');
    localStorage.removeItem('admin_user_cashier');
    localStorage.removeItem('admin_user_delivery');
    localStorage.removeItem('admin_active');
    localStorage.removeItem('customer_token');
    localStorage.removeItem('customer_user');
  },
  clearRole: (role) => {
    if (role === 'admin') {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      localStorage.removeItem('admin_token_admin');
      localStorage.removeItem('admin_token_cashier');
      localStorage.removeItem('admin_token_delivery');
      localStorage.removeItem('admin_user_admin');
      localStorage.removeItem('admin_user_cashier');
      localStorage.removeItem('admin_user_delivery');
      localStorage.removeItem('admin_active');
      // if generic user is admin, clear it too
      try { const u = JSON.parse(localStorage.getItem('user')||'null'); if (u?.role === 'admin') { localStorage.removeItem('token'); localStorage.removeItem('user'); } } catch {}
    } else {
      localStorage.removeItem('customer_token');
      localStorage.removeItem('customer_user');
      try { const u = JSON.parse(localStorage.getItem('user')||'null'); if (!u || u.role !== 'admin') { localStorage.removeItem('token'); localStorage.removeItem('user'); } } catch {}
    }
  },
  user: (role) => {
    try {
      if (role === 'admin') {
        // Prefer active subrole
        const sub = getActiveAdminSubrole()
        const us = localStorage.getItem(`admin_user_${sub}`)
        if (us && us !== 'undefined' && us !== 'null' && us.trim() !== '') return JSON.parse(us)
        const u = localStorage.getItem('admin_user');
        if (u && u !== 'undefined' && u !== 'null' && u.trim() !== '') return JSON.parse(u);
      } else if (role === 'customer') {
        const u = localStorage.getItem('customer_user');
        if (u && u !== 'undefined' && u !== 'null' && u.trim() !== '') return JSON.parse(u);
      }
      const u = localStorage.getItem('user');
      if (!u || u === 'undefined' || u === 'null' || (typeof u === 'string' && u.trim() === '')) return null;
      const parsed = JSON.parse(u);
      if (!parsed || typeof parsed !== 'object') return null;
      if (!role) return parsed;
      // Only fallback to generic if roles match
      if (role === 'admin' && parsed.role === 'admin') return parsed;
      if (role === 'customer' && parsed.role !== 'admin') return parsed;
      return null;
    } catch {
      try { localStorage.removeItem('user') } catch {}
      return null;
    }
  },
  token: () => {
    try {
      const t = localStorage.getItem('token');
      if (!t || t === 'undefined' || t === 'null' || (typeof t === 'string' && t.trim() === '')) return null;
      return t;
    } catch {
      return null;
    }
  }
};

// Backward-compat: some admin pages may import { AdminAuth } from 'lib/api'.
// Provide an alias to avoid breaking older code.
export const AdminAuth = Auth;

// Build absolute URL for assets stored on the server (e.g., /uploads/xyz.jpg)
export function assetUrl(url){
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) return url; // already absolute
  if (url.startsWith('/uploads')) return `${API_ORIGIN}${url}`;
  return url;
}
