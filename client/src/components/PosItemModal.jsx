import React, { useEffect, useMemo, useState } from 'react'
import { api, assetUrl } from '../lib/api'

// Modal used by Cashier POS to add a single menu item with qty, add-ons and note
export default function PosItemModal({ open, item, onClose, onAdd }){
  const [qty, setQty] = useState(1)
  const [note, setNote] = useState('')
  const [addons, setAddons] = useState([]) // available list [{name, price}]
  const [selected, setSelected] = useState(new Set()) // names
  const [loading, setLoading] = useState(false)

  useEffect(()=>{
    if (open && item){
      setQty(1)
      setNote('')
      setSelected(new Set())
      loadAddons(item.category)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?._id])

  async function loadAddons(category){
    setLoading(true)
    try{
      const [globalRes, catRes] = await Promise.all([
        api('/addons/public').catch(()=>({items:[]})),
        api(`/addons/public/${encodeURIComponent(category||'')}`).catch(()=>({items:[]}))
      ])
      const seen = new Set()
      const merged = []
      const push = (arr)=>{
        for(const a of (arr?.items||[])){
          const key = String(a?.name||'').trim().toLowerCase()
          if (!key || seen.has(key)) continue
          seen.add(key)
          merged.push({ name: String(a.name).trim(), price: Number(a.price||0) })
        }
      }
      push(globalRes); push(catRes)
      setAddons(merged)
    } finally { setLoading(false) }
  }

  const unitAddonsTotal = useMemo(()=>{
    if (!addons?.length || !selected.size) return 0
    const map = new Map(addons.map(a=>[a.name.toLowerCase(), Number(a.price||0)]))
    let sum = 0
    selected.forEach(n=>{ sum += map.get(String(n).toLowerCase()) || 0 })
    return sum
  }, [addons, selected])

  const lineTotal = useMemo(()=> (Number(item?.price||0) + unitAddonsTotal) * qty, [item?.price, unitAddonsTotal, qty])

  if (!open || !item) return null

  const toggleAddon = (name)=>{
    const s = new Set(selected)
    if (s.has(name)) s.delete(name); else s.add(name)
    setSelected(s)
  }

  const confirm = ()=>{
    const line = {
      productId: item._id,
      name: item.name,
      quantity: qty,
      price: Number(item.price||0),
      note: note?.trim() || undefined,
      addons: Array.from(selected),
      unitAddonsTotal,
      lineTotal
    }
    onAdd?.(line)
  }

  return (
    <div className="modal-overlay" onMouseDown={(e)=>{ if(e.target.classList.contains('modal-overlay')) onClose?.() }}>
      <div className="modal modal-centered modal-sm modal-brand" role="dialog" aria-modal="true" onMouseDown={(e)=> e.stopPropagation()}>
        <div className="modal-header brand">
          <div className="modal-title" style={{display:'flex',alignItems:'center',gap:10}}>
            {item.imageUrl ? (
              <img src={assetUrl(item.imageUrl)} alt="" style={{width:36,height:36,borderRadius:6,objectFit:'cover'}} />
            ) : (
              <div style={{width:36,height:36,borderRadius:6,background:'#f3f4f6',display:'grid',placeItems:'center',color:'#9ca3af'}}>🍽</div>
            )}
            <div>
              <div style={{fontWeight:800}}>{item.name}</div>
              <div className="small text-muted" style={{marginTop:2}}>₱{Number(item.price||0).toFixed(2)}</div>
            </div>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="modal-body" style={{paddingTop:10, paddingBottom:12}}>
          {/* Qty */}
          <div className="form-row posim-section" style={{gap:6}}>
            <label style={{fontSize:12,fontWeight:600}}>Qty</label>
            <div className="btn-group posim-qty" role="group" aria-label="Quantity" style={{display:'inline-flex',alignItems:'center',gap:8}}>
              <button type="button" className="btn btn-light btn-sm btn-raised" onClick={()=> setQty(q=> Math.max(1, q-1))}>−</button>
              <div style={{minWidth:28,textAlign:'center',fontWeight:700}}>{qty}</div>
              <button type="button" className="btn btn-light btn-sm btn-raised" onClick={()=> setQty(q=> q+1)}>＋</button>
            </div>
          </div>

          {/* Add-ons */}
          {addons.length>0 && (
            <div className="form-row posim-section" style={{gap:6}}>
              <label style={{fontSize:12,fontWeight:600}}>Add-ons</label>
              <div className="posim-chip-row">
                {addons.map(a=>{
                  const active = selected.has(a.name)
                  return (
                    <button key={a.name} type="button" className={`pos-chip ${active?'active':''}`} onClick={()=> toggleAddon(a.name)}>
                      <span>{a.name}</span>
                      {Number(a.price||0) !== 0 && (
                        <span style={{marginLeft:8,opacity:.9}}>+ ₱{Number(a.price||0).toFixed(2)}</span>
                      )}
                    </button>
                  )
                })}
                {loading && <div className="text-muted small">Loading add-ons…</div>}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="form-row">
            <label style={{fontSize:12,fontWeight:600}}>Notes</label>
            <input placeholder="Add some notes" value={note} onChange={(e)=> setNote(e.target.value)} />
          </div>

          {/* Total */}
          <div className="d-flex justify-content-between align-items-center" style={{marginTop:8, paddingTop:8, borderTop:'1px solid #eee'}}>
            <div className="small text-muted">Total</div>
            <div style={{fontWeight:800}}>₱{lineTotal.toFixed(2)}</div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary btn-sm btn-raised" onClick={onClose}>Cancel</button>
            <button type="button" className="btn-primary btn-sm btn-raised" onClick={confirm}>Add</button>
          </div>
        </div>
      </div>
    </div>
  )
}
