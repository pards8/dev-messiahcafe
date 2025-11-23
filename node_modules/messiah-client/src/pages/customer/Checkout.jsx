import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'

export default function Checkout(){
  const [address,setAddress]=useState('')
  const [orderType,setType]=useState('Delivery')
  const [gcash,setGcash]=useState({ gcashNumber:'', gcashQrUrl:'' })
  const [open,setOpen]=useState(true)
  const nav=useNavigate()
  const cart=JSON.parse(localStorage.getItem('cart')||'[]')
  const total=cart.reduce((s,i)=>s+(i.price*i.quantity),0)
  useEffect(()=>{ (async()=>{
    const pay=await api('/settings/public/payment').catch(()=>({}))
    const isOpen=await api('/settings/public/is-open')
    setOpen(isOpen.open)
    if (pay.gcashNumber) setGcash(pay)
  })() },[])
  const place=async()=>{
    if(!open){ try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Closed', body: 'Cafe is closed. Ordering is disabled.', type: 'warning' }) } catch {} ; return }
    if(orderType==='Delivery' && !address.trim()){
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Address required', body: 'Please enter your delivery address.', type: 'warning' }) } catch {}
      return
    }
    const items = cart.map(i=> ({
      productId: i.productId,
      name: i.name,
      quantity: i.quantity,
      price: i.price,
      note: i.note,
      bilao: i.bilao,
      fixedBilao: i.fixedBilao
    }))
    const order = await api('/orders',{method:'POST',auth:true,body:{items,totalPrice: total,orderType,address}})
    localStorage.removeItem('cart')
    try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Order placed', body: 'Redirecting to tracking…', type: 'success' }) } catch {}
    nav(`/track/${order._id}`)
  }
  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container">
      <h2>Checkout</h2>
      {!open && <div className="card">Closed now — ordering disabled.</div>}
      <div className="card">
        <select className="form-control" value={orderType} onChange={e=>setType(e.target.value)}>
          <option>Delivery</option><option>Pickup</option><option>Dine-in</option>
        </select>
        <input className="form-control" placeholder="Delivery address" value={address} onChange={e=>setAddress(e.target.value)} />
        <div className="row">
          <div>
            <h4>Pay via GCash</h4>
            <div>Number: {gcash.gcashNumber||'set in Settings'}</div>
            {gcash.gcashQrUrl && <img src={gcash.gcashQrUrl} alt="GCash QR" style={{maxWidth:'200px'}} />}
          </div>
        </div>
        <div>Total: ₱{total}</div>
        <button className="btn" disabled={!open} onClick={place}>Place Order</button>
      </div>
      </div>
    </div>
  )
}
