import React, { useEffect } from 'react'

export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmText = 'Delete',
  cancelText = 'Cancel',
  type = 'danger', // 'danger' | 'primary' | 'secondary' | 'warning'
  onConfirm,
  onCancel,
  disabled = false,
  size = 'sm', // 'sm' | 'md' | 'lg'
  highlight, // string or ReactNode to emphasize (e.g., item name)
  square = true,
  children,
  compact = false, // new: mobile-friendly compact mode
  confirmIcon, // optional icon class for confirm button (e.g., "bi bi-exclamation-triangle")
  cancelIcon,  // optional icon class for cancel button
}){
  useEffect(()=>{
    if (!open) return
    const onKey = (e)=>{
      if (e.key === 'Escape') onCancel?.()
    }
    window.addEventListener('keydown', onKey)
    return ()=> window.removeEventListener('keydown', onKey)
  },[open])
  if (!open) return null
  const btnClass = type === 'danger' ? 'btn-danger' : (type === 'primary' ? 'btn-primary' : (type === 'warning' ? 'btn-warning' : 'btn-secondary'))
  return (
    <div className="modal-overlay" onMouseDown={(e)=>{ if(e.target.classList.contains('modal-overlay')) onCancel?.() }}>
  <div className={`modal modal-centered ${size==='sm' ? 'modal-sm' : (size==='lg' ? 'modal-lg' : '')} ${square ? 'modal-square' : ''} ${compact ? 'modal-compact' : ''}`} role="dialog" aria-modal="true" aria-labelledby="conf-title">
        <div className="modal-header">
          <div className="modal-title" id="conf-title">{title}</div>
          <button className="modal-close" onClick={()=> onCancel?.()} aria-label="Close">×</button>
        </div>
        <div className="modal-body">
          <div style={{color:'#374151'}}>{message}</div>
          {highlight ? (
            <div className="confirm-box" role="note" aria-live="polite">
              <div className="confirm-label">You are deleting</div>
              <div className="confirm-name">{highlight}</div>
            </div>
          ) : null}
          {children ? (
            <div style={{marginTop:12}}>
              {children}
            </div>
          ) : null}
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={()=> onCancel?.()} disabled={disabled}>
            {cancelIcon && <i className={`${cancelIcon} me-1`}></i>}
            {cancelText}
          </button>
          <button className={`btn ${btnClass}`} onClick={()=> onConfirm?.()} disabled={disabled}>
            {confirmIcon && <i className={`${confirmIcon} me-1`}></i>}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
