import React, { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { getSocket, joinUserRoom } from '../lib/socket'
import { Auth } from '../lib/api'
import logo from '../../img/meslogo.png'
import '../customer.css'

export default function CustomerNavbar() {
  const [open, setOpen] = useState(false)
  const [hasDeliveryOnTheWay, setHasDeliveryOnTheWay] = useState(false)
  const [showBell, setShowBell] = useState(false)
  const [notifs, setNotifs] = useState([]) // { id, title, body, time }
  const location = useLocation()

  const displayStatus = (s)=>{
    if (s === 'Out for Delivery') return 'For delivery'
    if (s === 'Picked Up') return 'For delivery'
    return s
  }

  useEffect(()=>{
    let mounted = true
    const s = getSocket()
    let onConnect
    try{
      const cu = Auth.user('customer') || Auth.user()
      const uid = cu?._id || cu?.id
      if (uid) joinUserRoom(String(uid))
      onConnect = ()=>{ if (uid) joinUserRoom(String(uid)) }
      s.on('connect', onConnect)
    }catch{}
    const pushNotif = (title, body, orderId)=>{
      const item = { id: Date.now() + Math.random(), title, body, orderId: orderId || null, time: new Date().toISOString() }
      setNotifs(prev => {
        const exists = prev.some(n => n.orderId===item.orderId && n.title===item.title && n.body===item.body)
        if (exists) return prev
        return [item, ...prev].slice(0, 6)
      })
      if (window.__APP_TOAST) window.__APP_TOAST({ title, body, type:'success' })
    }
    const onDeliveryUpdate = (payload)=>{
      if (!mounted) return
      try{
        const st = payload?.status
        const oid = payload?.orderId || payload?.orderId || payload?.order?._id || payload?.order?.id
        if (st === 'On The Way'){
          setHasDeliveryOnTheWay(true)
          pushNotif(`Order #${oid} is on the way`, `Status: ${displayStatus('Out for Delivery')}`, oid)
        } else if (st === 'Delivered') {
          setHasDeliveryOnTheWay(false)
          pushNotif(`Order #${oid} delivered`, `Status: ${displayStatus('Delivered')}`, oid)
        }
      }catch{}
    }
    const onOrderUpdated = (order)=>{
      if (!mounted || !order) return
      const st = order.status
      const oid = order._id || order.id || order.orderId
      let title = ''
      if (st === 'Pending') title = `Order #${oid} received`
      else if (st === 'Preparing') title = `Order #${oid} preparing`
      else if (st === 'Ready') title = `Order #${oid} ready`
      // Skip generic 'Out for Delivery' so only rider Begin Delivery (deliveryUpdated) shows on-the-way
      else if (st === 'Delivered') { title = `Order #${oid} delivered`; setHasDeliveryOnTheWay(false) }
      else if (st === 'Canceled') { title = `Order #${oid} canceled`; setHasDeliveryOnTheWay(false) }
      if (title) {
        const body = (st === 'Canceled' && (order.cancelReason || order.cancel_reason))
          ? `Reason: ${order.cancelReason || order.cancel_reason}`
          : `Status: ${displayStatus(st)}`
        pushNotif(title, body, oid)
      }
    }
    s.on('deliveryUpdated', onDeliveryUpdate)
    s.on('orderUpdated', onOrderUpdated)
    return ()=>{ mounted=false; try{ s.off('deliveryUpdated', onDeliveryUpdate); s.off('orderUpdated', onOrderUpdated); if(onConnect) s.off('connect', onConnect) }catch{} }
  },[])

  // Clear the badge when user navigates to Track page
  useEffect(()=>{
    if (location.pathname.startsWith('/track')) setHasDeliveryOnTheWay(false)
  },[location.pathname])
  return (
    <header className="c-navbar">
      <div className="c-nav-inner">
        <div className="c-brand">
          <Link to="/menu" className="c-brand-link" aria-label="Messiah Cafe home">
            <img src={logo} alt="Messiah Cafe" className="c-brand-logo" />
            <span className="c-brand-text">Messiah Cafe</span>
          </Link>
          {/* Notification bell next to logo for persistent visibility */}
          <div style={{ position:'relative', marginLeft:10 }}>
            <button
              type="button"
              className="c-bell-link"
              aria-haspopup="true"
              aria-expanded={showBell}
              onClick={()=> setShowBell(v=> !v)}
              title="Notifications"
            >
              <i className={`bi ${hasDeliveryOnTheWay || notifs.length ? 'bi-bell-fill' : 'bi-bell'}`} style={{ fontSize:20 }}></i>
              {(hasDeliveryOnTheWay || notifs.length>0) && <span className="c-bell-badge" aria-hidden="true"></span>}
            </button>
            {showBell && (
              <div className="c-bell-dropdown" role="menu" onMouseLeave={()=> setShowBell(false)}>
                {notifs.length === 0 ? (
                  <div className="c-bell-empty">No notifications yet</div>
                ) : (
                  notifs.map(n => (
                    <div key={n.id} className="c-bell-item">
                      <div className="title">{n.title}</div>
                      {n.body && <div>{n.body}</div>}
                      <div className="time">{new Date(n.time).toLocaleTimeString()}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
        <nav className={`c-nav-links ${open ? 'open' : ''}`} aria-label="Primary">
          <NavLink to="/menu" className={({isActive})=>`c-link ${isActive?'active':''}`}>Menu</NavLink>
          <NavLink to="/track" className={({isActive})=>`c-link ${isActive?'active':''}`}>
            Track Order
            {hasDeliveryOnTheWay && (
              <span
                aria-label="Delivery on the way"
                title="Delivery on the way"
                style={{
                  display:'inline-block', width:8, height:8, marginLeft:6,
                  background:'#22c55e', borderRadius:9999,
                  boxShadow:'0 0 0 3px rgba(34,197,94,.25)'
                }}
              />
            )}
          </NavLink>
          <NavLink to="/history" className={({isActive})=>`c-link ${isActive?'active':''}`}>History</NavLink>
          <NavLink to="/profile" className={({isActive})=>`c-link ${isActive?'active':''}`}>Profile</NavLink>
          <NavLink to="/cart" className={({isActive})=>`c-link ${isActive?'active':''}`}>Cart</NavLink>
        </nav>
        <button
          className="c-burger"
          type="button"
          aria-label="Toggle menu"
          aria-expanded={open}
          onClick={()=> setOpen(v=> !v)}
        >
          <i className="bi bi-list"></i>
        </button>
      </div>
    </header>
  )
}
