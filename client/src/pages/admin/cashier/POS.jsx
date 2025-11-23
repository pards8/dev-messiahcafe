import { useEffect, useMemo, useState } from 'react'
import { api, Auth } from '../../../lib/api'
import { getOrderCode } from '../../../lib/orderHelpers'
import { getSocket, joinAdminRoom } from '../../../lib/socket'

const STAGES = ['Pending','Preparing','Ready']

export default function POS(){
  const [orders,setOrders]=useState([])
  const [busy, setBusy] = useState('')
  const admin = Auth.user('admin') || Auth.user() || { role:'admin', adminRole:'cashier' }

  useEffect(()=>{ (async()=>{ joinAdminRoom(); setOrders(await api('/orders?today=1',{auth:true})) })();
    const s=getSocket();
    const add=(o)=> setOrders(prev=>[o,...prev])
    const upd=(o)=> setOrders(prev=> prev.map(x=> x._id===o._id? o: x))
    s.on('orderCreated',add); s.on('orderUpdated',upd)
    return ()=>{ s.off('orderCreated',add); s.off('orderUpdated',upd) }
  },[])

  const grouped = useMemo(()=>{
    const g = Object.fromEntries(STAGES.map(k=>[k,[]]))
    orders.forEach(o=>{ if (STAGES.includes(o.status)) g[o.status].push(o) })
    Object.keys(g).forEach(k=>{ g[k] = (g[k]||[]).slice().sort((a,b)=> new Date(a.createdAt)-new Date(b.createdAt)) })
    return g
  },[orders])

  const nextOf = (o)=> {
    if (o.status === 'Pending') return 'Preparing'
    if (o.status === 'Preparing') return 'Ready'
    // From Ready: if Delivery, go Out for Delivery; otherwise mark Done (Delivered)
    return (o.orderType === 'Delivery') ? 'Out for Delivery' : 'Delivered'
  }

  const advance=async(o)=>{
    const next = nextOf(o)
    if (next === o.status) return
    setBusy(String(o._id))
    const prev = orders
    setOrders(p=> p.map(x=> String(x._id)===String(o._id) ? { ...x, status: next } : x))
    try{
      const updated=await api(`/orders/${o._id}/status`,{method:'PATCH',auth:true,body:{ status: next }})
      setOrders(p=> p.map(x=> String(x._id)===String(o._id) ? updated : x))
      try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Order updated', body:`Moved to ${updated.status}`, type:'success' }) } catch {}
    }catch(e){ setOrders(prev); try { if(window.__APP_TOAST) window.__APP_TOAST({ title:'Update failed', body:e?.message||'Failed', type:'danger' }) } catch {} }
    finally{ setBusy('') }
  }

  return (
    <div className="container-fluid">
      <h2 style={{fontWeight:800, marginBottom:8}}>Cashier POS</h2>
      <div className="page-subtext">Handle front-of-house order progression.</div>
      <div className="kanban-row">
        {STAGES.map(stage=> (
          <div key={stage} className="kanban-col card">
            <div className="kanban-col-header">
              <div className="fw-bold">{stage}</div>
              <div className="badge bg-light text-dark ms-2">{grouped[stage]?.length||0}</div>
            </div>
            <div className="kanban-col-body">
              {(grouped[stage]||[]).map(o=> (
                <div key={o._id} className="olist-row">
                  <div className="olist-cell id"><span className="oid">{getOrderCode(o)}</span></div>
                  <div className="olist-cell method">{o.orderType}</div>
                  <div className="olist-cell created">{new Date(o.createdAt).toLocaleTimeString()}</div>
                  <div className="olist-cell action">
                    <button className="next-chip" disabled={busy===String(o._id)} onClick={()=>advance(o)}>
                      <span className="next-chip-top">Next:</span>
                      <span className="next-chip-bottom">{nextOf(o)}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
