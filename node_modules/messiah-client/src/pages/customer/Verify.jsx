import { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
// Topbar/drawer intentionally omitted on auth pages for a focused experience

export default function Verify(){
  const [params]=useSearchParams(); const [msg,setMsg]=useState('Verifying…'); const nav=useNavigate()
  useEffect(()=>{ (async()=>{
    try{ await api(`/auth/verify?token=${params.get('token')}`); setMsg('Verified! You can now login.'); setTimeout(()=>nav('/login'),1500) }
    catch(e){ setMsg(e.message) }
  })() },[])
  return <div className="container"><div className="card">{msg}</div></div>
}
