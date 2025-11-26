import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useLocation, useNavigate } from 'react-router-dom'
import { api, Auth } from '../../lib/api'
import { getSocket, joinUserRoom } from '../../lib/socket'
import { getOrderCode } from '../../lib/orderHelpers'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import '../../customer-menu.css'
import OrderStatusStepper from '../../components/OrderStatusStepper'

const CANCEL_PRESETS = [
  'Change of mind',
  'Ordered by mistake',
  'Found a better option',
  'Need to change delivery time or address',
  'Incorrect items selected'
]

export default function Track(){
  const { id: idParam } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const queryId = useMemo(()=>{
    const qs = new URLSearchParams(location.search)
    return qs.get('id') || undefined
  },[location.search])
  // Show list by default: only select an order when explicitly in the URL
  const id = idParam || queryId

  const [order,setOrder]=useState(null)
  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersError, setOrdersError] = useState('')
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [confirmState, setConfirmState] = useState({ open:false })
  const [rateOpen, setRateOpen] = useState(false)
  
  // Keep ref in sync with state for socket handler
  useEffect(() => {
    rateOpenRef.current = rateOpen
  }, [rateOpen])
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelSubmitting, setCancelSubmitting] = useState(false)
  const [cancelInvalid, setCancelInvalid] = useState(false)
  const cancelReasonRef = useRef(null)
  const [q1,setQ1] = useState(0)
  const [q2,setQ2] = useState(0)
  const [q3,setQ3] = useState(0)
  const [q4,setQ4] = useState(0)
  const [q5,setQ5] = useState(0)
  const [isAnonymous, setIsAnonymous] = useState(false)
  const [submittingRate, setSubmittingRate] = useState(false)
  const [hasFeedback, setHasFeedback] = useState(false)
  const modalBodyRef = useRef(null)
  const commentRef = useRef(null)
  const rateOpenRef = useRef(false)

  // Helper to preserve modal scroll position across state updates
  const preserveModalScroll = (fn) => (arg) => {
    const el = modalBodyRef.current
    const st = el ? el.scrollTop : 0
    fn(arg)
    // restore next frame
    requestAnimationFrame(() => {
      try { if (modalBodyRef.current) modalBodyRef.current.scrollTop = st } catch {}
    })
  }


  useEffect(()=>{
    let active = true
    ;(async()=>{
  if(!id){ setLoading(false); return }
      try{
        const [one, myFeedbacks] = await Promise.all([
          api(`/orders/${encodeURIComponent(id)}`,{auth:true}),
          api('/feedbacks/mine', {auth:true}).catch(()=> []) // Get user's feedbacks to check if already rated
        ])
        if(active) {
          setOrder(one||null)
          // Check if feedback already exists for this order
          const feedbackExists = Array.isArray(myFeedbacks) && myFeedbacks.some(f => String(f.orderId) === String(id))
          setHasFeedback(feedbackExists)
        }
        if(active) setLoading(false)
      }catch(e){ if(active){ setError(e?.message||'Failed to load order'); setLoading(false) } }
    })()
  const s=getSocket();
  const h=(o)=>{ 
    if(String(o._id)===String(id)) {
      // Don't update order state if rating modal is open to prevent re-renders that reset textarea
      // Use ref to get current value instead of closure value
      if (!rateOpenRef.current) {
        setOrder(o)
      }
      // If modal is open, don't update order to prevent textarea reset
    }
  }
    // Join user room to receive targeted updates
    let onConnect;
    try {
      const cu = Auth.user('customer') || Auth.user()
      const uid = cu?._id || cu?.id
      if (uid) joinUserRoom(String(uid))
      onConnect = ()=> { if (uid) joinUserRoom(String(uid)) }
      s.on('connect', onConnect)
    } catch {}
    s.on('orderUpdated',h)
    return ()=>{ active=false; try { s.off('orderUpdated',h) } catch {}; try { if (onConnect) s.off('connect', onConnect) } catch {} }
  },[id])

  // When no specific order id is selected, load the user's orders list
  useEffect(()=>{
    if (id) return;
    let active = true;
    (async()=>{
      try{
        setOrdersLoading(true); setOrdersError('');
        const list = await api('/orders/me', { auth:true });
        if (!active) return;
        setOrders(Array.isArray(list) ? list : []);
      }catch(e){ if(active) setOrdersError(e?.message||'Failed to load your orders') }
      finally{ if(active) setOrdersLoading(false) }
    })();
    return ()=> { active=false }
  },[id])

  // Optional: minimal polling as a fallback if socket misses
  // Skip polling when rating modal is open to prevent re-renders that reset textarea
  useEffect(()=>{
    if(!id) return
    const t = setInterval(async ()=>{
      try{
        // Use ref to check current modal state instead of closure value
        if (!rateOpenRef.current) {
          const one = await api(`/orders/${encodeURIComponent(id)}`,{auth:true})
          if(one && !rateOpenRef.current) setOrder(one)
        }
      }catch{}
    }, 15000)
    return ()=> clearInterval(t)
  },[id])

  const PageShell = ({children}) => (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container">
        {children}
      </div>
    </div>
  )

  // Helper: formatters
  // prefer persisted orderId; fall back to derived short id
  const shortId = (oidOrOrder) => getOrderCode(oidOrOrder)
  const fmtDT = (s) => { try { return new Date(s).toLocaleString() } catch { return String(s||'') } }

  // If no specific order selected, show the list to choose from
  if(!id){
    return (
      <PageShell>
        <h2>Order Tracking</h2>
        {ordersLoading && (<div className="card">Loading your orders…</div>)}
        {!ordersLoading && ordersError && (<div className="card">{ordersError}</div>)}
        {!ordersLoading && !ordersError && (
          orders.length ? (
            <div className="menu-cards-list" style={{display:'flex', flexDirection:'column', gap:10}}>
                  {orders.map(o=> {
                    const isCanceled = o.status === 'Canceled'
                    return (
                <div
                  key={o._id}
                  className="card"
                  style={{
                    padding:12, 
                    cursor:'pointer',
                    ...(isCanceled ? {
                      background: '#fef2f2',
                      border: '2px solid #fecaca',
                      borderLeft: '4px solid #dc2626'
                    } : {})
                  }}
                  onClick={()=>{
                    try { localStorage.setItem('last_order_id', String(o._id)) } catch {}
                    navigate(`/track?id=${encodeURIComponent(o._id)}`)
                  }}
                >
                  <div className="d-flex justify-content-between align-items-center">
                    <div style={{fontWeight:800}}>{shortId(o)}</div>
                    <div className="small text-muted">{fmtDT(o.createdAt)}</div>
                  </div>
                  <div className="small" style={{marginTop:4}}>
                    <span className="fw-bold">Status:</span> {(['Out for Delivery','Picked Up'].includes(o.status) ? 'For delivery' : o.status)} • <span className="fw-bold">Type:</span> {o.orderType}
                  </div>
                  {o.status==='Canceled' && o.cancelReason && (
                    <div className="small" style={{marginTop:2, color:'#991b1b'}}>
                      <span className="fw-bold">Reason:</span> {o.cancelReason}
                    </div>
                  )}
                  {(o.orderType === 'Delivery' && o.status === 'Delivered') && (
                    <div className="small text-success" style={{marginTop:2, fontWeight:800}}>Delivered to you</div>
                  )}
                  <div className="small" style={{marginTop:2}}>
                    <span className="fw-bold">Total:</span> ₱{Number(o.totalPrice||0).toFixed(2)}
                  </div>
                </div>
                    )
                  })}
            </div>
          ) : (
            <div className="card">You have no orders yet.</div>
          )
        )}
      </PageShell>
    )
  }
  if(loading){ return <PageShell>Loading…</PageShell> }
  if(error){ return <PageShell>{error}</PageShell> }
  if(!order){ return <PageShell>Order not found.</PageShell> }
  return (
    <PageShell>
      <div className="d-flex justify-content-between align-items-center" style={{marginBottom:6}}>
        <h2 style={{margin:0}}>Order Tracking</h2>
        <button 
          onClick={()=>{ setOrder(null); navigate('/track') }}
          style={{
            background: '#E9C46A',
            border: '1px solid #d6aa4d',
            color: '#3d281f',
            padding: '6px 12px',
            fontSize: '0.875rem',
            fontWeight: 600,
            cursor: 'pointer',
            borderRadius: '8px',
            boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
          }}
        >
          Back
        </button>
      </div>
      <div 
        className="card"
        style={order.status === 'Canceled' ? {
          background: '#fef2f2',
          border: '2px solid #fecaca',
          borderLeft: '4px solid #dc2626'
        } : {}}
      >
        <div className="mb-2">Status: <strong>{(['Out for Delivery','Picked Up'].includes(order.status) ? 'For delivery' : order.status)}</strong></div>
        {(order.orderType === 'Delivery' && order.status === 'Delivered') && (
          <div className="small text-success" style={{marginTop:-6, marginBottom:8, fontWeight:800}}>Delivered to you</div>
        )}
        {order.status === 'Canceled' ? (
          <div className="alert" style={{background:'#fef2f2', border:'1px solid #fecaca', color:'#991b1b', borderRadius:10, padding:'10px 12px'}}>
            <div style={{fontWeight:800}}>Order canceled{order.canceledAt ? ` • ${new Date(order.canceledAt).toLocaleString()}` : ''}</div>
            {order.cancelReason && (
              <div className="small" style={{marginTop:4}}>Reason: {order.cancelReason}</div>
            )}
          </div>
        ) : (
          <div className="mb-3">
            <OrderStatusStepper status={order.status} orderType={order.orderType} />
          </div>
        )}
  <div className="mb-3 small text-muted">Order ID: {getOrderCode(order)} • Placed {new Date(order.createdAt).toLocaleString()}</div>

        {order.orderType==='Delivery' && order.address && (
          <div className="mb-2"><span className="fw-bold">Delivery Address:</span> {order.address}</div>
        )}
        {order.note && (
          <div className="mb-2"><span className="fw-bold">Note:</span> {order.note}</div>
        )}

        <div className="oc-table" style={{marginTop:10, overflowX: 'auto', maxWidth: '100%'}}>
          <div className="oc-row oc-head">
            <div className="oc-cell name">Item</div>
            <div className="oc-cell price">Price</div>
            <div className="oc-cell qty">Qty</div>
          </div>
          {(order.items||[]).map((i,idx)=>{
            const baseUnit = Number(i.price||0)
            const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
            return (
              <div className="oc-row" key={idx}>
                <div className="oc-cell name">
                  {isBilao ? `Bilao(${i.bilao?.size||'-'})` : i.name}
                  {isBilao && Array.isArray(i.bilao.items) && i.bilao.items.length>0 && (
                    <ul className="mb-0" style={{paddingLeft:18}}>
                      {i.bilao.items.map((bi,biIdx)=> (<li key={biIdx} className="text-muted">{`${bi.quantity||1}x ${bi.name}`}</li>))}
                    </ul>
                  )}
                  {!isBilao && Array.isArray(i.addons) && i.addons.length>0 && (
                    <div className="text-muted small">Add-ons: {i.addons.join(', ')}</div>
                  )}
                </div>
                <div className="oc-cell price">
                  <div className="oc-price-main">₱{baseUnit.toFixed(2)}</div>
                  {Array.isArray(i.addons) && i.addons.length>0 && (
                    <div className="oc-price-sub">+₱{Number(i.unitAddonsTotal||0).toFixed(2)} add-ons</div>
                  )}
                </div>
                <div className="oc-cell qty">{i.quantity}</div>
              </div>
            )
          })}
        </div>

        {(() => {
          const subtotal = (order.items||[]).reduce((s,i)=> s + Number(i.lineTotal ?? ((Number(i.price||0)+(Number(i.unitAddonsTotal||0))) * Number(i.quantity||0))), 0)
          const fee = order.orderType==='Delivery' ? Math.max(0, Number(order.totalPrice||0) - subtotal) : 0
          return (
            <div className="mt-2" style={{padding: '8px 0', boxSizing: 'border-box'}}>
              <div className="d-flex justify-content-between small" style={{gap: '12px', marginBottom: '4px'}}>
                <span style={{flex: '1 1 auto', minWidth: 0}}>Subtotal</span>
                <span style={{flex: '0 0 auto', whiteSpace: 'nowrap', fontWeight: 600}}>₱{subtotal.toFixed(2)}</span>
              </div>
              {fee>0 && (
                <div className="d-flex justify-content-between small" style={{gap: '12px', marginBottom: '4px'}}>
                  <span style={{flex: '1 1 auto', minWidth: 0}}>Delivery fee</span>
                  <span style={{flex: '0 0 auto', whiteSpace: 'nowrap', fontWeight: 600}}>₱{fee.toFixed(2)}</span>
                </div>
              )}
              <div className="d-flex justify-content-between small fw-bold border-top pt-2 mt-2" style={{gap: '12px'}}>
                <span style={{flex: '1 1 auto', minWidth: 0}}>Total</span>
                <span style={{flex: '0 0 auto', whiteSpace: 'nowrap', fontWeight: 700, fontSize: '1.05rem'}}>₱{Number(order.totalPrice||0).toFixed(2)}</span>
              </div>
            </div>
          )
        })()}

        {/* Actions row: Cancel (Pending only) and Confirm Delivered (Delivery, not yet delivered) */}
        {order.status === 'Pending' && (
          <div className="d-flex justify-content-end mt-2">
            <button
              className="btn btn-danger"
              onClick={()=>{ try{ if (cancelReasonRef.current) cancelReasonRef.current.value=''; }catch{}; setCancelInvalid(false); setCancelOpen(true) }}
              title="Cancel this order"
            >
              Cancel Order
            </button>
          </div>
        )}
        {/* Customer confirmation: allow customer to mark as delivered; only show when Delivered AND proof uploaded AND not already rated */}
        {order.orderType==='Delivery' && order.status==='Delivered' && order.hasDeliveryProof && !hasFeedback && (
          <div className="d-flex justify-content-end mt-3">
            <button
              className="next-chip"
              title="Confirm that you have received your order"
              onClick={()=> setConfirmState({
                open:true,
                title:'Mark as done',
                message:'Please confirm you have received your order in good condition.',
                onConfirm: async ()=>{
                  setConfirmState({ open:false })
                  try{
                    const updated = await api(`/orders/${encodeURIComponent(order._id)}/confirm-delivered`, { method:'POST', auth:true })
                    if (updated) setOrder(updated)
                    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Thank you', body:'Order marked as done.', type:'success' }) } catch {}
                    // Check if feedback already exists before opening modal
                    try {
                      const myFeedbacks = await api('/feedbacks/mine', {auth:true})
                      const feedbackExists = Array.isArray(myFeedbacks) && myFeedbacks.some(f => String(f.orderId) === String(order._id))
                      setHasFeedback(feedbackExists)
                      if (!feedbackExists) {
                        // Only open rating modal if feedback doesn't exist
                        setRateOpen(true)
                      } else {
                        try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Already rated', body:'You have already submitted feedback for this order.', type:'info' }) } catch {}
                      }
                    } catch (e) {
                      // If check fails, still try to open modal
                      setRateOpen(true)
                    }
                  } catch(e){
                    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Action failed', body: e?.message || 'Unable to mark as done.', type:'danger' }) } catch {}
                  }
                },
                onCancel: ()=> setConfirmState({ open:false })
              })}
            >
              <span className="next-chip-top">Mark as</span>
              <span className="next-chip-bottom">Done</span>
            </button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmText="Confirm"
        type="danger"
        size="sm"
        compact={true}
        onConfirm={confirmState.onConfirm}
        onCancel={confirmState.onCancel}
      />

      {/* Cancel Order modal */}
      {/* Keep cancel modal mounted and toggle visibility to avoid remount side-effects */}
      <div
        className="modal-overlay"
        style={{ display: cancelOpen ? 'block' : 'none', animation: 'none' }}
        onMouseDown={(e)=>{ if(e.target.classList.contains('modal-overlay')) setCancelOpen(false) }}
        onKeyDown={(e)=> e.stopPropagation()}
        aria-hidden={!cancelOpen}
      >
          <div
            className="modal modal-centered modal-sm modal-square modal-cancel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-title"
            onMouseDown={(e)=> e.stopPropagation()}
            onKeyDown={(e)=> e.stopPropagation()}
            tabIndex={-1}
            style={{ animation: 'none' }}
          >
            <div className="modal-header">
              <div className="modal-title" id="cancel-title">Cancel Order</div>
              <button className="modal-close" onClick={()=> setCancelOpen(false)} aria-label="Close">×</button>
            </div>
            <div className="modal-body" style={{ display:'block' }}>
              <div style={{color:'#374151', marginBottom: 6}}>Please provide a brief reason for canceling your order.</div>
              <div style={{marginBottom:6, fontSize:12, color:'#4b5563', fontWeight:600}}>Choose a reason:</div>
              <select
                style={{
                  width:'100%',
                  marginBottom:10,
                  padding:'8px 10px',
                  borderRadius:12,
                  border: cancelInvalid ? '2px solid #f97373' : '1px solid #e5e7eb',
                  fontSize:13,
                  outline:'none'
                }}
                defaultValue=""
                onChange={(e)=>{
                  const val = e.target.value;
                  if (val && cancelReasonRef.current) {
                    cancelReasonRef.current.value = val;
                    cancelReasonRef.current.focus();
                  }
                  setCancelInvalid(false);
                }}
              >
                <option value="">Select a reason…</option>
                {CANCEL_PRESETS.map(reason => (
                  <option key={reason} value={reason}>{reason}</option>
                ))}
              </select>
              <label htmlFor="cancel-reason" className="ro-label" style={{ margin: '0 0 4px 0', display:'block' }}>Reason (required)</label>
              <textarea
                id="cancel-reason"
                className={`ro-input ${cancelInvalid ? 'input-invalid' : ''}`}
                rows={3}
                ref={cancelReasonRef}
                defaultValue=""
                onKeyDown={(e)=> e.stopPropagation()}
                placeholder="e.g. Change of mind, incorrect order, etc."
              />
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-danger"
                type="button"
                disabled={cancelSubmitting}
                onClick={async()=>{
                  const reason = String(cancelReasonRef.current?.value || '').trim()
                  if (!reason) { setCancelInvalid(true); setTimeout(()=> setCancelInvalid(false), 1200); return; }
                  try{
                    setCancelSubmitting(true)
                    const updated = await api(`/orders/${encodeURIComponent(order._id)}/cancel`, { method:'POST', auth:true, body:{ cancelReason: reason } })
                    if (updated) setOrder(updated)
                    setCancelOpen(false)
                    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Order canceled', body:'Your order has been canceled.', type:'success' }) } catch {}
                  } catch(e){
                    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Cancel failed', body: e?.message || 'Unable to cancel order.', type:'danger' }) } catch {}
                  } finally { setCancelSubmitting(false) }
                }}
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>

      {/* Forced rating modal after delivery confirmation (always mounted; toggle visibility); hide when canceled */}
      <div
        className="modal-overlay"
        style={{ display: (rateOpen && order?.status !== 'Canceled') ? 'block' : 'none', animation: 'none' }}
        aria-hidden={!rateOpen}
        onKeyDown={(e)=>{ e.stopPropagation() }}
      >
          <div
            className="modal modal-centered modal-square modal-rating"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rate-title"
            tabIndex={-1}
            onKeyDown={(e)=>{ /* keep keys inside modal */ e.stopPropagation() }}
            style={{ animation: 'none' }}
          >
            <div className="modal-header">
              <div className="modal-title" id="rate-title">We value your feedback</div>
              {/* Intentionally no close button to require completion */}
            </div>
            <div 
              className="modal-body" 
              ref={modalBodyRef} 
              style={{ overflowAnchor: 'none' }}
              onScroll={(e)=> e.stopPropagation()}
            >
              <div className="mb-2" style={{color:'#374151'}}>
                Please help us improve our cafe by rating your recent order. This only takes a moment and helps us serve you better.
              </div>
              <div className="form-row">
                {[
                  {label:'Overall experience', state:q1, set:setQ1},
                  {label:'Food quality', state:q2, set:setQ2},
                  {label:'Delivery speed or service', state:q3, set:setQ3},
                  {label:'Ease of ordering', state:q4, set:setQ4},
                  {label:'Value for money', state:q5, set:setQ5},
                ].map((q,idx)=> (
                  <div key={idx} className="ro-question">
                    <div className="ro-label">{q.label}</div>
                    <div className="ro-stars">
                      {[1,2,3,4,5].map(s=> (
                        <button
                          type="button"
                          key={s}
                          className={`ro-star ${(q.state>=s)?'active':''}`}
                          onMouseDown={(e)=> { e.preventDefault(); e.stopPropagation(); }}
                          onClick={(e)=> { 
                            e.preventDefault(); 
                            e.stopPropagation(); 
                            console.log('[Rating] Star clicked:', { question: q.label, rating: s, currentState: q.state });
                            preserveModalScroll(()=> q.set(s))();
                          }}
                          aria-label={`${s} star${s>1?'s':''}`}
                        >
                          <i className={`bi bi-star${(q.state>=s)?'-fill':''}`}></i>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="form-row" key="comment-row">
                <label className="ro-label" htmlFor="rate-comment">Comments or suggestions (optional)</label>
                <textarea
                  key="rate-comment-textarea"
                  id="rate-comment"
                  className="ro-input"
                  rows={3}
                  ref={commentRef}
                  defaultValue=""
                  onKeyDown={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  onInput={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  onChange={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  onClick={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  onMouseDown={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  onFocus={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  onBlur={(e)=> { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() }}
                  placeholder="Share more about your experience"
                />
              </div>
              <div className="form-row" style={{display:'flex', alignItems:'center', gap:8, marginTop:8}}>
                <input
                  id="rate-anon"
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e)=> { e.stopPropagation(); setIsAnonymous(e.target.checked) }}
                  onMouseDown={(e)=> e.stopPropagation()}
                  onClick={(e)=> e.stopPropagation()}
                />
                <label htmlFor="rate-anon" className="ro-label" style={{margin:0, cursor:'pointer'}} onClick={(e)=> { e.stopPropagation(); setIsAnonymous(!isAnonymous) }}>
                  Submit anonymously (hide my name)
                </label>
              </div>
              {/* Debug info - remove in production */}
              {process.env.NODE_ENV === 'development' && (
                <div style={{fontSize:'0.75rem', color:'#666', marginTop:'8px', padding:'8px', background:'#f5f5f5', borderRadius:'4px'}}>
                  Debug: q1={q1} q2={q2} q3={q3} q4={q4} q5={q5} | All rated: {[q1,q2,q3,q4,q5].every(v=> v>=1) ? 'Yes' : 'No'} | Order status: {order?.status}
                </div>
              )}
            </div>
            <div className="modal-actions" style={{justifyContent:'flex-end'}}>
              <button
                type="button"
                className="btn-primary"
                disabled={submittingRate || ![q1,q2,q3,q4,q5].every(v=> v>=1)}
                style={{
                  opacity: (submittingRate || ![q1,q2,q3,q4,q5].every(v=> v>=1)) ? 0.6 : 1,
                  cursor: (submittingRate || ![q1,q2,q3,q4,q5].every(v=> v>=1)) ? 'not-allowed' : 'pointer'
                }}
                onClick={async(e)=>{
                  e.preventDefault();
                  e.stopPropagation();
                  
                  console.log('[Rating] Submit button clicked', {
                    orderId: order?._id,
                    q1, q2, q3, q4, q5,
                    allRated: [q1,q2,q3,q4,q5].every(v=> v>=1),
                    submittingRate
                  });
                  
                  if (!order?._id) {
                    console.error('[Rating] No order ID');
                    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Error', body:'Order not found', type:'danger' }) } catch {}
                    return;
                  }
                  
                  if (![q1,q2,q3,q4,q5].every(v=> v>=1)) {
                    console.warn('[Rating] Not all questions rated:', {q1, q2, q3, q4, q5});
                    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Incomplete', body:'Please rate all questions', type:'warning' }) } catch {}
                    return;
                  }
                  
                  try{
                    setSubmittingRate(true)
                    const avg = Math.round((q1+q2+q3+q4+q5)/5)
                    const comment = commentRef.current?.value || ''
                    
                    console.log('[Rating] Submitting feedback:', {
                      orderId: order._id,
                      stars: Math.max(1, Math.min(5, avg)),
                      q1, q2, q3, q4, q5,
                      isAnonymous,
                      commentLength: comment.length
                    });
                    
                    const response = await api('/feedbacks', { 
                      method:'POST', 
                      auth:true, 
                      body:{
                        orderId: order._id, 
                        stars: Math.max(1, Math.min(5, avg)), 
                        q1, q2, q3, q4, q5, 
                        isAnonymous, 
                        comment: comment
                      } 
                    });
                    
                    console.log('[Rating] ✅ Feedback submitted successfully:', response);
                    
                    // Mark as feedback submitted
                    setHasFeedback(true);
                    
                    try { 
                      if (window.__APP_TOAST) {
                        window.__APP_TOAST({ 
                          title:'Thank you!', 
                          body:'Your feedback has been submitted.', 
                          type:'success' 
                        });
                      }
                    } catch {}
                    
                    // Reset form
                    setQ1(0);
                    setQ2(0);
                    setQ3(0);
                    setQ4(0);
                    setQ5(0);
                    setIsAnonymous(false);
                    if (commentRef.current) commentRef.current.value = '';
                    
                    setRateOpen(false)
                  } catch(e){
                    console.error('[Rating] ❌ Submit error:', e);
                    console.error('[Rating] Error details:', {
                      message: e?.message,
                      status: e?.status,
                      response: e?.response
                    });
                    
                    // Handle 409 conflict (already submitted)
                    if (e?.status === 409 || /already submitted/i.test(e?.message || '')) {
                      setHasFeedback(true);
                      try { 
                        if (window.__APP_TOAST) {
                          window.__APP_TOAST({ 
                            title:'Already submitted', 
                            body:'You have already submitted feedback for this order.', 
                            type:'info' 
                          });
                        }
                      } catch {}
                      setRateOpen(false);
                    } else {
                      try { 
                        if (window.__APP_TOAST) {
                          window.__APP_TOAST({ 
                            title:'Submit failed', 
                            body: e?.message || 'Unable to submit rating. Please try again.', 
                            type:'danger' 
                          });
                        }
                      } catch {}
                    }
                  } finally { 
                    setSubmittingRate(false) 
                  }
                }}
              >
                {submittingRate 
                  ? 'Submitting...' 
                  : (![q1,q2,q3,q4,q5].every(v=> v>=1) 
                      ? `Please rate all questions (${[q1,q2,q3,q4,q5].filter(v=> v>=1).length}/5)` 
                      : 'Submit rating')}
              </button>
            </div>
          </div>
        </div>
    </PageShell>
  )
}
