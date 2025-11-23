import { useEffect, useState } from 'react'

export default function HeaderClock(){
  const [now, setNow] = useState(new Date())
  useEffect(()=>{
    const id = setInterval(()=>setNow(new Date()), 1000)
    return ()=>clearInterval(id)
  },[])
  const dateStr = now.toLocaleDateString(undefined, { weekday:'long', year:'numeric', month:'long', day:'numeric' })
  const timeStr = now.toLocaleTimeString(undefined, { hour12:true, hour:'2-digit', minute:'2-digit', second:'2-digit' })
  return (
    <div className="header-clock">
      <span className="hc-date"><i className="bi bi-calendar-event hc-icon" aria-hidden="true"></i>{dateStr}</span>
      <span className="hc-time"><i className="bi bi-clock hc-icon time" aria-hidden="true"></i>{timeStr}</span>
    </div>
  )
}
