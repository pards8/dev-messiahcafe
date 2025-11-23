import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'

export default function AddBilaoSetModal({ open, onClose, onSaved }){
  const [name,setName]=useState('')
  const [size,setSize]=useState('Small')
  const [items,setItems]=useState([])
  const [picked,setPicked]=useState([]) // [{itemId, name, price, quantity}]
  const [search,setSearch]=useState('')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [config,setConfig]=useState(null) // { sizes: { Small:{maxItems}, ... } }
  const submittingRef = useRef(false)

  useEffect(()=>{
    if (!open) return
    // Reset form state every time the modal opens so previous selections aren't pre-checked
    setName('')
    setSize('Small')
    setPicked([])
    setSearch('')
    setError('')
    ;(async()=>{
      try{
        const bilaoItems = await api('/bilao-items',{auth:true})
        setItems(bilaoItems||[])
        const cfg = await api('/bilao-config')
        setConfig(cfg||null)
      }catch(e){ setError(e.message||'Failed to load bilao items') }
    })()
  },[open])

  const filtered = useMemo(()=>{
    const q = search.trim().toLowerCase()
    let list = items
    if (q) list = list.filter(i=> (i.name||'').toLowerCase().includes(q) || (i.description||'').toLowerCase().includes(q))
    return list
  },[items,search])

  if (!open) return null

  const addPick = (it)=>{
    setPicked(prev => {
      const exists = prev.some(p => p.itemId === it._id)
      if (exists){
        if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Duplicate item', body: `${it.name} is already in this set.`, type: 'warning' })
        return prev
      }
      // enforce capacity here as well
      if (maxItemsForSize != null && prev.length >= maxItemsForSize){
        if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Capacity reached', body: `Too many items for ${size}. Max is ${maxItemsForSize}.`, type: 'warning' })
        return prev
      }
      return [...prev, { itemId: it._id, name: it.name, price: it.price, quantity: 1 }]
    })
  }
  const removePick = (it)=>{
    setPicked(prev => {
      const idx = prev.findIndex(p => p.itemId === it._id)
      if (idx < 0) return prev
      const next=[...prev]; next.splice(idx,1); return next
    })
  }
  // enforce capacity: only unique items count toward capacity; quantity not adjustable per request
  const maxItemsForSize = (config?.sizes?.[size]?.maxItems) || null
  const atCapacity = maxItemsForSize != null ? picked.length >= maxItemsForSize : false

  const submit = async (e)=>{
    e.preventDefault()
    if (submittingRef.current) return
    if (!name.trim()) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Name required', body: 'Please enter a set name.', type: 'warning' })
      return
    }
    if (!picked.length) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'No items selected', body: 'Pick at least one item for the set.', type: 'warning' })
      return
    }
    if (maxItemsForSize != null && picked.length > maxItemsForSize){
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Capacity reached', body: `Too many items for ${size}. Max is ${maxItemsForSize}.`, type: 'warning' })
      return
    }
    submittingRef.current = true
    setSaving(true); setError('')
    try{
      // Compute subtotal and apply size multiplier (with sane fallbacks)
      const subtotal = picked.reduce((s,p)=> s + (Number(p.price||0) * Number(p.quantity||1)), 0)
      const fallbackMult = (size==='Small'?1 : (size==='Medium'?1.15:1.3))
      const rawMult = config?.sizes?.[size]?.multiplier
      const mult = (rawMult==null || (size!=='Small' && Number(rawMult)===1)) ? fallbackMult : Number(rawMult)
      const total = subtotal * mult
      const payload = {
        name: name.trim(), size,
        items: picked.map(p=> ({ itemId: p.itemId, quantity: p.quantity })),
        price: total
      }
      await api('/bilao-sets',{ method:'POST', auth:true, body: payload })
      onSaved?.()
      onClose?.()
    }catch(e){
      const msg = e.message || 'Failed to save set'
      setError(msg)
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Save failed', body: msg, type: /exists|duplicate|already/i.test(String(msg)) ? 'warning' : 'danger' })
    }
    finally{ setSaving(false); submittingRef.current = false }
  }

  return (
  <div className="modal-overlay" onMouseDown={(e)=>{ if(!saving && e.target.classList.contains('modal-overlay')) onClose?.() }}>
      <div className="modal modal-centered modal-lg modal-brand" role="dialog" aria-modal="true">
        <div className="modal-header brand">
          <div className="modal-title">Add Bilao Set</div>
          <button className="modal-close" onClick={()=> { if(!saving){ onClose?.() } }} aria-label="Close">×</button>
        </div>
        <form className="modal-body" onSubmit={submit}>
          <div className="form-row">
            <label style={{fontSize:12,fontWeight:600}}>Set Name</label>
            <input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g., Party Favorite"/>
          </div>
          <div className="form-row inline">
            <div className="form-row" style={{gap:4}}>
              <label style={{fontSize:12,fontWeight:600}}>Size</label>
              <select value={size} onChange={e=>setSize(e.target.value)}>
                <option>Small</option>
                <option>Medium</option>
                <option>Large</option>
              </select>
            </div>
            {config && (
              <div className="form-row" style={{gap:4, minWidth:220}}>
                <label style={{fontSize:12,fontWeight:600}}>Capacity</label>
                <div style={{fontSize:12,color:'#374151'}}>
                  {maxItemsForSize != null ? `${picked.length}/${maxItemsForSize} items selected` : '—'}
                </div>
              </div>
            )}
            <div className="form-row" style={{gap:4}}>
              <label style={{fontSize:12,fontWeight:600}}>Search bilao items</label>
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search bilao items..." />
            </div>
          </div>
          <div className="form-row">
            <label style={{fontSize:12,fontWeight:600}}>Items</label>
            <div className="list-grid scroll-area" style={{maxHeight:'46vh', overflow:'auto', display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))', gap:8}}>
              {filtered.map(it => {
                const active = picked.some(p => p.itemId===it._id)
                return (
                  <div key={it._id} className="card" style={{padding:10, display:'flex', gap:8, alignItems:'center'}}>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:800}}>{it.name}</div>
                      <div style={{color:'#6b7280'}}>₱{Number(it.price||0).toFixed(0)}</div>
                    </div>
                    {!active ? (
                      <button type="button" className="btn-secondary" disabled={atCapacity} title={atCapacity? 'Reached capacity for selected size' : ''} onClick={()=> addPick(it)}>Add</button>
                    ) : (
                      <button type="button" className="btn-danger" onClick={()=> removePick(it)}>Remove</button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
          {/* Computed price preview */}
          <div className="form-row" style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            {(() => {
              const subtotal = picked.reduce((s,p)=> s + (Number(p.price||0) * Number(p.quantity||1)), 0)
              const fallbackMult = (size==='Small'?1 : (size==='Medium'?1.15:1.3))
              const rawMult = config?.sizes?.[size]?.multiplier
              const mult = (rawMult==null || (size!=='Small' && Number(rawMult)===1)) ? fallbackMult : Number(rawMult)
              const total = subtotal * mult
              return (
                <div style={{fontSize:14,color:'#111827'}}>
                  <strong>Total:</strong> ₱{total.toFixed(2)} <span style={{color:'#6b7280'}}>({subtotal.toFixed(2)} × {mult.toFixed(2)})</span>
                </div>
              )
            })()}
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" disabled={saving} onClick={()=> !saving && onClose?.()}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Set'}</button>
          </div>
          {error && <div className="error-text" role="alert" style={{marginTop: -4}}>{error}</div>}
        </form>
      </div>
    </div>
  )
}
