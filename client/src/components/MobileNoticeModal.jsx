import React, { useEffect } from 'react'

export default function MobileNoticeModal({ open, title='Saved', body='Your changes have been updated.', onClose, autoCloseMs=2000 }){
  useEffect(()=>{
    if (!open) return
    const t = setTimeout(()=> onClose?.(), autoCloseMs)
    return ()=> clearTimeout(t)
  },[open, autoCloseMs, onClose])
  if (!open) return null
  return (
    <div className="mnm-overlay" onClick={()=> onClose?.()} role="dialog" aria-modal="true" aria-label={title}>
      <div className="mnm-panel" onClick={e=> e.stopPropagation()}>
        <div className="mnm-title">{title}</div>
        {body && <div className="mnm-body">{body}</div>}
      </div>
    </div>
  )
}
