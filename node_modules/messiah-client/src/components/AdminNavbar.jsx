import React, { useEffect, useRef, useState } from 'react'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { FiBell, FiMenu, FiChevronDown, FiLogOut, FiClock } from 'react-icons/fi'
import { api, Auth, assetUrl } from '../lib/api'
import { getSocket, joinAdminRoom } from '../lib/socket'
import HeaderClock from './HeaderClock'
import ConfirmDialog from './ConfirmDialog'
import meslogo from '../../img/meslogo.png'

dayjs.extend(relativeTime)

function useOutsideClose(ref, onClose){
  useEffect(()=>{
    const handler = (e)=>{ if(ref.current && !ref.current.contains(e.target)) onClose?.() }
    document.addEventListener('mousedown', handler)
    return ()=> document.removeEventListener('mousedown', handler)
  },[ref, onClose])
}

export default function AdminNavbar({ collapsed, onToggleSidebar }){
  const [notifOpen, setNotifOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [notifications, setNotifications] = useState([])
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  // Prefer admin-stored identity so we can show subroles (admin/cashier/delivery)
  const user = Auth.user('admin') || Auth.user() || { role:'admin', adminRole:'admin' }
  const adminRole = (user && user.adminRole) || 'admin'
  const roleLabel = adminRole === 'cashier' ? 'Cashier' : (adminRole === 'delivery' ? 'Delivery' : 'Admin')
  const adminName = user?.name || roleLabel
  const adminPhoto = user?.photo
  const notifRef = useRef(null)
  const userRef = useRef(null)
  useOutsideClose(notifRef, ()=> setNotifOpen(false))
  useOutsideClose(userRef, ()=> setUserOpen(false))

  useEffect(()=>{
    // initial fetch (today)
    (async()=>{
      try{
        const res = await api('/orders?today=1',{ auth:true })
        const items = (res||[]).slice(0,10).map(o=> ({
          id: o._id,
          customer: o.customerName || o.customerId?.name || 'Guest',
          orderType: o.orderType || 'pickup',
          status: o.status || 'Pending',
          createdAt: o.createdAt,
          when: dayjs(o.createdAt).fromNow(),
          // Historical list should be considered read; only new creations increment unread
          read: true
        }))
        setNotifications(items)
        setUnread(0)
      }catch{}
    })()
    // sockets
    joinAdminRoom()
    const s = getSocket()
    const onCreated = (o)=>{
      setNotifications(prev=> [{
        id:o._id, customer:o.customerName || o.customerId?.name||'Guest', orderType:o.orderType, status:o.status||'Pending', createdAt:o.createdAt, when:dayjs(o.createdAt).fromNow(), read:false
      }, ...prev].slice(0,20))
      if(!notifOpen) setUnread(u=> u+1)
    }
    const onUpdated = (o)=>{
      // Update the item in-place but do NOT increment unread for status changes
      setNotifications(prev=> {
        const idx = prev.findIndex(x=> x.id===o._id)
        const updatedBase = { id:o._id, customer:o.customerName || o.customerId?.name||'Guest', orderType:o.orderType, status:o.status||'Pending', createdAt:o.createdAt, when:dayjs(o.createdAt).fromNow() }
        if(idx>=0){
          const arr=[...prev]
          // preserve read flag
          arr[idx] = { ...arr[idx], ...updatedBase }
          return arr
        }
        // If not in list, add but mark as read so it doesn't count toward unread
        return [{ ...updatedBase, read:true }, ...prev].slice(0,20)
      })
      // No unread increment for updates
    }
    s.on('orderCreated', onCreated)
    s.on('orderUpdated', onUpdated)
    return ()=>{ s.off('orderCreated', onCreated); s.off('orderUpdated', onUpdated) }
  },[notifOpen])

  useEffect(()=>{ if(notifOpen){ setUnread(0); setNotifications(prev=> prev.map(n=> ({...n, read:true}))) } },[notifOpen])

  const toggleNotif = ()=>{
    setNotifOpen(v=>{
      const next = !v
      if(next){
        // Immediately zero-out the badge and mark all as read on open
        setUnread(0)
        setNotifications(prev=> prev.map(n=> ({...n, read:true})))
      }
      return next
    })
  }

  // Visuals are handled by CSS to keep layout consistent with sidebar

  const handleLogoutClick = ()=> setLogoutConfirm(true)
  const confirmLogout = ()=>{ try{ localStorage.clear() }catch{} window.location.href='/admin/login' }
  const cancelLogout = ()=> setLogoutConfirm(false)

  return (
    <div className="admin-navbar">
      <div className="an-left">
        <button className="icon-btn" aria-label="Toggle sidebar" onClick={onToggleSidebar}>
          <FiMenu />
        </button>
  <img src={meslogo} alt="Messiah Cafe" className="nav-logo" />
  <div className="an-title">Messiah's Cafe{roleLabel!=="Admin" ? ` • ${roleLabel}` : ''}</div>
      </div>
      <div className="an-center">
        {/* Date and Time */}
        <div className="an-clock"><FiClock className="me-1" /> <HeaderClock /></div>
      </div>
      <div className="an-right">
        <div className="notif-wrap" ref={notifRef}>
          <button className="icon-btn" aria-label="Notifications" onClick={toggleNotif}>
            <FiBell />
            {unread>0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
          </button>
          {notifOpen && (
            <div className="dropdown notif">
              <div className="dropdown-header">Recent Orders</div>
              {notifications.length===0 && <div className="empty">No recent orders</div>}
              <ul>
                {notifications.map(n=> (
                  <li key={n.id} className={!n.read? 'unread':''}>
                    <div className="row1">
                      <span className="cust">{n.customer}</span>
                      <span className={`status s-${(n.status||'').toLowerCase().replace(/\s+/g,'-')}`}>{n.status}</span>
                    </div>
                    <div className="row2">
                      <span className="type">{n.orderType}</span>
                      <span className="when">{n.when}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="user-wrap" ref={userRef}>
          <button className="user-btn" onClick={()=> setUserOpen(v=> !v)}>
            <img src={adminPhoto ? assetUrl(adminPhoto) : `https://ui-avatars.com/api/?name=${encodeURIComponent(roleLabel)}&background=E9C46A&color=3d2c00`} alt="Admin avatar" />
            <span className="name">{adminName}</span>
            <FiChevronDown className="chev" />
          </button>
          {userOpen && (
            <div className="dropdown user">
              <button className="dd-item" onClick={handleLogoutClick}><FiLogOut /> Logout</button>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={logoutConfirm}
        title="Logout?"
        message="⚠️ You are about to logout. You'll need to log in again to continue."
        confirmText="Yes, Logout"
        cancelText="Cancel"
        type="primary"
        size="sm"
        onConfirm={confirmLogout}
        onCancel={cancelLogout}
      />
    </div>
  )
}
