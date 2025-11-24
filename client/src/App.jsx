import { Routes, Route, Navigate, Link, NavLink } from 'react-router-dom'
import React, { useEffect, useState } from 'react'
import { Auth } from './lib/api'
import CustomerRegister from './pages/customer/Register.jsx'
import CustomerLogin from './pages/customer/Login.jsx'
import Verify from './pages/customer/Verify.jsx'
import Menu from './pages/customer/Menu.jsx'
import Product from './pages/customer/Product.jsx'
import Cart from './pages/customer/Cart.jsx'
import Checkout from './pages/customer/Checkout.jsx'
import Track from './pages/customer/Track.jsx'
import History from './pages/customer/History.jsx'
import Profile from './pages/customer/Profile.jsx'
import Address from './pages/customer/Address.jsx'
import Feedback from './pages/customer/Feedback.jsx'
import RateOrders from './pages/customer/RateOrders.jsx'
import OrderConfirmed from './pages/customer/OrderConfirmed.jsx'
import AdminLogin from './pages/admin/AdminLogin.jsx'
import Pos from './pages/cashier/Pos.jsx'
import DeliveryRider from './pages/delivery/DeliveryRider.jsx'
import Dashboard from './pages/admin/Dashboard.jsx'
import Orders from './pages/admin/Orders.jsx'
import ConfirmedDeliveries from './pages/admin/ConfirmedDeliveries.jsx'
import ManageMenu from './pages/admin/ManageMenu.jsx'
import BilaoManagement from './pages/admin/BilaoManagement.jsx'
import AdminFeedbacks from './pages/admin/Feedbacks.jsx'
import Settings from './pages/admin/Settings.jsx'
import OperatingHours from './pages/admin/OperatingHours.jsx'
import CustomerList from './pages/admin/CustomerList.jsx'
import HeaderClock from './components/HeaderClock.jsx'
import AdminNavbar from './components/AdminNavbar.jsx'
import ActionBroadcastModal from './components/ActionBroadcastModal.jsx'
import './admin.css'
import meslogo from '../img/meslogo.png'

const RequireAuth = ({ children, role }) => {
  if (role === 'admin') {
    const adminUser = Auth.user('admin');
    const adminToken = Auth.tokenFor('admin');
    if (!adminUser || !adminToken) return <Navigate to="/admin/login" replace />
    return children;
  }
  const customerUser = Auth.user('customer');
  const customerToken = Auth.tokenFor('customer');
  if (!customerUser || !customerToken) return <Navigate to="/login" replace />
  return children;
}

// Restrict admin routes to specific subroles when needed
const RequireAdminSubrole = ({ children, allow }) => {
  const u = Auth.user('admin') || Auth.user();
  const ar = (u && u.adminRole) || 'admin';
  if (!Array.isArray(allow) || allow.length === 0) return children;
  if (!allow.includes(ar)) return <Navigate to="/admin/login" replace />
  return children;
}

// Standalone staff guard without admin layout
const RequireStaff = ({ children, allow }) => (
  <RequireAuth role="admin">
    <RequireAdminSubrole allow={allow}>{children}</RequireAdminSubrole>
  </RequireAuth>
)

export default function App() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // Persist collapsed state across reloads
  useEffect(() => {
    try {
      const saved = localStorage.getItem('admin_sidebar_collapsed')
      if (saved === '1') setSidebarCollapsed(true)
    } catch {}
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('admin_sidebar_collapsed', sidebarCollapsed ? '1' : '0')
    } catch {}
  }, [sidebarCollapsed])
  // Provide a minimal global toast handler for cross-page messages
  if (typeof window !== 'undefined' && !window.__APP_TOAST) {
    window.__APP_TOAST = ({ title, body, type }) => {
      const id = 'global-toast-container'
      let el = document.getElementById(id)
      if (!el) {
        el = document.createElement('div')
        el.id = id
        el.className = 'toast-container'
        document.body.appendChild(el)
      }
      const toast = document.createElement('div')
      toast.className = `toast ${type||''}`
      toast.innerHTML = `
        ${title ? `<div class="title">${title}</div>` : ''}
        ${body ? `<div class="body">${body}</div>` : ''}
      `
      el.appendChild(toast)
      setTimeout(()=>{ toast.style.opacity='0'; setTimeout(()=> toast.remove(), 350) }, 2500)
    }
  }
  return (
    <>
      <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/register" element={<CustomerRegister />} />
      <Route path="/login" element={<CustomerLogin />} />
  <Route path="/menu" element={<Menu />} />
  <Route path="/verify" element={<Verify />} />
      <Route path="/product/:id" element={<Product />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
  <Route path="/order-confirmed" element={<RequireAuth><OrderConfirmed /></RequireAuth>} />
  <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
  <Route path="/address" element={<RequireAuth><Address /></RequireAuth>} />
  <Route path="/track/:id" element={<RequireAuth><Track /></RequireAuth>} />
  <Route path="/track" element={<RequireAuth><Track /></RequireAuth>} />
      <Route path="/history" element={<RequireAuth><History /></RequireAuth>} />
  <Route path="/feedback/:orderId" element={<RequireAuth><Feedback /></RequireAuth>} />
  <Route path="/rate-orders" element={<RequireAuth><RateOrders /></RequireAuth>} />

      <Route path="/admin/login" element={<AdminLogin />} />
      {/* Standalone staff apps (no admin layout) */}
      <Route path="/cashier" element={
        <RequireStaff allow={["cashier","admin"]}>
          <Pos />
        </RequireStaff>
      } />
      <Route path="/delivery" element={
        <RequireStaff allow={["delivery","admin"]}>
          <DeliveryRider />
        </RequireStaff>
      } />
      <Route path="/admin/*" element={
        <RequireAuth role="admin">
          <div className={`admin-layout${sidebarCollapsed ? ' collapsed' : ''}`}>
            {/* Admin-only broadcast modal lives inside admin layout so it never appears on customer pages */}
            <ActionBroadcastModal />
            <div className="admin-top">
              <AdminNavbar collapsed={sidebarCollapsed} onToggleSidebar={()=> setSidebarCollapsed(v=> !v)} />
            </div>
            <div className="admin-body">
              <aside className="sidebar">
                <div className="brand">
                  <button
                    className="sidebar-toggle"
                    type="button"
                    aria-pressed={sidebarCollapsed}
                    title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    onClick={() => setSidebarCollapsed(v => !v)}
                  >
                    <i className={`bi ${sidebarCollapsed ? 'bi-chevron-right' : 'bi-chevron-left'}`}></i>
                  </button>
                </div>
                <nav>
                  <NavLink to="/admin/dashboard" title="Dashboard" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-speedometer2 me-2"></i><span className="nav-label">Dashboard</span></NavLink>
                  <NavLink to="/admin/orders" title="Orders" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-receipt me-2"></i><span className="nav-label">Orders</span></NavLink>
                  <NavLink to="/admin/menu" title="Menu" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-card-list me-2"></i><span className="nav-label">Menu</span></NavLink>
                  <NavLink to="/admin/bilao" title="Bilao" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-box-seam me-2"></i><span className="nav-label">Bilao</span></NavLink>
                  <NavLink to="/admin/feedbacks" title="Feedbacks" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-chat-dots me-2"></i><span className="nav-label">Feedbacks</span></NavLink>
                  <NavLink to="/admin/deliveries-confirmed" title="Confirmed Deliveries" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-image me-2"></i><span className="nav-label">Confirmed Deliveries</span></NavLink>
                  <NavLink to="/admin/customers" title="Customer List" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-people me-2"></i><span className="nav-label">Customer List</span></NavLink>
                  <NavLink to="/admin/settings" title="Settings" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-gear me-2"></i><span className="nav-label">Settings</span></NavLink>
                  <NavLink to="/admin/operating-hours" title="Operating Hours" className={({isActive}) => isActive ? 'active' : ''}><i className="bi bi-clock-history me-2"></i><span className="nav-label">Operating Hours</span></NavLink>
                </nav>
              </aside>
              <main>
                <Routes>
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="orders" element={<Orders />} />
                  <Route path="deliveries-confirmed" element={<ConfirmedDeliveries />} />
                  <Route path="menu" element={<ManageMenu />} />
                  <Route path="bilao" element={<BilaoManagement />} />
                  <Route path="feedbacks" element={<AdminFeedbacks />} />
                  <Route path="customers" element={<CustomerList />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="operating-hours" element={<OperatingHours />} />
                </Routes>
              </main>
            </div>
          </div>
        </RequireAuth>
      } />
      </Routes>
    </>
  )
}
