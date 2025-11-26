import { useEffect, useMemo, useState } from 'react'
import { api, Auth, assetUrl } from '../../lib/api'
import ConfirmDialog from '../../components/ConfirmDialog'
import { getSocket, joinAdminRoom } from '../../lib/socket'
import { getOrderCode } from '../../lib/orderHelpers'

const COLUMNS = [
  { key:'Pending', color:'#f59e0b' },
  { key:'Preparing', color:'#3b82f6' },
  { key:'Ready', color:'#10b981' },
  { key:'Out for Delivery', color:'#14b8a6' },
  { key:'Delivered', color:'#6b7280' },
]

// Normalize add-ons into objects with name and quantity for consistent admin display.
const parseAddons = (raw) => {
  if (!Array.isArray(raw)) return []
  return raw.map(ad => {
    if (typeof ad === 'string') {
      // Support "2x extra cheese" style strings
      const m = ad.match(/^\s*(\d+)\s*x\s+(.+)$/i)
      if (m) {
        return { name: m[2], quantity: Number(m[1]) || 1 }
      }
      return { name: ad, quantity: 1 }
    }
    const name = ad.name || ''
    const qty = ad.quantity || 1
    return { name, quantity: qty }
  }).filter(a => a.name)
}

function timeSince(ts){
  const s = Math.floor((Date.now()-new Date(ts).getTime())/1000)
  if (s<60) return `${s}s ago`
  const m=Math.floor(s/60); if(m<60) return `${m} mins ago`
  const h=Math.floor(m/60); if(h<24) return `${h} hrs ago`
  const d=Math.floor(h/24); return `${d} days ago`
}

export default function Orders(){
  const [orders,setOrders]=useState([])
  const [selected, setSelected] = useState(null)
  const [advancingId, setAdvancingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [orderToDelete, setOrderToDelete] = useState(null)
  const [proofModal, setProofModal] = useState({ open:false, url:'' })
  const [cancelOpen, setCancelOpen] = useState(false)
  const [orderToCancel, setOrderToCancel] = useState(null)
  const [cancelingId, setCancelingId] = useState(null)
  const [flaggedWarningOpen, setFlaggedWarningOpen] = useState(false)
  const [orderToAdvance, setOrderToAdvance] = useState(null)
  const [cancelReason, setCancelReason] = useState('Invalid GCash payment proof')
  const cancelPresetsGCash = [
    'Invalid GCash payment proof',
    'Incorrect reference number',
    'Screenshot does not match payment',
    'Suspicious duplicate payment proof',
    'Other (specify below)'
  ]
  const cancelPresetsCOD = [
    'Fake order / No intention to pay',
    'Invalid delivery address',
    'Customer unreachable',
    'Duplicate order',
    'Customer requested cancellation',
    'Other (specify below)'
  ]
  const adminUser = Auth.user('admin') || Auth.user() || { role:'admin', adminRole:'admin' }
  const adminRole = adminUser?.adminRole || 'admin'
  // Delivery rider assignment
  const [riders, setRiders] = useState([])
  const [showRiderAssign, setShowRiderAssign] = useState(false)
  const [orderToAssign, setOrderToAssign] = useState(null)
  const [selectedRiderId, setSelectedRiderId] = useState('')
  const [showAssignConfirm, setShowAssignConfirm] = useState(false)
  const [showAssignSuccess, setShowAssignSuccess] = useState(false)
  const [assignedRiderName, setAssignedRiderName] = useState('')
  const [focusId, setFocusId] = useState(() => {
    try { const qs = new URLSearchParams(window.location.search); return qs.get('focus') || '' } catch { return '' }
  })
  const isToday = (ts)=>{
    const d=new Date(ts); const now=new Date();
    return d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth() && d.getDate()===now.getDate();
  }

  useEffect(()=>{ (async()=>{ joinAdminRoom(); setOrders(await api('/orders?today=1',{auth:true})) })();
    const s=getSocket();
    const add=(o)=>{ if(isToday(o.createdAt)) setOrders(prev=>[o,...prev]) }
    const upd=(o)=>setOrders(prev=>prev.map(x=>x._id===o._id?o:x))
    s.on('orderCreated',add); s.on('orderUpdated',upd)
    return ()=>{ s.off('orderCreated',add); s.off('orderUpdated',upd) }
  },[])

  // Load delivery riders
  useEffect(()=>{ let mounted=true; (async()=>{ try{ const data = await api('/delivery-riders',{auth:true}); if(mounted) setRiders((data||[]).filter(r=>r.isActive)); } catch(e){ console.error('Failed to load riders',e); } })(); return ()=>{mounted=false}; },[]);

  // Auto-open and highlight focused order id
  useEffect(()=>{
    if (!focusId) return;
    const el = document.querySelector(`[data-oid="${CSS.escape(focusId)}"]`)
    if (el) {
      el.classList.add('pulse');
      el.scrollIntoView({ behavior:'smooth', block:'center' })
      setTimeout(()=> el.classList.remove('pulse'), 1500)
    }
  }, [focusId, orders])

  const grouped = useMemo(()=>{
    const g = Object.fromEntries(COLUMNS.map(c=>[c.key,[]]))
    orders.forEach(o=>{ (g[o.status]||g['Pending']).push(o) })
    // FIFO: sort each column by createdAt ascending (oldest first)
    Object.keys(g).forEach(k=>{
      g[k] = (g[k]||[]).slice().sort((a,b)=> new Date(a.createdAt) - new Date(b.createdAt))
    })
    return g
  },[orders])

  const advance=async(o, riderId = null, skipWarning = false)=>{
    const next = o.status==='Pending' ? 'Preparing'
      : o.status==='Preparing' ? 'Ready'
      : o.status==='Ready' ? (o.orderType==='Delivery' ? 'Out for Delivery' : 'Delivered')
      : 'Delivered'
    if(next===o.status) return
    // Security: Only the customer can mark Delivery orders as Delivered
    if (next === 'Delivered' && o.orderType === 'Delivery') {
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title:'Not allowed', body:'Only the customer can confirm Delivered.', type:'warning' }) } catch {}
      return
    }
    // Check if customer is flagged and order is Pending - show warning
    if (!skipWarning && o.status === 'Pending' && o.customerId?.isFlagged) {
      setOrderToAdvance(o)
      setFlaggedWarningOpen(true)
      return
    }
    // Optimistic update for snappy UI
    const prevOrders = orders
    setAdvancingId(o._id)
    setOrders(prev => prev.map(x => String(x._id)===String(o._id) ? { ...x, status: next } : x))
    try{
      const body = { status: next }
      if (riderId) body.riderId = riderId
      const updated=await api(`/orders/${o._id}/status`,{method:'PATCH',auth:true,body})
      setOrders(prev=>prev.map(x=> String(x._id)===String(o._id) ? updated : x))
      // Notify success
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Order updated', body: riderId ? `Assigned to rider and moved to ${updated.status}` : `Moved to ${updated.status}`, type: 'success' }) } catch {}
      // Immediate reconcile: refetch today's orders to align columns
      try { setOrders(await api('/orders?today=1',{auth:true})) } catch {}
    }catch(err){
      // Revert on failure
      setOrders(prevOrders)
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Update failed', body: err?.message || 'Failed to update status', type: 'danger' }) } catch {}
    } finally {
      setAdvancingId(null)
    }
  }
  
  const confirmAdvanceFlagged = () => {
    if (orderToAdvance) {
      setFlaggedWarningOpen(false)
      advance(orderToAdvance, null, true)
      setOrderToAdvance(null)
    }
  }

  const handleAssignRider = (o) => {
    setOrderToAssign(o)
    setSelectedRiderId('')
    setShowRiderAssign(true)
  }

  const handleAssignClick = () => {
    if (!selectedRiderId) {
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Select Rider', body: 'Please select a delivery rider', type: 'warning' }) } catch {}
      return
    }
    // Show confirmation dialog
    setShowAssignConfirm(true)
  }

  const confirmAssignRider = async () => {
    if (!selectedRiderId || !orderToAssign) return
    try {
      setShowAssignConfirm(false)
      // Get rider name before assignment
      const selectedRider = riders.find(r => r._id === selectedRiderId)
      const riderName = selectedRider?.name || 'rider'
      
      await advance(orderToAssign, selectedRiderId)
      
      // Show success alert modal
      setAssignedRiderName(riderName)
      setShowAssignSuccess(true)
    } catch (error) {
      // Reopen modal if there was an error
      setShowRiderAssign(true)
      try { 
        if (typeof window !== 'undefined' && window.__APP_TOAST) {
          window.__APP_TOAST({ 
            title: 'Assignment Failed', 
            body: error.message || 'Failed to assign rider. Please try again.', 
            type: 'danger' 
          }) 
        } 
      } catch {}
    }
  }

  const handleSuccessConfirm = () => {
    setShowAssignSuccess(false)
    setShowRiderAssign(false)
    setOrderToAssign(null)
    setSelectedRiderId('')
    setAssignedRiderName('')
    // Also close the order details modal
    setSelected(null)
  }

  const trashOrder = async (o) => {
    if (!o || o.status !== 'Canceled') return
    const id = String(o._id)
    setDeletingId(id)
    // Optimistically remove from UI
    const prev = orders
    setOrders(prev => prev.filter(x => String(x._id) !== id))
    try {
      await api(`/orders/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true })
  try { if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Order deleted', body: `${getOrderCode(id)} removed`, type: 'success' }) } catch {}
    } catch (e) {
      setOrders(prev) // revert
      try { if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Delete failed', body: e?.message || 'Unable to delete order', type: 'danger' }) } catch {}
    } finally {
      setDeletingId(null)
      setOrderToDelete(null)
      setConfirmOpen(false)
    }
  }

  // Admin cancels order (invalid proof) -> mark as Canceled
  const cancelOrderAdmin = async (o) => {
    if (!o) return
    const id = String(o._id)
    setCancelingId(id)
    try {
      const updated = await api(`/orders/${encodeURIComponent(id)}/admin-cancel`, {
        method: 'POST',
        auth: true,
        body: { cancelReason: cancelReason || 'Canceled by admin' }
      })
      setOrders(prev => prev.map(x => String(x._id)===id ? updated : x))
      setSelected(s => (s && String(s._id)===id ? updated : s))
  try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Order canceled', body:`${getOrderCode(id)} marked as Canceled`, type:'success' }) } catch {}
    } catch (e) {
      try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Cancel failed', body: e?.message || 'Unable to cancel order', type:'danger' }) } catch {}
    } finally {
      setCancelingId(null)
      setOrderToCancel(null)
      setCancelOpen(false)
    }
  }

  // Pending list/table view (no cards)
  const PendingList = ({ list, advancingId, statusKey }) => {
    const [open, setOpen] = useState({}) // id -> bool
  // For Preparing and later, simplify columns: only show Order ID and Method
  const simplified = statusKey === 'Preparing' || statusKey === 'Ready' || statusKey === 'Out for Delivery' || statusKey === 'Delivered'
  const basePrice = (i)=> Number(i.price||0)
  const unitWithAddons = (i)=> Number(i.price||0) + Number(i.unitAddonsTotal||0)
  const line = (i)=> Number(i.lineTotal ?? (unitWithAddons(i) * Number(i.quantity||0)))
    const subtotal = (o)=> (o.items||[]).reduce((s,i)=> s + line(i), 0)
    const fee = (o)=> o.orderType==='Delivery' ? Math.max(0, Number(o.totalPrice||0) - subtotal(o)) : 0
  const nextOf = (o)=> o.status==='Pending' ? 'Preparing' : (o.status==='Preparing' ? 'Ready' : (o.status==='Ready' ? (o.orderType==='Delivery' ? 'Out for Delivery' : 'Delivered') : 'Delivered'))
    const ItemsListCell = ({ order }) => {
      const items = Array.isArray(order.items) ? order.items : []
      const parts = items.map(i => {
        const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
        const isFixedBilao = !!(i?.fixedBilao && i.fixedBilao.size)
        const label = isBilao ? `Bilao(${i.bilao?.size||'-'})` : isFixedBilao ? `Bilao(${i.fixedBilao?.size||'-'})` : (i.name||'Item')
        const qty = i.quantity||1
        return `${qty}x ${label}`
      })
      let text = parts.join(' • ')
      // Keep summary concise
      if (text.length > 80){
        const out = []
        for (let p of parts){
          const cand = out.length ? out.join(' • ') + ' • ' + p : p
          if (cand.length > 80) break
          out.push(p)
        }
        const more = Math.max(0, parts.length - out.length)
        text = out.join(' • ') + (more>0 ? ` +${more} more` : '')
      }
      return (<div className="olist-items-text" title={text}>{text}</div>)
    }

    return (
      <div
        className={`olist ${simplified ? 'olist-slim' : ''} ${statusKey==='Pending' ? 'olist-pending' : ''}`}
        style={{
          maxHeight: 540, // roughly 10 table rows before scrolling
          overflowY: 'auto'
        }}
      >
        <div className="olist-row olist-head">
          <div className="olist-cell id">Order</div>
          <div className="olist-cell method">Method</div>
          {!simplified && (
            <>
              <div className={`olist-cell ${statusKey!== 'Pending'? 'items':'payment'}`}>{statusKey!=='Pending'? 'Items' : 'Payment'}</div>
              <div className="olist-cell created">Created</div>
              <div className="olist-cell total">Total</div>
              {statusKey==='Pending' && (<div className="olist-cell canceled-flag">Canceled</div>)}
              <div className="olist-cell action">Next</div>
            </>
          )}
        </div>
        {(list||[]).map(o=> {
          const oid = String(o._id)
          const isOpen = !!open[oid]
          const isCanceled = (o.status === 'Canceled') || !!o.canceledAt
          const isFlagged = statusKey === 'Pending' && o.customerId?.isFlagged
          return (
            <div key={oid} className="olist-group" data-oid={oid}>
              <div className={`olist-row ${isOpen? 'open':''} ${isCanceled ? 'canceled' : ''} ${isFlagged ? 'flagged-warning' : ''}`} onClick={()=> { setOpen(s=>({...s, [oid]: !isOpen})); setSelected(o) }} role="button" title={isFlagged ? '⚠️ Flagged Customer: Fake/Bogus Order Warning' : 'Click to view order'}>
                <div className="olist-cell id">
                  <span className="oid">{getOrderCode(o)}</span>
                  {isFlagged && (
                    <i className="bi bi-exclamation-triangle-fill flagged-icon" title="Flagged Customer: Fake/Bogus Order"></i>
                  )}
                </div>
                <div className="olist-cell method">{o.orderType === 'Pickup' ? (o.customerId ? 'Pick Up' : 'Take Out') : o.orderType}</div>
                {!simplified && (
                  <>
                    <div className={`olist-cell ${statusKey!=='Pending'? 'items':'payment'}`}>
                      {statusKey!=='Pending' ? (
                        <ItemsListCell order={o} />
                      ) : (
                        o.paymentMethod==='gcash' ? 'GCash' : (o.orderType==='Delivery' ? 'Cash on Delivery' : 'Cash')
                      )}
                    </div>
                    <div className="olist-cell created">{new Date(o.createdAt).toLocaleString()}</div>
                    <div className="olist-cell total">₱{Number(o.totalPrice||0).toFixed(2)}</div>
                    {statusKey==='Pending' && (
                      <div className="olist-cell canceled-flag" title={isCanceled ? (o.cancelReason ? `Reason: ${o.cancelReason}` : 'Canceled') : 'Active'}>
                        {isCanceled ? 'Yes' : 'No'}
                      </div>
                    )}
                    <div className="olist-cell action" onClick={(e)=>{ e.stopPropagation(); }}>
                      {o.status==='Delivered' ? (
                        <span className="status done">Done</span>
                      ) : isCanceled ? (
                        <div style={{display:'flex', alignItems:'center', gap:8}}>
                          <span className="status canceled">Canceled</span>
                          <button
                            className="icon-btn danger btn-sm"
                            title="Trash canceled order"
                            disabled={String(deletingId)===String(o._id)}
                            onClick={(e)=>{ e.stopPropagation(); setOrderToDelete(o); setConfirmOpen(true); }}
                          >
                            <i className="bi bi-trash" aria-hidden="true"></i>
                          </button>
                        </div>
                      ) : (
                        (() => {
                          // Show "Assign Delivery Rider" when order is Ready and type is Delivery
                          if (o.status === 'Ready' && o.orderType === 'Delivery') {
                            return (
                              <button
                                className="next-chip"
                                disabled={String(advancingId)===String(o._id)}
                                onClick={(e)=>{ e.stopPropagation(); handleAssignRider(o); }}
                                title={riders.length === 0 ? "No riders available. Add riders in Settings." : "Assign a delivery rider"}
                              >
                                {String(advancingId)===String(o._id) ? (
                                  <>
                                    <span className="next-chip-top">Assigning</span>
                                    <span className="next-chip-bottom">Please wait…</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="next-chip-top">Assign</span>
                                    <span className="next-chip-bottom">Rider</span>
                                  </>
                                )}
                              </button>
                            )
                          }
                          return (
                            <button
                              className="next-chip"
                              disabled={String(advancingId)===String(o._id) || (nextOf(o)==='Delivered' && o.orderType==='Delivery')}
                              onClick={()=>advance(o)}
                              title={`Advance to ${nextOf(o)==='Delivered' ? 'Done' : nextOf(o)}`}
                            >
                              {String(advancingId)===String(o._id) ? (
                                <>
                                  <span className="next-chip-top">Advancing</span>
                                  <span className="next-chip-bottom">Please wait…</span>
                                </>
                              ) : (
                                <>
                                  <span className="next-chip-top">Next:</span>
                                  <span className="next-chip-bottom">{nextOf(o)==='Delivered' ? 'Done' : nextOf(o)}</span>
                                </>
                              )}
                            </button>
                          )
                        })()
                      )}
                    </div>
                  </>
                )}
              </div>
              {!simplified && isOpen && (
                <div className="olist-detail">
                  <div className="oc-table">
                    <div className="oc-row oc-head">
                      <div className="oc-cell name">Item</div>
                      <div className="oc-cell price">Price</div>
                      <div className="oc-cell qty">Qty</div>
                    </div>
                    {(o.items||[]).map((i,idx)=> {
                      const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
                      const isFixedBilao = !!(i?.fixedBilao && i.fixedBilao.size)
                      return (
                        <div key={idx} className="oc-row">
                          <div className="oc-cell name">
                            {isBilao ? `Bilao(${i.bilao?.size||'-'})` : isFixedBilao ? `Bilao(${i.fixedBilao?.size||'-'})` : i.name}
                            {isBilao && Array.isArray(i.bilao.items) && i.bilao.items.length>0 && (
                              <ul className="mb-0" style={{paddingLeft:18}}>
                                {i.bilao.items.map((bi,biIdx)=> (<li key={biIdx} className="text-muted">{`${bi.quantity||1}x ${bi.name}`}</li>))}
                              </ul>
                            )}
                            {isFixedBilao && (
                              <div className="text-muted small" style={{marginTop:4}}>
                                {i.fixedBilao.description 
                                  ? `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people ${i.fixedBilao.description}`
                                  : `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people`}
                              </div>
                            )}
                          {!isBilao && (() => {
                              const addonsObjs = parseAddons(i.addons || [])
                              if (addonsObjs.length === 0) return null
                              return (
                                <div className="text-muted small">
                                  <div style={{fontWeight:600}}>Add-ons:</div>
                                  <ul style={{margin:'2px 0 0', paddingLeft:'1.1rem'}}>
                                    {addonsObjs.map((ad, aidx) => (
                                      <li key={aidx}>
                                        {ad.quantity > 1 ? `${ad.quantity}x ${ad.name}` : ad.name}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )
                            })()}
                          </div>
                          <div className="oc-cell price">
                            <div className="oc-price-main">₱{basePrice(i).toFixed(2)}</div>
                            {Array.isArray(i.addons) && i.addons.length>0 && (
                              <div className="oc-price-sub">+₱{Number(i.unitAddonsTotal||0).toFixed(2)} add-ons</div>
                            )}
                          </div>
                          <div className="oc-cell qty">
                            <div>{i.quantity}</div>
                            {(() => {
                              const addonsObjs = parseAddons(i.addons || [])
                              if (addonsObjs.length === 0) return null
                              return (
                                <ul className="mb-0 mt-1" style={{paddingLeft:0, listStyle:'none', fontSize:'0.75rem', color:'#6b7280'}}>
                                  {addonsObjs.map((ad, aidx) => (
                                    <li key={aidx}>{ad.quantity}x</li>
                                  ))}
                                </ul>
                              )
                            })()}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {fee(o)>0 && (
                    <div className="d-flex justify-content-between small mt-2">
                      <span>Delivery fee</span>
                      <span>₱{fee(o).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="d-flex justify-content-between small fw-bold border-top pt-2 mt-2">
                    <span>Total</span>
                    <span>₱{Number(o.totalPrice).toFixed(2)}</span>
                  </div>
                  {o.address && o.orderType==='Delivery' && (
                    <div className="small text-muted mt-1">Address: {o.address}</div>
                  )}
                  {o.note && <div className="small text-muted mt-1"><span className="fw-bold">Note:</span> {o.note}</div>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="container-fluid">
      <h2 style={{fontWeight:800, marginBottom:8}}>Order Board</h2>
      <div className="page-subtext">Track and advance orders through Pending, Preparing, Ready, Delivery, and Done.</div>
      <div className="orders-fullbleed">
      <div className="kanban-row">
        {COLUMNS.map(col=> (
          <div key={col.key} className="kanban-col card">
            <div className="kanban-col-header" style={{background:col.color}}>
              <div className="fw-bold text-white">{col.key==='Delivered' ? 'Done' : col.key}</div>
              <div className="badge bg-light text-dark ms-2">{grouped[col.key]?.length||0}</div>
            </div>
            <div className="kanban-col-body">
              {(col.key==='Pending' || col.key==='Preparing' || col.key==='Ready' || col.key==='Out for Delivery' || col.key==='Delivered') ? (
                <PendingList list={grouped[col.key]} advancingId={advancingId} statusKey={col.key} />
              ) : (
                (grouped[col.key]||[]).map(o=> (
                  <div key={`${o._id}-${o.status}`} className="order-card ripple" style={{transition:'transform .15s ease, box-shadow .2s ease'}}>
                    <div className="small text-muted mb-1">Type: <span className="fw-bold">{o.orderType === 'Pickup' ? (o.customerId ? 'Pick Up' : 'Take Out') : o.orderType}</span></div>
                    <div className="small text-muted mb-1">Items:</div>
                    <ul className="small" style={{paddingLeft:18, marginBottom:8}}>
                      {o.items.map((i,idx)=> {
                        const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
                        const isFixedBilao = !!(i?.fixedBilao && i.fixedBilao.size)
                        return (
                          <li key={idx} className="d-flex justify-content-between align-items-start gap-2">
                            <div>
                              {isBilao ? `Bilao(${i.bilao?.size||'-'})` : isFixedBilao ? `Bilao(${i.fixedBilao?.size||'-'})` : `${i.quantity}x ${i.name}`}
                              {isBilao && Array.isArray(i.bilao.items) && i.bilao.items.length>0 && (
                                <ul className="mb-0" style={{paddingLeft:18}}>
                                  {i.bilao.items.map((bi,biIdx)=> (<li key={biIdx} className="text-muted">{`${bi.quantity||1}x ${bi.name}`}</li>))}
                                </ul>
                              )}
                              {isFixedBilao && (
                                <div className="text-muted small" style={{marginTop:4}}>
                                  {i.fixedBilao.description 
                                    ? `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people ${i.fixedBilao.description}`
                                    : `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people`}
                                </div>
                              )}
                              {!isBilao && Array.isArray(i.addons) && i.addons.length>0 && (
                                <ul className="mb-0" style={{paddingLeft:18}}>
                                  {i.addons.map((a,ai)=> (<li key={ai} className="text-muted">{a}</li>))}
                                </ul>
                              )}
                            </div>
                            <div className="text-success fw-semibold">₱{Number(i.lineTotal ?? ((i.price + (i.unitAddonsTotal||0)) * i.quantity)).toFixed(2)}</div>
                          </li>
                        )
                      })}
                    </ul>
                    {(() => {
                      const sub = (o.items||[]).reduce((s,i)=>{
                        const perLine = (i.lineTotal != null) ? i.lineTotal : ((i.price + (i.unitAddonsTotal||0)) * i.quantity)
                        return s + Number(perLine||0)
                      },0)
                      const fee = o.orderType === 'Delivery' ? Math.max(0, Number(o.totalPrice||0) - sub) : 0
                      return fee > 0 ? (
                        <div className="d-flex justify-content-between small">
                          <span>Delivery fee</span>
                          <span>₱{fee.toFixed(2)}</span>
                        </div>
                      ) : null
                    })()}
                    <div className="d-flex justify-content-between small fw-bold border-top pt-2 mb-2">
                      <span>Total</span>
                      <span>₱{Number(o.totalPrice).toFixed(2)}</span>
                    </div>
                    {o.note && <div className="small text-muted mb-2"><span className="fw-bold">Note:</span> {o.note}</div>}
                    {(() => {
                      const next = o.status==='Pending' ? 'Preparing'
                        : o.status==='Preparing' ? 'Ready'
                        : o.status==='Ready' ? (o.orderType==='Delivery' ? 'Out for Delivery' : 'Delivered')
                        : 'Delivered'
                      const disabled = o.status==='Delivered'
                      const nextLabel = next==='Delivered' ? 'Done' : next
                      // Show "Assign Delivery Rider" when order is Ready and type is Delivery
                      if (o.status === 'Ready' && o.orderType === 'Delivery') {
                        return (
                          <button className="next-chip w-100" onClick={()=>handleAssignRider(o)} disabled={disabled || String(advancingId)===String(o._id)} title={riders.length === 0 ? "No riders available. Add riders in Settings." : "Assign a delivery rider"}>
                            {String(advancingId)===String(o._id) && !disabled ? (
                              <>
                                <span className="next-chip-top">Assigning</span>
                                <span className="next-chip-bottom">Please wait…</span>
                              </>
                            ) : (
                              <>
                                <span className="next-chip-top">Assign</span>
                                <span className="next-chip-bottom">Delivery Rider</span>
                              </>
                            )}
                          </button>
                        )
                      }
                      const label = disabled ? 'Done' : `Next: ${nextLabel}`
                      return (
                        <button className="next-chip w-100" onClick={()=>advance(o)} disabled={disabled || String(advancingId)===String(o._id) || (next==='Delivered' && o.orderType==='Delivery')} title={disabled? 'Order is completed' : `Advance to ${nextLabel}`}>
                          {String(advancingId)===String(o._id) && !disabled ? (
                            <>
                              <span className="next-chip-top">Advancing</span>
                              <span className="next-chip-bottom">Please wait…</span>
                            </>
                          ) : (
                            disabled ? (
                              <span className="next-chip-bottom">Done</span>
                            ) : (
                              <>
                                <span className="next-chip-top">Next:</span>
                                <span className="next-chip-bottom">{nextLabel}</span>
                              </>
                            )
                          )}
                        </button>
                      )
                    })()}
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
      </div>

      {selected && (
        <div className="modal-overlay" onClick={()=>setSelected(null)}>
          <div className="modal modal-lg modal-centered modal-brand" onClick={(e)=>e.stopPropagation()}>
            <div className="modal-header brand">
              <div className="modal-title">Order {getOrderCode(selected)}</div>
              <button className="modal-close" onClick={()=>setSelected(null)}>&times;</button>
            </div>
            <div className="modal-body">
              {/* Meta information */}
              <div className="om-meta">
                  <div className="om-box">
                  <div className="om-label">Customer</div>
                  <div className="om-value fw-bold">{selected.customerName || selected.customerId?.name || '—'}</div>
                  <div className="text-muted small">{selected.customerId?.email || '—'}</div>
                  {(selected.customerId?.phoneNumber || selected.contact) && (
                    <div className="small mt-1">
                      <a
                        href={`tel:${String(selected.customerId?.phoneNumber || selected.contact).replace(/[^0-9]/g,'')}`}
                        className="text-decoration-none"
                        style={{color:'#6b4e16', fontWeight:600}}
                      >
                        {selected.customerId?.phoneNumber || selected.contact}
                      </a>
                    </div>
                  )}
                </div>
                <div className="om-box">
                  <div className="om-label">Created</div>
                  <div className="om-value">{new Date(selected.createdAt).toLocaleString()}</div>
                </div>
                <div className="om-box">
                  <div className="om-label">Method</div>
                  <div className="om-value">{selected.orderType === 'Pickup' ? (selected.customerId ? 'Pick Up' : 'Take Out') : selected.orderType}</div>
                </div>
                <div className="om-box">
                  <div className="om-label">Payment</div>
                  <div className="om-value">{selected.paymentMethod==='gcash' ? 'GCash' : (selected.orderType==='Delivery' ? 'Cash on Delivery' : 'Cash')}</div>
                  {selected.paymentMethod==='gcash' && (
                    <div className="small text-muted" style={{marginTop:4}}>Ref: <span className="fw-semibold">{selected.gcashRef || '—'}</span></div>
                  )}
                  {selected.paymentMethod==='gcash' && selected.gcashProofUrl && (
                    <div style={{marginTop:6}}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={()=> setProofModal({ open:true, url: assetUrl(selected.gcashProofUrl) })}
                      >View Screenshot  </button>
                    </div>
                  )}
                </div>
              </div>

              {selected.orderType==='Delivery' && selected.address && (
                <div className="om-box om-address"><span className="om-label">Address</span><div className="om-value">{selected.address}</div></div>
              )}
              {selected.note && (
                <div className="om-box om-note"><span className="om-label">Order Note</span><div className="om-value">{selected.note}</div></div>
              )}

              {/* Show canceled reason if order is canceled */}
              {selected.status === 'Canceled' && (
                <div className="om-alert danger" role="status">
                  <div className="title">Order canceled</div>
                  {selected.cancelReason && (
                    <div className="body">Reason: {selected.cancelReason}</div>
                  )}
                  {selected.canceledAt && (
                    <div className="sub">Canceled on {new Date(selected.canceledAt).toLocaleString()}</div>
                  )}
                </div>
              )}

              {/* Show flagged customer warning for PENDING orders */}
              {selected.status === 'Pending' && selected.customerId?.isFlagged && (
                <div className="om-alert warning" role="alert" style={{background:'#fef3c7', border:'2px solid #f59e0b', borderRadius:'8px', padding:'14px 16px', marginBottom:'16px'}}>
                  <div className="title" style={{display:'flex', alignItems:'center', gap:'8px', color:'#92400e', fontWeight:700, fontSize:'15px', marginBottom:'6px'}}>
                    <i className="bi bi-exclamation-triangle-fill" style={{fontSize:'18px'}}></i>
                    Flagged Customer Warning
                  </div>
                  <div className="body" style={{color:'#78350f', fontSize:'14px', lineHeight:'1.5'}}>
                    This customer has been flagged for making fake or bogus orders. Please review carefully and consider canceling this order.
                  </div>
                </div>
              )}

              {/* Removed Order Progress per request; focus on items and add-ons */}

              <div className="oc-table">
                <div className="oc-row oc-head">
                  <div className="oc-cell name">Item</div>
                  <div className="oc-cell price">Price</div>
                  <div className="oc-cell qty">Qty</div>
                </div>
                {(selected.items||[]).map((i,idx)=>{
                  const baseUnit = Number(i.price||0)
                  const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
                  const isFixedBilao = !!(i?.fixedBilao && i.fixedBilao.size)
                  return (
                    <div className="oc-row" key={idx}>
                      <div className="oc-cell name">
                        {isBilao ? `Bilao(${i.bilao?.size||'-'})` : isFixedBilao ? `Bilao(${i.fixedBilao?.size||'-'})` : i.name}
                        {isBilao && Array.isArray(i.bilao.items) && i.bilao.items.length>0 && (
                          <ul className="mb-0" style={{paddingLeft:18}}>
                            {i.bilao.items.map((bi,biIdx)=> (<li key={biIdx} className="text-muted">{`${bi.quantity||1}x ${bi.name}`}</li>))}
                          </ul>
                        )}
                        {isFixedBilao && (
                          <div className="text-muted small" style={{marginTop:4}}>
                            {i.fixedBilao.description 
                              ? `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people ${i.fixedBilao.description}`
                              : `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people`}
                          </div>
                        )}
                        {!isBilao && (() => {
                          const addonsObjs = parseAddons(i.addons || [])
                          if (addonsObjs.length === 0) return null
                          return (
                            <div className="om-addonline text-muted small">
                              <div style={{fontWeight:600}}>Add-ons:</div>
                              <ul style={{margin:'2px 0 0', paddingLeft:'1.1rem'}}>
                                {addonsObjs.map((ad, aidx) => (
                                  <li key={aidx}>
                                    {ad.quantity > 1 ? `${ad.quantity}x ${ad.name}` : ad.name}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )
                        })()}
                      </div>
                      <div className="oc-cell price">
                        <div className="oc-price-main">₱{baseUnit.toFixed(2)}</div>
                        {Array.isArray(i.addons) && i.addons.length>0 && (
                          <div className="oc-price-sub">+₱{Number(i.unitAddonsTotal||0).toFixed(2)} add-ons</div>
                        )}
                      </div>
                      <div className="oc-cell qty">
                        <div>{i.quantity}</div>
                        {(() => {
                          const addonsObjs = parseAddons(i.addons || [])
                          if (addonsObjs.length === 0) return null
                          return (
                            <ul className="mb-0 mt-1" style={{paddingLeft:0, listStyle:'none', fontSize:'0.75rem', color:'#6b7280'}}>
                              {addonsObjs.map((ad, aidx) => (
                                <li key={aidx}>{ad.quantity}x</li>
                              ))}
                            </ul>
                          )
                        })()}
                      </div>
                    </div>
                  )
                })}
              </div>
              {(() => {
                const subtotal = (selected.items||[]).reduce((s,i)=> s + Number(i.lineTotal ?? ((Number(i.price||0)+(Number(i.unitAddonsTotal||0))) * Number(i.quantity||0))), 0)
                const fee = selected.orderType==='Delivery' ? Math.max(0, Number(selected.totalPrice||0) - subtotal) : 0
                return (
                  <div className="om-totals">
                    <div className="row"><span>Subtotal</span><span>₱{subtotal.toFixed(2)}</span></div>
                    {fee>0 && <div className="row"><span>Delivery fee</span><span>₱{fee.toFixed(2)}</span></div>}
                    <div className="divider" />
                    <div className="row total"><span>Total</span><span>₱{Number(selected.totalPrice||0).toFixed(2)}</span></div>
                  </div>
                )
              })()}
            </div>
            <div className="modal-actions" style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <div style={{display:'flex', gap:'8px'}}>
                {selected.customerId && (
                  <button
                    className="btn-warning"
                    onClick={async (e)=>{
                      e.stopPropagation()
                      try {
                        const customerId = selected.customerId?._id || selected.customerId
                        if (!customerId) return
                        const currentFlagged = selected.customerId?.isFlagged || false
                        await api(`/customers/admin/${encodeURIComponent(customerId)}/flag`, { method:'PUT', auth:true, body:{ isFlagged: !currentFlagged } })
                        // Reload orders to update flagged status and refresh selected order
                        try {
                          const allOrders = await api('/orders?today=1',{auth:true})
                          setOrders(allOrders)
                          // Update the selected order with fresh data
                          const updated = allOrders.find(o => String(o._id) === String(selected._id))
                          if (updated) setSelected(updated)
                        } catch {}
                        try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Customer Flagged', body:currentFlagged ? 'Customer unflagged successfully' : 'Customer flagged as bogus buyer', type:'success' }) } catch {}
                      } catch(e) {
                        console.error('Flag customer error:', e)
                        try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Action failed', body: e?.message || 'Unable to flag customer', type:'danger' }) } catch {}
                      }
                    }}
                    style={{minWidth:'100px', display:'flex', alignItems:'center', justifyContent:'center', gap:'6px'}}
                    title={selected.customerId?.isFlagged ? 'Unflag this customer' : 'Flag this customer as bogus buyer'}
                  >
                    <i className="bi bi-exclamation-triangle-fill"></i>
                    {selected.customerId?.isFlagged ? 'Flagged' : 'Flag'}
                  </button>
                )}
              </div>
              <div style={{display:'flex', gap:'12px', alignItems:'center'}}>
                {selected.status==='Pending' && (selected.paymentMethod==='gcash' || selected.paymentMethod==='cod') && (
                  <button
                    className="btn-danger"
                    onClick={()=>{ 
                      setOrderToCancel(selected); 
                      setCancelReason(selected.paymentMethod==='gcash' ? 'Invalid GCash payment proof' : 'Fake order / No intention to pay'); 
                      setCancelOpen(true); 
                    }}
                    disabled={String(cancelingId)===String(selected._id)}
                    title={selected.paymentMethod==='gcash' ? 'Cancel order due to invalid GCash proof' : 'Cancel order (fake order or customer issue)'}
                    style={{minWidth:'120px'}}
                  >{String(cancelingId)===String(selected._id) ? 'Canceling…' : 'Cancel Order'}</button>
                )}
                {selected.status!=='Delivered' && selected.status!=='Canceled' && (
                (()=>{
                  const next = selected.status==='Pending' ? 'Preparing' 
                    : (selected.status==='Preparing' ? 'Ready' 
                    : (selected.status==='Ready' ? (selected.orderType==='Delivery' ? 'Out for Delivery' : 'Delivered') 
                    : 'Delivered'))
                  const disabled = (next==='Delivered' && selected.orderType==='Delivery' && adminRole!=='delivery')
                  const nextLabel = next==='Delivered' ? 'Done' : next
                  // Show "Assign Delivery Rider" button when order is Ready and type is Delivery
                  if (selected.status === 'Ready' && selected.orderType === 'Delivery') {
                    return (
                      <button className="next-chip" disabled={disabled} onClick={()=>{ handleAssignRider(selected) }} title={riders.length === 0 ? "No riders available. Add riders in Settings." : "Assign a delivery rider"}>
                        <span className="next-chip-top">Assign</span>
                        <span className="next-chip-bottom">Delivery Rider</span>
                      </button>
                    )
                  }
                  return (
                    <button className="next-chip" disabled={disabled} onClick={(e)=>{ e.stopPropagation(); advance(selected); setSelected(null) }} title={`Advance to ${nextLabel}`}>
                      <span className="next-chip-top">Next:</span>
                      <span className="next-chip-bottom">{nextLabel}</span>
                    </button>
                  )
                })()
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign Delivery Rider Modal */}
      {showRiderAssign && orderToAssign && (
        <div className="modal-overlay" onClick={()=>{ setShowRiderAssign(false); setOrderToAssign(null); setSelectedRiderId(''); }}>
          <div className="modal modal-sm modal-centered" onClick={(e)=>e.stopPropagation()} style={{maxWidth:'520px', maxHeight:'85vh', overflowY:'auto'}}>
            <div className="modal-header">
              <div className="modal-title">Assign Delivery Rider</div>
              <button className="modal-close" onClick={()=>{ setShowRiderAssign(false); setOrderToAssign(null); setSelectedRiderId(''); }}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="mb-3">
                <div className="small text-muted mb-2">Order: <strong style={{fontSize:'14px'}}>{getOrderCode(orderToAssign)}</strong></div>
                {(orderToAssign.customerName || orderToAssign.customerId?.name) && (
                  <div className="mb-2" style={{fontSize:'15px', padding:'10px 14px', background:'#f3f4f6', borderRadius:'8px', border:'1px solid #e5e7eb'}}>
                    <span className="text-muted" style={{fontSize:'12px', display:'block', marginBottom:'4px', fontWeight:600}}>Customer:</span>
                    <strong style={{color:'#1f2937', fontSize:'17px'}}>{orderToAssign.customerName || orderToAssign.customerId?.name || '—'}</strong>
                  </div>
                )}
                {orderToAssign.address && <div className="small text-muted mb-3" style={{paddingLeft:'4px', fontSize:'13px'}}>📍 {orderToAssign.address}</div>}
              </div>
              
              {/* Order Items */}
              {(orderToAssign.items && orderToAssign.items.length > 0) && (
                <div className="mb-3" style={{border:'1px solid #e5e7eb', borderRadius:'8px', padding:'12px', background:'#f9fafb'}}>
                  <div className="small fw-bold mb-2" style={{color:'#374151'}}>Order Items:</div>
                  <div style={{display:'flex', flexDirection:'column', gap:'8px'}}>
                    {(orderToAssign.items||[]).map((item, idx) => {
                      const isBilao = !!(item?.bilao && (item.bilao.size || (Array.isArray(item.bilao.items) && item.bilao.items.length)))
                      const isFixedBilao = !!(item?.fixedBilao && item.fixedBilao.size)
                      return (
                        <div key={idx} style={{display:'flex', justifyContent:'space-between', alignItems:'start', fontSize:'13px'}}>
                          <div style={{flex:1}}>
                            <div style={{fontWeight:600, color:'#1f2937'}}>
                              {isBilao ? `Bilao(${item.bilao?.size||'-'})` : isFixedBilao ? `Bilao(${item.fixedBilao?.size||'-'})` : item.name}
                            </div>
                            {isBilao && Array.isArray(item.bilao.items) && item.bilao.items.length > 0 && (
                              <ul className="mb-0" style={{paddingLeft:'18px', marginTop:'4px', fontSize:'12px', color:'#6b7280'}}>
                                {item.bilao.items.map((bi, biIdx) => (
                                  <li key={biIdx}>{`${bi.quantity||1}x ${bi.name}`}</li>
                                ))}
                              </ul>
                            )}
                            {isFixedBilao && (
                              <div style={{fontSize:'12px', color:'#6b7280', marginTop:'4px'}}>
                                {item.fixedBilao.description 
                                  ? `Good for ${item.fixedBilao.minPeople} to ${item.fixedBilao.maxPeople} people ${item.fixedBilao.description}`
                                  : `Good for ${item.fixedBilao.minPeople} to ${item.fixedBilao.maxPeople} people`}
                              </div>
                            )}
                            {!isBilao && Array.isArray(item.addons) && item.addons.length > 0 && (
                              <div style={{fontSize:'11px', color:'#6b7280', marginTop:'2px'}}>
                                <div style={{fontWeight:600}}>Add-ons:</div>
                                <ul style={{margin:'2px 0 0', paddingLeft:'1.1rem'}}>
                                  {parseAddons(item.addons).map((ad, aidx) => (
                                    <li key={aidx}>
                                      {ad.quantity > 1 ? `${ad.quantity}x ${ad.name}` : ad.name}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                          <div style={{textAlign:'right', marginLeft:'12px'}}>
                            <div style={{fontWeight:600, color:'#059669'}}>₱{Number(item.lineTotal ?? ((Number(item.price||0) + Number(item.unitAddonsTotal||0)) * Number(item.quantity||0))).toFixed(2)}</div>
                            <div style={{fontSize:'11px', color:'#6b7280'}}>Qty: {item.quantity}</div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div style={{borderTop:'1px solid #e5e7eb', marginTop:'10px', paddingTop:'10px', display:'flex', justifyContent:'space-between', fontWeight:600, fontSize:'14px'}}>
                    <span>Total:</span>
                    <span style={{color:'#059669'}}>₱{Number(orderToAssign.totalPrice||0).toFixed(2)}</span>
                  </div>
                </div>
              )}

              <div className="mb-3">
                <label className="form-label">Select Delivery Rider <span style={{color:'#ef4444'}}>*</span></label>
                {riders.length === 0 ? (
                  <div className="alert alert-warning" style={{fontSize:'13px', padding:'10px'}}>No active delivery riders available. Please add riders in Settings.</div>
                ) : (
                  <select 
                    className="form-select" 
                    value={selectedRiderId} 
                    onChange={e=>setSelectedRiderId(e.target.value)}
                    style={{fontSize:'14px', padding:'10px'}}
                  >
                    <option value="">-- Select a rider --</option>
                    {riders.map(rider => (
                      <option key={rider._id} value={rider._id}>{rider.name} ({rider.username})</option>
                    ))}
                  </select>
                )}
                <small className="text-muted" style={{fontSize:'12px'}}>This rider will be assigned to deliver this order.</small>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={()=>{ setShowRiderAssign(false); setOrderToAssign(null); setSelectedRiderId(''); }}>Cancel</button>
              <button className="btn-primary" onClick={handleAssignClick} disabled={!selectedRiderId || String(advancingId)===String(orderToAssign?._id)}>
                {String(advancingId)===String(orderToAssign?._id) ? 'Assigning...' : 'Assign & Send Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Assign Rider Dialog */}
      <ConfirmDialog
        open={showAssignConfirm}
        title="Assign Delivery Rider?"
        message={`Are you sure you want to assign this order to the selected rider? The order will be moved to "Out for Delivery" status.`}
        confirmText="Yes, Assign & Send Out"
        cancelText="Cancel"
        type="primary"
        size="sm"
        disabled={String(advancingId)===String(orderToAssign?._id)}
        onConfirm={confirmAssignRider}
        onCancel={()=>setShowAssignConfirm(false)}
      />

      {/* Success Alert Modal */}
      {showAssignSuccess && (
        <div className="modal-overlay" onClick={handleSuccessConfirm}>
          <div className="modal modal-sm modal-centered" onClick={(e)=>e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title" style={{color:'#059669'}}>✓ Rider Assigned Successfully!</div>
              <button className="modal-close" onClick={handleSuccessConfirm}>&times;</button>
            </div>
            <div className="modal-body">
              <div style={{color:'#374151', fontSize:'15px'}}>
                Order has been assigned to <strong>{assignedRiderName}</strong> and moved to <strong>"Out for Delivery"</strong> status.
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-primary" onClick={handleSuccessConfirm} style={{width:'100%'}}>OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Flagged Customer Warning - Pending Order Processing */}
      <ConfirmDialog
        open={flaggedWarningOpen && !!orderToAdvance}
        title="⚠️ Flagged Customer Warning"
        message="This order belongs to a customer who has been flagged for fake or bogus orders. Are you sure you want to process this order? Please verify the order details carefully before proceeding for quality assurance."
        confirmText="Yes, Process Order"
        cancelText="Cancel"
        type="warning"
        size="md"
        highlight={`${getOrderCode(orderToAdvance)}${orderToAdvance?.customerName || orderToAdvance?.customerId?.name ? ` • ${orderToAdvance.customerName || orderToAdvance.customerId?.name}` : ''}`}
        onConfirm={confirmAdvanceFlagged}
        onCancel={()=>{ setFlaggedWarningOpen(false); setOrderToAdvance(null); }}
      />

      {/* Confirm trash canceled order */}
      <ConfirmDialog
        open={!!confirmOpen && !!orderToDelete}
        title="Trash canceled order?"
        message="This will permanently remove the order record. This action cannot be undone."
        confirmText={String(deletingId)===String(orderToDelete?._id) ? 'Trashing…' : 'Trash'}
        cancelText="Cancel"
        type="danger"
        size="sm"
  highlight={`${getOrderCode(orderToDelete)}${orderToDelete?.customerName ? ` • ${orderToDelete.customerName}` : ''}`}
        disabled={String(deletingId)===String(orderToDelete?._id)}
        onCancel={()=>{ if (String(deletingId)!==String(orderToDelete?._id)) { setConfirmOpen(false); setOrderToDelete(null); } }}
        onConfirm={()=>{ if (orderToDelete && orderToDelete.status==='Canceled') trashOrder(orderToDelete) }}
      />
      <ConfirmDialog
        open={!!cancelOpen && !!orderToCancel}
        title="Cancel this order?"
        message="This will mark the order as Canceled. Provide a clear reason for audit logs."
        confirmText={String(cancelingId)===String(orderToCancel?._id) ? 'Canceling…' : 'Cancel Order'}
        cancelText="Keep Order"
        type="danger"
        size="md"
  highlight={`${getOrderCode(orderToCancel)}${orderToCancel?.customerName ? ` • ${orderToCancel.customerName}` : ''}`}
        disabled={String(cancelingId)===String(orderToCancel?._id) || !(cancelReason && cancelReason.trim().length>0 && cancelReason.trim().length<=300)}
        onCancel={()=>{ if (String(cancelingId)!==String(orderToCancel?._id)) { setCancelOpen(false); setOrderToCancel(null); } }}
        onConfirm={()=>{ if (orderToCancel) cancelOrderAdmin(orderToCancel) }}
      >
        <div className="mb-2">
          <label className="form-label small fw-semibold">Reason Preset</label>
          <select
            className="form-select form-select-sm"
            value={(orderToCancel?.paymentMethod==='gcash' ? cancelPresetsGCash : cancelPresetsCOD).includes(cancelReason) ? cancelReason : 'Other (specify below)'}
            onChange={(e)=>{
              const val = e.target.value
              if (val === 'Other (specify below)') return
              setCancelReason(val)
            }}
            disabled={String(cancelingId)===String(orderToCancel?._id)}
          >
            {(orderToCancel?.paymentMethod==='gcash' ? cancelPresetsGCash : cancelPresetsCOD).map(r => (<option key={r} value={r}>{r}</option>))}
          </select>
        </div>
        <div>
          <label className="form-label small fw-semibold">Detailed Reason (max 300 chars)</label>
          <textarea
            className="form-control form-control-sm"
            rows={3}
            placeholder="Enter additional details or overwrite preset..."
            value={cancelReason}
            onChange={(e)=> setCancelReason(e.target.value.slice(0,300))}
            style={{resize:'vertical'}}
          />
          <div className="small text-muted mt-1">{cancelReason.length}/300</div>
          {!(cancelReason && cancelReason.trim().length>0) && (
            <div className="text-danger small mt-1">Reason is required.</div>
          )}
        </div>
      </ConfirmDialog>
      {proofModal.open && (
        <div className="modal-overlay" onClick={()=> setProofModal({ open:false, url:'' })}>
          <div className="modal modal-centered" style={{maxWidth:480}} onClick={(e)=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">GCash Payment Proof</div>
              <button className="modal-close" onClick={()=> setProofModal({ open:false, url:'' })}>×</button>
            </div>
            <div className="modal-body" style={{textAlign:'center'}}>
              <div style={{marginBottom:10, fontSize:12, color:'#6b7280'}}>Reference image provided by customer</div>
              <img
                src={proofModal.url}
                alt="GCash Payment Proof"
                style={{maxWidth:'100%', borderRadius:10, border:'1px solid #e5e7eb', boxShadow:'0 2px 6px rgba(0,0,0,0.12)'}}
              />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={()=> setProofModal({ open:false, url:'' })}>Close</button>
              <a className="btn-primary" href={proofModal.url} target="_blank" rel="noreferrer">Open Original</a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
