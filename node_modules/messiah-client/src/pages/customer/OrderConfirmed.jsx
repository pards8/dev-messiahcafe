import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import { getOrderCode } from '../../lib/orderHelpers'
import '../../customer-menu.css'

function useQuery(){
  const { search } = useLocation();
  return useMemo(()=> new URLSearchParams(search), [search])
}

const STATUSES=['Pending','Preparing','Ready','Out for Delivery','Delivered'] // display maps 'Out for Delivery' to 'For delivery'

export default function OrderConfirmed(){
  const q = useQuery();
  const id = q.get('id')
  const navigate = useNavigate()
  const [order,setOrder]=useState(null)
  const load=async()=>{ if(!id) return; try{ const list = await api('/orders/me',{auth:true}); setOrder(list.find(o=>o._id===id) || null) }catch{} }
  useEffect(()=>{ load() },[id])
  const goTrack=()=>{ if(id) navigate(`/track/${id}`) }
  const advance=async()=>{
    if(!order) return
    const idx = STATUSES.indexOf(order.status)
    const next = STATUSES[Math.min(idx+1, STATUSES.length-1)]
    try{ const upd = await api(`/orders/${order._id}/status`,{method:'PATCH',auth:true,body:{status:next}}); setOrder(upd) }catch{}
  }
  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90, background:'#E9C46A', minHeight:'100vh'}}>
      <CustomerTopbarDrawer />
      <div style={{display:'flex',flexDirection:'column',justifyContent:'space-between',padding:'16px', minHeight:'calc(100vh - 90px)'}}>
      <button type="button" onClick={()=>window.history.back()} style={{background:'transparent',border:'none',fontSize:22,alignSelf:'flex-start'}} aria-label="Back">
        <i className="bi bi-arrow-left"></i>
      </button>
      <div style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center'}}>
        <div style={{background:'#E5E7EB',padding:'24px',borderRadius:12,boxShadow:'0 2px 4px rgba(0,0,0,0.15)',maxWidth:360,textAlign:'center'}}>
          <div style={{fontSize:42,marginBottom:12,color:'#22C55E'}}><i className="bi bi-check-circle-fill"></i></div>
          <h2 style={{fontWeight:800,margin:'8px 0'}}>ORDER PLACED</h2>
          <div style={{color:'#374151',marginBottom:8}}>"Your order has been successfully placed and is now being processed — thank you for choosing us!"</div>
          {order && (
            <div style={{textAlign:'left',marginTop:12}}>
              <div style={{fontWeight:700}}>Order No: <span style={{fontWeight:800}}>{getOrderCode(order)}</span></div>
              <div style={{color:'#6b7280', fontSize:12, marginTop:2}}>ID: {order._id}</div>
              {order.note && <div style={{marginTop:6}}><span style={{fontWeight:700}}>Note:</span> {order.note}</div>}
              <div style={{marginTop:10, fontWeight:700}}>Items:</div>
              <ul style={{marginTop:6, paddingLeft:18}}>
                {order.items.map((i,idx)=> {
                  // Treat as bilao only if a bilao object has size or items defined
                  const bilaoData = i.bilao
                  const isBilao = bilaoData && (bilaoData.size || (Array.isArray(bilaoData.items) && bilaoData.items.length>0))
                  return (
                    <li key={idx} style={{marginBottom:6}}>
                      {isBilao ? `Bilao (${bilaoData.size||'-'})` : `${i.quantity}x ${i.name}`}
                      {isBilao && Array.isArray(bilaoData.items) && bilaoData.items.length>0 && (
                        <ul style={{marginTop:4, paddingLeft:18, color:'#374151'}}>
                          {bilaoData.items.map((bi,bidx)=> (
                            <li key={bidx} style={{listStyle:'disc'}}>{`${bi.quantity||1}x ${bi.name}`}</li>
                          ))}
                        </ul>
                      )}
                      {Array.isArray(i.addons) && i.addons.length>0 && (
                        <div style={{marginTop:4, color:'#374151', fontSize:13}}>
                          <div style={{fontWeight:600}}>Add-ons:</div>
                          <ul style={{margin:'2px 0 0', paddingLeft:'1.1rem'}}>
                            {i.addons.map((ad, aidx) => {
                              // Support both old string format and new object format with quantity
                              if (typeof ad === 'string') {
                                return (
                                  <li key={aidx}>
                                    {ad}
                                  </li>
                                )
                              }
                              const qty = ad.quantity || 1
                              const name = ad.name || ''
                              return (
                                <li key={aidx}>
                                  {qty > 1 ? `${qty}x ${name}` : name}
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              <div style={{marginTop:10}}>Status: <strong>{['Out for Delivery','Picked Up'].includes(order.status) ? 'For delivery' : order.status}</strong></div>
            </div>
          )}
          <div style={{display:'flex',gap:8,justifyContent:'center',marginTop:16}}>
            <button onClick={goTrack} style={{background:'#4B3425',color:'#fff',border:'none',padding:'10px 14px',borderRadius:12,fontWeight:700}}>Track order</button>
          </div>
        </div>
      </div>
      <div style={{display:'flex',justifyContent:'center',marginBottom:8}}>
        <button onClick={()=>{ window.location.href='/menu' }} style={{background:'#4B3425',color:'#fff',border:'none',padding:'14px 18px',borderRadius:14,fontWeight:700}}>
          Back to Home
        </button>
      </div>
      </div>
    </div>
  )
}
