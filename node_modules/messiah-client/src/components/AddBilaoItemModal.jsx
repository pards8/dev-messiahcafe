import React, { useEffect, useRef, useState } from 'react'

export default function AddBilaoItemModal({ open, onClose, onSave, initialData }){
  const [form,setForm]=useState({ name:'', description:'' })
  const [saving,setSaving]=useState(false)
  const [errMsg, setErrMsg] = useState('')
  const submittingRef = useRef(false)

  useEffect(()=>{
    if (open) {
      setErrMsg('')
      if (initialData) {
        setForm({
          name: initialData.name || '',
          description: initialData.description || ''
        })
      } else {
        setForm({ name:'', description:'' })
      }
    }
  }, [open, initialData])

  if(!open) return null

  const submit= async (e)=>{
    e.preventDefault()
    setErrMsg('')
    if (submittingRef.current) return
    if(!form.name.trim()) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Name required', body: 'Please enter an item name.', type: 'warning' })
      return
    }
    setSaving(true); submittingRef.current = true
    try {
      const fd = new FormData()
      fd.append('name', form.name.trim())
      fd.append('description', form.description || '')
      await onSave(fd, { mode: initialData ? 'edit' : 'create', id: initialData?._id })
      setForm({ name:'', description:'' })
    } catch (err) {
      const msg = err?.message || 'Failed to save item'
      setErrMsg(msg)
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Save failed', body: msg, type: /exists|duplicate/i.test(String(msg)) ? 'warning' : 'danger' })
    } finally { setSaving(false); submittingRef.current = false }
  }

  return (
    <div className="modal-overlay" onMouseDown={(e)=>{ if(!saving && e.target.classList.contains('modal-overlay')) onClose() }}>
      <div className="modal modal-centered modal-sm modal-brand" role="dialog" aria-modal="true" style={{maxWidth:'420px'}}>
        <div className="modal-header brand" style={{padding:'12px 16px'}}>
          <div className="modal-title" style={{fontSize:16}}>{initialData ? 'Edit Bilao Item' : 'Add Bilao Item'}</div>
          <button className="modal-close" onClick={()=> !saving && onClose()} aria-label="Close">×</button>
        </div>
        <form className="modal-body" onSubmit={submit} style={{padding:'16px'}}>
          <div className="form-row" style={{marginBottom:12}}>
            <label style={{fontSize:12,fontWeight:600, marginBottom:6}}>Name</label>
            <input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required style={{padding:'8px 12px', fontSize:14}} />
          </div>
          <div className="form-row" style={{marginBottom:16}}>
            <label style={{fontSize:12,fontWeight:600, marginBottom:6}}>Description</label>
            <textarea rows={2} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} style={{padding:'8px 12px', fontSize:14, resize:'vertical'}} />
          </div>
          <div className="modal-actions" style={{marginTop:16, paddingTop:16, borderTop:'1px solid #e5e7eb'}}>
            <button type="button" className="btn-secondary" disabled={saving} onClick={onClose} style={{padding:'8px 16px', fontSize:13}}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving} style={{padding:'8px 16px', fontSize:13}}>{saving ? 'Saving...' : (initialData ? 'Save Changes' : 'Save Item')}</button>
          </div>
          {errMsg && <div className="error-text" role="alert" style={{marginTop: 8, fontSize:12}}>{errMsg}</div>}
        </form>
      </div>
    </div>
  )
}
