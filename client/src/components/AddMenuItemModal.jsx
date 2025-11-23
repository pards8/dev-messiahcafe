import React, { useEffect, useState, useRef } from 'react'
import { assetUrl } from '../lib/api'

const UI_CATEGORIES = ['Chaopan','Snacks','Platter','Sandwich']
const API_CATEGORY_MAP = { Snacks:'Snack', Sandwich:'Sandwiches' }
const DB_TO_UI_MAP = { Snack:'Snacks', Sandwiches:'Sandwich' }

export default function AddMenuItemModal({ open, onClose, onSave, initialData, defaultCategory }) {
  const [form,setForm]=useState({ name:'', description:'', price:'', category:'Chaopan' })
  const [file,setFile]=useState(null)
  const [preview,setPreview]=useState('')
  const [saving,setSaving]=useState(false)
  const [errMsg, setErrMsg] = useState('')
  const fileInputRef = useRef(null)

  useEffect(()=>{
    if (open) {
      setErrMsg('')
      if (initialData) {
        const uiCat = DB_TO_UI_MAP[initialData.category] || initialData.category || 'Chaopan'
        setForm({
          name: initialData.name || '',
          description: initialData.description || '',
          price: String(initialData.price ?? ''),
          category: uiCat
        })
        setFile(null)
        setPreview(initialData.imageUrl ? assetUrl(initialData.imageUrl) : '')
        if (fileInputRef.current) fileInputRef.current.value=''
      } else {
        // If creating a new item, preselect the category from parent (if provided)
        const fallback = 'Chaopan'
        const uiCat = (defaultCategory && UI_CATEGORIES.includes(defaultCategory)) ? defaultCategory : fallback
        setForm({ name:'', description:'', price:'', category: uiCat })
        setFile(null)
        setPreview('')
        if (fileInputRef.current) fileInputRef.current.value=''
      }
    }
  }, [open, initialData, defaultCategory])

  if(!open) return null

  const submit= async (e)=>{
    e.preventDefault()
    setErrMsg('')
    if(!form.name.trim()) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Name required', body: 'Please enter a menu item name.', type: 'warning' })
      return
    }
    const priceNum = Number(form.price)
    if(Number.isNaN(priceNum) || priceNum < 0) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Invalid price', body: 'Enter a non-negative price.', type: 'warning' })
      return
    }
    if (file && file.size > 2 * 1024 * 1024) {
      setErrMsg('Image is too large. Max 2MB.')
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Image too large', body: 'Maximum size is 2MB.', type: 'warning' })
      return
    }
    const category = API_CATEGORY_MAP[form.category] || form.category
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('name', form.name.trim())
      fd.append('description', form.description || '')
      fd.append('price', priceNum)
      fd.append('category', category)
      if (file) fd.append('image', file)
  await onSave(fd, { mode: initialData ? 'edit' : 'create', id: initialData?._id })
      setForm({ name:'', description:'', price:'', category:'Chaopan' })
      setFile(null); setPreview('')
      if(fileInputRef.current) fileInputRef.current.value=''
    } catch (err) {
      const msg = String(err?.message||'')
      if (/already exists/i.test(msg)) setErrMsg('Item name already exists. Please use a unique name.')
      else setErrMsg(msg || 'Failed to add item')
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Save failed', body: msg || 'Failed to add item', type: /exists|duplicate/i.test(msg) ? 'warning' : 'danger' })
    } finally { setSaving(false) }
  }

  return (
    <div className="modal-overlay" onMouseDown={(e)=>{ if(e.target.classList.contains('modal-overlay')) onClose() }}>
      <div className="modal modal-centered modal-lg modal-brand" role="dialog" aria-modal="true">
        <div className="modal-header brand">
          <div className="modal-title">Add Menu Item</div>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <form className="modal-body" onSubmit={submit}>
          <div className="form-row">
            <label style={{fontSize:12,fontWeight:600}}>Name</label>
            <input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required />
          </div>
          <div className="form-row">
            <label style={{fontSize:12,fontWeight:600}}>Description</label>
            <textarea rows={2} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} />
          </div>
          <div className="form-row inline">
            <div className="form-row" style={{gap:4}}>
              <label style={{fontSize:12,fontWeight:600}}>Price (₱)</label>
              <input type="number" min="0" step="0.01" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} required />
            </div>
            <div className="form-row" style={{gap:4}}>
              <label style={{fontSize:12,fontWeight:600}}>Category</label>
              <select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>
                {UI_CATEGORIES.map(c=> <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row" style={{gap:6}}>
            <label style={{fontSize:12,fontWeight:600}}>Image</label>
            <div
              className={`upload-dropzone ${preview ? 'has-image' : ''}`}
              onDragOver={(e)=>{ e.preventDefault(); e.currentTarget.classList.add('dragover') }}
              onDragLeave={(e)=>{ e.preventDefault(); e.currentTarget.classList.remove('dragover') }}
              onDrop={(e)=>{
                e.preventDefault(); e.currentTarget.classList.remove('dragover')
                const f = e.dataTransfer?.files?.[0]; if (!f) return;
                setFile(f); setPreview(URL.createObjectURL(f)); if(fileInputRef.current) fileInputRef.current.value=''
              }}
              onClick={()=> fileInputRef.current?.click()}
              role="button"
              title="Click or drag an image here"
            >
              {preview ? (
                <img src={preview} alt="preview" />
              ) : (
                <div className="dz-hint">
                  <span className="icon">📷</span>
                  Click to choose or drag image here
                </div>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>{
              const f = e.target.files && e.target.files[0];
              setFile(f||null)
              if (f) {
                const url = URL.createObjectURL(f)
                setPreview(url)
              } else setPreview('')
            }} />
            {preview && (
              <div style={{display:'flex',alignItems:'center',gap:10, marginTop:6}}>
                <button type="button" className="btn-secondary" onClick={()=>{ setFile(null); setPreview(''); if(fileInputRef.current) fileInputRef.current.value=''; }}>Remove</button>
              </div>
            )}
            <small style={{fontSize:11,color:'#555'}}>Max 2MB. JPG/PNG.</small>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : (initialData ? 'Save Changes' : 'Save Item')}</button>
          </div>
          {errMsg && <div className="error-text" role="alert" style={{marginTop: -4}}>{errMsg}</div>}
        </form>
      </div>
    </div>
  )
}
