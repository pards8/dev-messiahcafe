import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'

export default function EditBilaoSetModal({ open, onClose, onSaved, initialData }){
  const [name,setName]=useState('')
  const [size,setSize]=useState('Small')
  const [items,setItems]=useState([]) // all bilao items
  const [picked,setPicked]=useState([]) // [{itemId, name, price, quantity}]
  const [search,setSearch]=useState('')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [config,setConfig]=useState(null)
  const submittingRef = useRef(false)

  useEffect(()=>{
    if (!open) return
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

  useEffect(()=>{
    if (!open) return
    if (initialData){
      setName(initialData.name || '')
      setSize(initialData.size || 'Small')
      const mapped = (initialData.items||[]).map(it => ({
        itemId: it.itemId?._id || it.itemId,
        name: it.itemId?.name || '',
        price: it.itemId?.price || 0,
        quantity: it.quantity || 1
      }))
      setPicked(mapped)
    } else {
      setName(''); setSize('Small'); setPicked([])
    }
  },[open, initialData])

  const filtered = useMemo(()=>{
    const q = search.trim().toLowerCase()
    let list = items
    if (q) list = list.filter(i=> (i.name||'').toLowerCase().includes(q) || (i.description||'').toLowerCase().includes(q))
    return list
  },[items,search])

  if (!open) return null

  const togglePick = (it)=>{
    setPicked(prev => {
      const idx = prev.findIndex(p => p.itemId === it._id)
      if (idx >= 0){
        const next=[...prev]; next.splice(idx,1); return next
      }
      return [...prev, { itemId: it._id, name: it.name, price: it.price, quantity: 1 }]
    })
  }
  const maxItemsForSize = (config?.sizes?.[size]?.maxItems) || null
  const atCapacity = maxItemsForSize != null ? picked.length >= maxItemsForSize : false

  const submit = async (e)=>{
    e.preventDefault()
    if (submittingRef.current) return
    if (!name.trim()) {
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Validation', body: 'Name is required', type: 'warning' }) } catch {}
      return
    }
    if (!picked.length){
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Validation', body: 'Pick at least one item for the set', type: 'warning' }) } catch {}
      return
    }
    setSaving(true); setError('')
    submittingRef.current = true
    try{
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
      await api(`/bilao-sets/${initialData._id}`,{ method:'PUT', auth:true, body: payload })
      try { if (typeof window !== 'undefined' && window.__APP_TOAST) window.__APP_TOAST({ title: 'Saved', body: 'Bilao set updated', type: 'success' }) } catch {}
      onSaved?.()
      onClose?.()
    }catch(e){ setError(e.message||'Failed to save set') }
    finally{ setSaving(false); submittingRef.current = false }
  }

  return (
  <div className="modal-overlay" onMouseDown={(e)=>{ if(!saving && e.target.classList.contains('modal-overlay')) onClose?.() }}>
      <div className="modal modal-centered modal-lg modal-brand" role="dialog" aria-modal="true">
        <div className="modal-header brand">
          <div className="modal-title">Edit Bilao Set</div>
          <button className="modal-close" onClick={()=> !saving && onClose?.()} aria-label="Close">×</button>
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
            <label style={{fontSize:12,fontWeight:600}}>Items in set</label>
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
                      <button type="button" className="btn-secondary" disabled={atCapacity} title={atCapacity? 'Reached capacity for selected size' : ''} onClick={()=> togglePick(it)}>Add</button>
                    ) : (
                      <button type="button" className="btn-danger" onClick={()=> togglePick(it)}>Remove</button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
          </div>
          {error && <div className="error-text" role="alert" style={{marginTop: -4}}>{error}</div>}
        </form>
      </div>
    </div>
  )
}
