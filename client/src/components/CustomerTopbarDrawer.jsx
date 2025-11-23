import React, { useEffect, useState } from 'react'
import { getSocket, joinUserRoom } from '../lib/socket'
import { Auth } from '../lib/api'
import ConfirmDialog from './ConfirmDialog'
import '../customer-menu.css'
import '../customer.css'

export default function CustomerTopbarDrawer(){
  const [open, setOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
  const [notifs, setNotifs] = useState([])
  const [hasDeliveryOnTheWay, setHasDeliveryOnTheWay] = useState(false)
  const [logoutConfirm, setLogoutConfirm] = useState(false)

  const timeAgo = (t)=>{
    const now = Date.now()
    const ms = now - (typeof t === 'number' ? t : new Date(t).getTime())
    const sec = Math.floor(ms/1000)
    const min = Math.floor(sec/60)
    const hr = Math.floor(min/60)
    const day = Math.floor(hr/24)
    if (day>0) return `${day} day${day>1?'s':''} ago`
    if (hr>0) return `${hr} hour${hr>1?'s':''} ago`
    if (min>0) return `${min} min${min>1?'s':''} ago`
    return `just now`
  }

  const displayStatus = (s)=>{
    if (s === 'Out for Delivery') return 'For delivery'
    if (s === 'Picked Up') return 'For delivery'
    return s
  }

  const handleLogoutClick = ()=> setLogoutConfirm(true)
  const confirmLogout = ()=>{ Auth.clear?.(); localStorage.clear(); window.location.href='/login' }
  const cancelLogout = ()=> setLogoutConfirm(false)

  useEffect(()=>{
    let mounted=true
    const s = getSocket()
    let onConnect
    try{
      const cu = Auth.user('customer') || Auth.user()
      const uid = cu?._id || cu?.id
      if (uid) joinUserRoom(String(uid))
      onConnect = ()=>{ if (uid) joinUserRoom(String(uid)) }
      s.on('connect', onConnect)
    }catch{}
    const push = (title, body, orderId)=>{
      const item = { id: Date.now()+Math.random(), title, body, orderId: orderId || null, time: Date.now() }
      setNotifs(prev => {
        const exists = prev.some(n => n.orderId===item.orderId && n.title===item.title && n.body===item.body)
        if (exists) return prev
        return [item, ...prev].slice(0,6)
      })
    }
    const onDeliveryUpdated = (payload)=>{
      if(!mounted) return
      const st = payload?.status
      const oid = payload?.orderId || payload?.order?._id || payload?.order?.id
      if (st === 'On The Way'){
        setHasDeliveryOnTheWay(true)
        push(`Order #${oid} is on the way`, `Status: ${displayStatus('Out for Delivery')}`, oid)
      } else if (st === 'Delivered') {
        setHasDeliveryOnTheWay(false)
        push(`Order #${oid} delivered`, `Status: ${displayStatus('Delivered')}`, oid)
      }
    }
    const onOrderUpdated = (order)=>{
      if(!mounted || !order) return
      const st = order.status
      const oid = order._id || order.id || order.orderId
      let title=''
      if (st==='Pending') title=`Order #${oid} received`
      else if (st==='Preparing') title=`Order #${oid} preparing`
      else if (st==='Ready') title=`Order #${oid} ready`
      // Do NOT show notification for 'Out for Delivery' from generic order updates.
      // Only the rider Begin Delivery should trigger via deliveryUpdated.
      else if (st==='Delivered'){ title=`Order #${oid} delivered`; setHasDeliveryOnTheWay(false) }
      else if (st==='Canceled'){ title=`Order #${oid} canceled`; setHasDeliveryOnTheWay(false) }
      if (title){
        const body = (st==='Canceled' && (order.cancelReason || order.cancel_reason)) ? `Reason: ${order.cancelReason || order.cancel_reason}` : `Status: ${displayStatus(st)}`
        push(title, body, oid)
      }
    }
    s.on('deliveryUpdated', onDeliveryUpdated)
    s.on('orderUpdated', onOrderUpdated)
    return ()=>{ mounted=false; try{ s.off('deliveryUpdated', onDeliveryUpdated); s.off('orderUpdated', onOrderUpdated); if(onConnect) s.off('connect', onConnect) }catch{} }
  },[])
  return (
    <>
      {open && <div className="cm-drawer-overlay" onClick={()=>setOpen(false)}></div>}
      <aside className={`cm-drawer ${open ? 'show' : ''}`} aria-hidden={!open}>
        <div className="cm-drawer-header">
          <div className="logo-row">
            <img src="/img/meslogo.png" alt="Logo" className="cm-logo" />
            <button className="cm-close" onClick={()=>setOpen(false)} aria-label="Close menu"><i className="bi bi-x-lg"></i></button>
          </div>
        </div>
        <nav className="cm-drawer-nav">
          <button className="cm-nav-btn" onClick={()=>{ window.location.href='/menu' }}><i className="bi bi-grid"></i> <span>Menu</span></button>
          <button className="cm-nav-btn" onClick={()=>{ window.location.href='/profile' }}><i className="bi bi-person-circle"></i> <span>Profile</span></button>
          <button className="cm-nav-btn" onClick={()=>{ window.location.href='/address' }}><i className="bi bi-geo-alt"></i> <span>Address</span></button>
          <button className="cm-nav-btn" onClick={()=>{ window.location.href='/track' }}><i className="bi bi-truck"></i> <span>Track Order</span></button>
          <div className="cm-divider"></div>
          <button className="cm-nav-btn logout" onClick={handleLogoutClick}><i className="bi bi-box-arrow-right"></i> <span>Logout</span></button>
        </nav>
      </aside>
      <header className="cm-topbar" onClick={(e)=>{
        // Prevent layout shift by keeping dropdown absolutely positioned; clicks inside shouldn't propagate
        if ((e.target.closest && e.target.closest('.c-bell-dropdown'))) return
      }}>
        <div className="cm-topbar-left">
          <img src="/img/meslogo.png" alt="Messiah Cafe" className="cm-logo" />
          <div style={{position:'relative', marginLeft:8}}>
            <button
              type="button"
              className="c-bell-link"
              aria-label="Notifications"
              aria-expanded={bellOpen}
              onClick={()=> setBellOpen(v=> !v)}
            >
              <i className={`bi ${hasDeliveryOnTheWay || notifs.length ? 'bi-bell-fill' : 'bi-bell'}`}></i>
              {(hasDeliveryOnTheWay || notifs.length>0) && <span className="c-bell-badge" aria-hidden="true"></span>}
            </button>
            {bellOpen && (
              <div className="c-bell-dropdown" role="menu" style={{left:0, top:48}}>
                <div className="c-bell-head">Recent Updates</div>
                <div className="c-bell-list">
                  {notifs.length === 0 ? (
                    <div className="c-bell-empty">No notifications</div>
                  ) : (
                    notifs.map(n => (
                      <div key={n.id} className="c-bell-item">
                        <div className="row1">
                          <div className="title">{n.title}</div>
                          <span className="badge neutral">New</span>
                        </div>
                        {n.body && <div className="sub">{n.body}</div>}
                        <div className="time">{timeAgo(n.time)}</div>
                      </div>
                    ))
                  )}
                </div>
                {/* Footer removed per request */}
              </div>
            )}
          </div>
        </div>
        <div className="cm-topbar-right">
          <button className="cm-hamburger" aria-label="Menu" onClick={()=>setOpen(true)}>
            <i className="bi bi-list"></i>
          </button>
        </div>
      </header>
      <ConfirmDialog
        open={logoutConfirm}
        title="Logout?"
        message="Are you sure you want to logout?"
        confirmText="Yes, Logout"
        cancelText="Cancel"
        type="primary"
        size="sm"
        compact={true}
        onConfirm={confirmLogout}
        onCancel={cancelLogout}
      />
    </>
  )
}
