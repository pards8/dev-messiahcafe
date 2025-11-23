import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../lib/api'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'

export default function Feedback(){
  const { orderId } = useParams();
  const [stars,setStars]=useState(5); const [msg,setMsg]=useState('')
  const submit=async()=>{
    try{ await api('/feedbacks',{method:'POST',auth:true,body:{orderId,stars}}); setMsg('Thanks for your feedback!') }
    catch(e){ setMsg(e.message) }
  }
  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container">
        <h2>Rate your order</h2>
        <div className="card">
        <input type="range" min="1" max="5" value={stars} onChange={e=>setStars(Number(e.target.value))} />
        <div>{'★'.repeat(stars)}{'☆'.repeat(5-stars)}</div>
        <button className="btn" onClick={submit}>Submit</button>
        <div>{msg}</div>
        </div>
      </div>
    </div>
  )
}
