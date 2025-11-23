import { useEffect, useMemo, useState } from 'react'
import { api, Auth } from '../../../lib/api'
import { getOrderCode } from '../../../lib/orderHelpers'
import { getSocket, joinAdminRoom } from '../../../lib/socket'

export default function Deliveries(){
  const [orders,setOrders]=useState([])
  const [busy, setBusy] = useState('')
  const admin = Auth.user('admin') || Auth.user() || { role:'admin', adminRole:'delivery' }

  useEffect(()=>{ (async()=>{ joinAdminRoom(); setOrders(await api('/orders?today=1',{auth:true})) })();
    const s=getSocket();
    const add=(o)=> setOrders(prev=>[o,...prev])
    const upd=(o)=> setOrders(prev=> prev.map(x=> x._id===o._id? o: x))
    s.on('orderCreated',add); s.on('orderUpdated',upd)
    return ()=>{ s.off('orderCreated',add); s.off('orderUpdated',upd) }
  },[])

  const outForDelivery = useMemo(()=> orders.filter(o=> o.status==='Out for Delivery'), [orders])

  const markDelivered = async(o) => {
    setBusy(String(o._id))
    const prev = orders
    // optimistic update
    setOrders(p=> p.map(x=> String(x._id)===String(o._id) ? { ...x, status:'Delivered' } : x))
    try{
      const updated = await api(`/orders/${encodeURIComponent(o._id)}/status`, { method:'PATCH', auth:true, body:{ status:'Delivered' } })
      setOrders(p=> p.map(x=> String(x._id)===String(o._id) ? updated : x))
  try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Delivered', body:`Order ${getOrderCode(o)} marked delivered.`, type:'success' }) } catch {}
    }catch(e){ setOrders(prev); try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Action failed', body:e?.message||'Failed', type:'danger' }) } catch {} }
    finally{ setBusy('') }
  }

  return (
    <div className="container-fluid">
      <h2 style={{fontWeight:800, marginBottom:8}}>Delivery</h2>
      <div className="page-subtext">View deliveries and mark them as Delivered.</div>
      <div className="card">
        <div className="olist">
          <div className="olist-row olist-head">
            <div className="olist-cell id">Order</div>
            <div className="olist-cell method">Method</div>
            <div className="olist-cell created">Created</div>
            <div className="olist-cell total">Total</div>
            <div className="olist-cell action">Action</div>
          </div>
          {outForDelivery.map(o=> (
            <div key={o._id} className="olist-row">
              <div className="olist-cell id"><span className="oid">{getOrderCode(o)}</span></div>
              <div className="olist-cell method">{o.orderType}</div>
              <div className="olist-cell created">{new Date(o.createdAt).toLocaleString()}</div>
              <div className="olist-cell total">₱{Number(o.totalPrice||0).toFixed(2)}</div>
              <div className="olist-cell action">
                <button className="next-chip" disabled={busy===String(o._id)} onClick={()=>markDelivered(o)}>
                  <span className="next-chip-top">Mark</span>
                  <span className="next-chip-bottom">Delivered</span>
                </button>
              </div>
            </div>
          ))}
          {outForDelivery.length===0 && (
            <div className="empty p-3">No deliveries out right now.</div>
          )}
        </div>
      </div>
    </div>
  )
}
