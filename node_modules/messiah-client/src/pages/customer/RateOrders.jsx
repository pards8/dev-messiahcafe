import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useParams } from 'react-router-dom'
import { api } from '../../lib/api'
import { getOrderCode } from '../../lib/orderHelpers'
import '../../../customer-rate-orders.css'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'

function StarRating({ label, value, onChange }) {
  const [hover, setHover] = useState(0)
  const stars = [1,2,3,4,5]
  return (
    <div className="ro-question">
      <div className="ro-label">{label}</div>
      <div className="ro-stars" onMouseLeave={()=> setHover(0)}>
        {stars.map((s)=> {
          const active = (hover || value) >= s
          return (
            <button
              key={s}
              type="button"
              className={`ro-star ${active? 'active':''}`}
              onMouseEnter={()=> setHover(s)}
              onClick={()=> onChange(s)}
              aria-label={`${s} star${s>1?'s':''}`}
            >
              <i className={`bi bi-star${active? '-fill':''}`}></i>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function RateOrders(){
  const [params] = useSearchParams()
  const routeParams = useParams?.() || {}
  const routeOrderId = routeParams?.orderId
  const [orders, setOrders] = useState([])
  const [selectedOrderId, setSelectedOrderId] = useState('')
  const [loading, setLoading] = useState(true)
  const [ratedOrderIds, setRatedOrderIds] = useState(() => new Set())
  const [q1,setQ1] = useState(0)
  const [q2,setQ2] = useState(0)
  const [q3,setQ3] = useState(0)
  const [q4,setQ4] = useState(0)
  const [q5,setQ5] = useState(0)
  const [comment, setComment] = useState('')
  const [success, setSuccess] = useState('')
  const [isAnon, setIsAnon] = useState(false)

  const reset = ()=>{ setQ1(0); setQ2(0); setQ3(0); setQ4(0); setQ5(0); setComment('') }

  const onSubmit = async (e)=>{
    e.preventDefault()
    try {
      const allAnswered = [q1,q2,q3,q4,q5].every(v => v>=1)
      if (!selectedOrderId) throw new Error('Please select an order to rate.')
      if (!allAnswered) throw new Error('Please answer all questions (1–5 stars).')
      const avg = Math.round((q1+q2+q3+q4+q5)/5)
  await api('/feedbacks', { method:'POST', auth:true, body:{ orderId: selectedOrderId, stars: Math.max(1, Math.min(5, avg)), isAnonymous: !!isAnon, comment: comment || '', q1, q2, q3, q4, q5 } })
      setSuccess('Thank you for your feedback!')
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Feedback submitted', body:'Thanks for rating your order', type:'success' })
      // Mark this order as rated locally and clear form
      setRatedOrderIds(prev => new Set([...prev, selectedOrderId]))
      reset()
    } catch (err) {
      let msg = err?.message || 'Failed to submit feedback'
      if (/already submitted feedback/i.test(String(msg))) {
        // Conflict: already rated. Update local rated set as well
        setRatedOrderIds(prev => new Set([...prev, selectedOrderId]))
      }
      setSuccess(msg)
    } finally {
      setTimeout(()=> setSuccess(''), 3000)
    }
  }

  // Load delivered orders for selection and which ones are already rated
  useEffect(()=>{
    let alive = true
    ;(async()=>{
      try {
        setLoading(true)
        const [mine, myFbs] = await Promise.all([
          api('/orders/me', { auth:true }),
          api('/feedbacks/mine', { auth:true })
        ])
        if (!alive) return
        const delivered = (Array.isArray(mine) ? mine : []).filter(o=> String(o.status||'').toLowerCase().includes('deliver'))
        const rated = new Set((Array.isArray(myFbs) ? myFbs : []).map(f => String(f.orderId)))
        setRatedOrderIds(rated)
        setOrders(delivered)
        // Prefer a not-yet-rated delivered order as default selection
        const qsId = params.get('orderId') || routeOrderId || ''
        const defaultId = qsId || (delivered.find(o => !rated.has(String(o._id)))?._id || (delivered[0]?. _id || ''))
        setSelectedOrderId(defaultId)
      } catch {
        if (alive) { setOrders([]) }
      } finally { if (alive) setLoading(false) }
    })()
    return ()=> { alive = false }
  },[])

  const canSubmit = useMemo(()=> selectedOrderId && [q1,q2,q3,q4,q5].every(v=> v>=1), [selectedOrderId,q1,q2,q3,q4,q5])

  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="ro-wrap" style={{paddingTop:0}}>
        <form className="ro-card" onSubmit={onSubmit}>
              <h2 className="ro-title">Rate Your Order</h2>
              <div className="ro-field">
                <label htmlFor="ro-order" className="ro-label">Select an order</label>
                <select id="ro-order" className="ro-input" value={selectedOrderId} onChange={e=> setSelectedOrderId(e.target.value)} disabled={loading}>
                  {!orders.length && <option value="">No delivered orders available</option>}
                  {orders.map(o=> {
                    const isRated = ratedOrderIds.has(String(o._id))
                    const label = `Order ${getOrderCode(o)} — ${new Date(o.createdAt).toLocaleString()}${isRated ? ' (already rated)' : ''}`
                    return (
                      <option key={o._id} value={o._id} disabled={isRated}>
                        {label}
                      </option>
                    )
                  })}
                </select>
              </div>
              <StarRating label="Overall experience" value={q1} onChange={setQ1} />
              <StarRating label="Food quality" value={q2} onChange={setQ2} />
              <StarRating label="Delivery speed or service" value={q3} onChange={setQ3} />
              <StarRating label="Ease of ordering through the system" value={q4} onChange={setQ4} />
              <StarRating label="Value for money" value={q5} onChange={setQ5} />
              <div className="ro-field">
                <label htmlFor="ro-comment" className="ro-label">Comments or suggestions (optional)</label>
                <textarea id="ro-comment" className="ro-input" rows={4} placeholder="Share more about your experience" value={comment} onChange={e=> setComment(e.target.value)} />
              </div>
              <div className="ro-field" style={{display:'flex',alignItems:'center',gap:10}}>
                <input id="ro-anon" type="checkbox" checked={isAnon} onChange={e=> setIsAnon(e.target.checked)} />
                <label htmlFor="ro-anon" className="ro-label" style={{margin:0}}>Submit as Anonymous</label>
              </div>
              {success && <div className="ro-success" role="status">{success}</div>}
              <button type="submit" className="ro-submit" disabled={!canSubmit || ratedOrderIds.has(String(selectedOrderId))}>Submit Feedback</button>
        </form>
      </div>
    </div>
  )
}
