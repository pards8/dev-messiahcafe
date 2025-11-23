import React, { useEffect, useRef } from 'react'
import { getSocket } from '../lib/socket'

/**
 * Global action broadcast modal.
 * Listens for `adminAction` socket events: { user, action, resource, meta }
 * Automatically closes after 3s unless interacted with.
 */
export default function ActionBroadcastModal(){
  const [open,setOpen] = React.useState(false)
  const [payload,setPayload] = React.useState(null)
  const timerRef = useRef(null)

  useEffect(()=>{
    const s = getSocket()
    const handler = (data)=>{
      try{
        setPayload(data)
        setOpen(true)
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(()=> setOpen(false), 3000)
      }catch{/* ignore */}
    }
    s.on('adminAction', handler)
    return ()=>{ s.off('adminAction', handler); if (timerRef.current) clearTimeout(timerRef.current) }
  },[])

  if (!open || !payload) return null
  const { user, action, resource, meta } = payload
  return (
    <div className="abm-overlay" onClick={()=> setOpen(false)} role="dialog" aria-modal="true" aria-label="Admin action notification">
      <div className="abm-dialog" onClick={e=> e.stopPropagation()}>
        <div className="abm-head">
          <strong>Admin Update</strong>
          <button className="abm-close" aria-label="Close" onClick={()=> setOpen(false)}>×</button>
        </div>
        <div className="abm-body">
          <div className="abm-line"><span className="abm-action">{action}</span> <span className="abm-resource">{resource}</span></div>
          {meta && <div className="abm-meta">{meta}</div>}
          {user && <div className="abm-user">By: {user}</div>}
        </div>
      </div>
    </div>
  )
}
