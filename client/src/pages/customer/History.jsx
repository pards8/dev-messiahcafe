import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'

export default function History(){
  const [orders,setOrders]=useState([])
  useEffect(()=>{ api('/orders/me',{auth:true}).then(setOrders) },[])
  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container">
      <h2>Order History</h2>
      {orders.map(o=> (
        <div className="card" key={o._id}>
          <div>{new Date(o.createdAt).toLocaleString()} — {o.status} — ₱{o.totalPrice}</div>
          <Link to={`/track/${o._id}`} className="btn">Track</Link>
        </div>
      ))}
      </div>
    </div>
  )
}
