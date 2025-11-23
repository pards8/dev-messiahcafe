import { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import MenuCard from '../../components/MenuCard.jsx'
import { joinAdminRoom, getSocket } from '../../lib/socket'
import AddMenuItemModal from '../../components/AddMenuItemModal.jsx'
import AddAddonModal from '../../components/AddAddonModal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'

// Removed 'Bilao' from menu management category tabs (Bilao managed on its own page)
const UI_CATEGORIES = ['All Items','Chaopan','Snacks','Platter','Sandwich','Add-ons']
const API_CATEGORY_MAP = {
  Snacks: 'Snack',
  Sandwich: 'Sandwiches'
}

export default function ManageMenu(){
  const [items,setItems]=useState([])
  const [activeCat,setActiveCat]=useState('All Items')
  const [search,setSearch]=useState('')
  const [showAdd,setShowAdd]=useState(false)
  const [editingItem, setEditingItem] = useState(null)
  // Add-on management category scope ("Global" or a specific UI category)
  const ADDON_SCOPES = ['Global','Chaopan','Snacks','Platter','Sandwich']
  const [addonCat,setAddonCat]=useState('Global')
  const [addonItems,setAddonItems]=useState([])
  const [addonLoading,setAddonLoading]=useState(false)
  const [showAddonModal,setShowAddonModal]=useState(false)
  const [editingAddon,setEditingAddon]=useState(null)
  const [toasts, setToasts] = useState([])
  const [recentlyRemoved, setRecentlyRemoved] = useState(null)
  const [saveTimer, setSaveTimer] = useState(null)
  const [confirmState, setConfirmState] = useState({ open: false })

  const load=async()=> setItems(await api('/menu',{auth:true}))

  useEffect(()=>{ load(); joinAdminRoom(); const s=getSocket(); s.on('menuUpdated',load); return ()=>{ s.off('menuUpdated',load) } },[])

  const loadAddons = async (cat)=>{
    setAddonLoading(true)
    try {
      if (cat === 'Global') {
        const res = await api('/addons/global', { auth:true })
        // Scope flag for UI logic
        const items = (res.items||[]).map(it=> ({ ...it, scope: 'global' }))
        setAddonItems(items)
      } else {
        const apiCat = API_CATEGORY_MAP[cat] || cat
        const [catRes, globalRes] = await Promise.all([
          api(`/addons/${encodeURIComponent(apiCat)}`, { auth:true }),
          api('/addons/global', { auth:true })
        ])
        const globalItems = (globalRes.items||[]).map(it=> ({ ...it, scope:'global' }))
        const catItems = (catRes.items||[]).map(it=> ({ ...it, scope:'category' }))
        // Merge: global items first then category-specific
        setAddonItems([...globalItems, ...catItems])
      }
    } catch {
      setAddonItems([])
    } finally {
      setAddonLoading(false)
    }
  }
  const pushToast = (title, body, type='success', actions) => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev, { id, title, body, type, actions }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500)
  }
  useEffect(()=>{ if(activeCat==='Add-ons') loadAddons(addonCat) },[addonCat, activeCat])
  // When switching between category tabs, sync the add-ons category if a real category is selected
  // When entering Add-ons tab set scope to Global if not valid
  useEffect(()=>{
    if(activeCat === 'Add-ons' && !ADDON_SCOPES.includes(addonCat)){
      setAddonCat('Global')
    }
  },[activeCat])

  const filtered = useMemo(()=>{
    let list = items
    // Always exclude Bilao from Manage Menu; managed separately
    list = list.filter(i => ((i.categoryId?.name || i.category || '').toLowerCase()) !== 'bilao')
    if (activeCat !== 'All Items'){
      const apiCat = API_CATEGORY_MAP[activeCat] || activeCat
      list = list.filter(i=> i.category === apiCat)
    }
    if (search.trim()){
      const q = search.toLowerCase()
      list = list.filter(i=> (i.name||'').toLowerCase().includes(q) || (i.description||'').toLowerCase().includes(q))
    }
    return list
  },[items,activeCat,search])

  // Debounced auto-save for add-ons changes
  useEffect(()=>{
    if (activeCat !== 'Add-ons') return
    if (saveTimer) clearTimeout(saveTimer)
    const t = setTimeout(async ()=>{
      try {
        if (addonCat === 'Global') {
          await api('/addons/global', { method:'PUT', auth:true, body:{ items: addonItems.map(({name,price,active})=>({name,price,active})) } })
        } else {
          const apiCat = API_CATEGORY_MAP[addonCat] || addonCat
          // Only persist category-scoped items when saving category
            const catOnly = addonItems.filter(i=> i.scope==='category').map(({name,price,active})=>({name,price,active}))
          await api(`/addons/${encodeURIComponent(apiCat)}`, { method:'PUT', auth:true, body:{ items: catOnly } })
        }
      } catch(e){ console.error('Auto-save add-ons failed', e) }
    }, 600)
    setSaveTimer(t)
    return ()=> clearTimeout(t)
  },[addonItems, addonCat, activeCat])

  const toggleAvailability = async (item) => {
    await api(`/menu/${item._id}`, { method:'PUT', auth:true, body: { availability: !item.availability } })
    await load()
  }

  const editItem = async (item) => {
    setEditingItem(item)
    setShowAdd(true)
  }

  const deleteItem = async (item) => {
    setConfirmState({
      open: true,
      title: 'Delete menu item',
      message: `This will permanently delete "${item.name}". This action cannot be undone.`,
      highlight: item?.name || '',
      onConfirm: async ()=>{
        setConfirmState(s=> ({...s, open:false}))
        await api(`/menu/${item._id}`, { method:'DELETE', auth:true })
        await load()
        if (window.__APP_TOAST) window.__APP_TOAST({ title:'Deleted', body:`${item.name} was deleted`, type:'warning' })
        try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Deleted', resource:'Menu Item', meta:item.name }) } catch {}
      },
      onCancel: ()=> setConfirmState(s=> ({...s, open:false}))
    })
  }

  return (
    <div>
      <h2 style={{fontWeight:800, marginBottom:8}}>Menu Management</h2>
      <div className="page-subtext">Manage your menu items, categories, and global add-ons.</div>
      <div className="menu-toolbar">
        <input className="search-input" placeholder="Search menu items..." value={search} onChange={(e)=>setSearch(e.target.value)} />
        <button className="add-btn" onClick={()=>setShowAdd(true)}><i className="bi bi-plus-lg"></i> Add Item</button>
      </div>

      <div className="category-nav">
        {UI_CATEGORIES.map(cat => (
          <button key={cat} className={`category-btn ${activeCat===cat?'active':''}`} onClick={()=>setActiveCat(cat)}>
            {cat}
          </button>
        ))}
      </div>

      {activeCat !== 'Add-ons' && (
        <div className="menu-grid">
          {filtered.map(item => (
            <MenuCard key={item._id} item={item} onToggleAvailability={toggleAvailability} onEdit={editItem} onDelete={deleteItem} />
          ))}
        </div>
      )}

      {activeCat === 'Add-ons' && (
        <div className="card" style={{marginTop:16, padding:16}}>
          <div className="menu-toolbar" style={{marginBottom:12, flexWrap:'wrap', gap:12}}>
            <div style={{display:'flex',alignItems:'center',gap:8,fontWeight:700}}>Add-ons Manager</div>
            <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
              {ADDON_SCOPES.map(scope => (
                <button key={scope} className={`category-btn ${addonCat===scope?'active':''}`} onClick={()=> setAddonCat(scope)}>{scope}</button>
              ))}
            </div>
            <div style={{flex:1}}></div>
            <button className="add-btn" disabled={addonCat==='Global' ? false : false} onClick={()=>{ setEditingAddon(null); setShowAddonModal(true) }}>
              <i className="bi bi-plus-lg"></i> Add Add-on
            </button>
            <button className="btn-primary" style={{padding:'10px 14px', borderRadius:12}} onClick={async ()=>{
              try {
                if (addonCat === 'Global') {
                  await api('/addons/global', { method:'PUT', auth:true, body:{ items: addonItems.filter(i=> i.scope==='global').map(({name,price,active})=>({name,price,active})) } })
                } else {
                  const apiCat = API_CATEGORY_MAP[addonCat] || addonCat
                  const catOnly = addonItems.filter(i=> i.scope==='category').map(({name,price,active})=>({name,price,active}))
                  await api(`/addons/${encodeURIComponent(apiCat)}`, { method:'PUT', auth:true, body:{ items: catOnly } })
                }
                await loadAddons(addonCat)
                pushToast('Saved', 'Add-ons updated')
              } catch(e){ console.error(e); pushToast('Save failed','Could not save add-ons','danger') }
            }}>Save Changes</button>
          </div>
          {addonCat!=='Global' && (
            <div className="small text-muted" style={{marginBottom:8}}>Global add-ons (shown first) appear in every category and can only be edited in the Global scope.</div>
          )}
          {addonLoading ? <div>Loading add-ons...</div> : (
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              <div className="addon-chip-row">
                {addonItems.length === 0 && (
                  <div style={{color:'#6b7280'}}>No add-ons yet. Click "Add Add-on" to add one.</div>
                )}
                {addonItems.map((ad,idx)=> {
                  const isDup = addonItems.filter(x => (x.name||'').trim().toLowerCase() === (ad.name||'').trim().toLowerCase()).length > 1
                  const readOnlyGlobal = ad.scope==='global' && addonCat!=='Global'
                  return (
                    <div key={idx} className={`addon-chip ${ad.active!==false ? '' : 'muted'} ${isDup ? 'duplicate' : ''}`} style={readOnlyGlobal ? {background:'#f1f5f9'} : undefined}>
                      <div className="addon-chip-body" onClick={()=>{
                        if (readOnlyGlobal) return; setEditingAddon({ ...ad, index: idx }); setShowAddonModal(true)
                      }} title={readOnlyGlobal ? 'Global add-on (edit in Global scope)' : 'Click to edit'}>
                        <span className="name">{ad.name}</span>
                        <span className="price">₱{Number(ad.price||0).toFixed(0)}</span>
                        {ad.active!==false ? (
                          <span className="status on">Available</span>
                        ) : (
                          <span className="status off">Not Available</span>
                        )}
                        {ad.scope==='global' && <span className="status" style={{background:'#fffbe6',color:'#925b00',borderColor:'#fcd34d'}}>Global</span>}
                      </div>
                      <div className="addon-chip-actions">
                        <button className="icon-btn success" title="Toggle availability" disabled={readOnlyGlobal} onClick={()=>{
                          if (readOnlyGlobal) return; const next=[...addonItems]; next[idx] = { ...next[idx], active: !(ad.active!==false) }; setAddonItems(next)
                          try { const s=getSocket(); s.emit('adminActionLocal',{ action: (next[idx].active!==false?'Available':'Not Available'), resource:'Add-on', meta: ad.name }) } catch {}
                        }}>
                          <i className="bi bi-power"></i>
                        </button>
                        <button className="icon-btn danger" title="Remove" disabled={readOnlyGlobal} onClick={()=>{
                          if (readOnlyGlobal) return;
                          const removed = { item: addonItems[idx], index: idx }
                          setConfirmState({
                            open: true,
                            title: 'Remove add-on',
                            message: `Remove add-on "${ad.name}" from this list?`,
                            highlight: ad?.name || '',
                            onConfirm: ()=>{
                              setConfirmState(s=> ({...s, open:false}))
                              const next=[...addonItems]; next.splice(idx,1); setAddonItems(next)
                              setRecentlyRemoved(removed)
                              try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Removed', resource:'Add-on', meta: removed.item.name }) } catch {}
                              pushToast('Removed add-on', `"${removed.item.name}" was removed.`, 'warning', [
                                { label: 'Undo', onClick: () => {
                                  setAddonItems(prev => {
                                    const arr = [...prev];
                                    const pos = Math.min(removed.index, arr.length)
                                    arr.splice(pos, 0, removed.item)
                                    return arr
                                  })
                                  setRecentlyRemoved(null)
                                  try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Undo Remove', resource:'Add-on', meta: removed.item.name }) } catch {}
                                }}
                              ])
                            },
                            onCancel: ()=> setConfirmState(s=> ({...s, open:false}))
                          })
                        }}>
                          <i className="bi bi-trash"></i>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <AddAddonModal
        open={showAddonModal}
        onClose={()=>setShowAddonModal(false)}
        initialData={editingAddon}
        existingItems={addonItems}
        onSave={(data)=>{
          const scope = (addonCat === 'Global') ? 'global' : 'category'
          if (editingAddon && typeof editingAddon.index === 'number'){
            const next=[...addonItems];
            // Preserve existing scope when editing
            const existing = next[editingAddon.index] || {}
            next[editingAddon.index] = { ...existing, name: data.name, price: data.price, active: data.active }
            setAddonItems(next)
            try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Updated', resource:'Add-on', meta:`${data.name} (${scope})` }) } catch {}
          } else {
            setAddonItems(prev=> [...prev, { name: data.name, price: data.price, active: data.active, scope }])
            try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Added', resource:'Add-on', meta:`${data.name} (${scope})` }) } catch {}
          }
          setShowAddonModal(false)
          setEditingAddon(null)
          pushToast('Saved', `Add-on ${data.name} ${editingAddon ? 'updated' : 'added'}`)
        }}
      />

      {/* Local toast container for this page */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type || ''}`} role="status" aria-live="polite">
            {t.title && <div className="title">{t.title}</div>}
            {t.body && <div className="body">{t.body}</div>}
            {t.actions?.length ? (
              <div className="actions">
                {t.actions.map((a, i) => (
                  <button key={i} className="btn-undo" onClick={()=>{ a.onClick?.(); setToasts(prev => prev.filter(x => x.id !== t.id)) }}> {a.label} </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <AddMenuItemModal
        open={showAdd}
        onClose={()=>{ setShowAdd(false); setEditingItem(null) }}
        initialData={editingItem}
        // Preselect the UI category the admin is currently viewing (skip "All Items" and "Add-ons")
        defaultCategory={(activeCat && activeCat !== 'All Items' && activeCat !== 'Add-ons') ? activeCat : undefined}
        onSave={async (formData, meta)=>{
          try {
            if (meta?.mode === 'edit' && meta?.id) {
              // PUT with possible new image
              await api(`/menu/${meta.id}`, { method:'PUT', auth:true, body: formData })
              try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Updated', resource:'Menu Item', meta:String(formData.get ? formData.get('name') : formData.name || '') }) } catch {}
            } else {
              if (formData instanceof FormData) {
                formData.append('availability','true')
                await api('/menu', { method:'POST', auth:true, body: formData })
              } else {
                await api('/menu', { method:'POST', auth:true, body: { ...formData, availability:true } })
              }
              try { const s=getSocket(); s.emit('adminActionLocal',{ action:'Added', resource:'Menu Item', meta:String(formData.get ? formData.get('name') : formData.name || '') }) } catch {}
            }
            setShowAdd(false)
            setEditingItem(null)
            await load()
          } catch(err){ throw err }
        }}
      />
      <ConfirmDialog
      open={!!confirmState.open}
      title={confirmState.title}
      message={confirmState.message}
      confirmText="Delete"
      type="danger"
        size="sm"
        highlight={confirmState.highlight}
      onConfirm={confirmState.onConfirm}
      onCancel={confirmState.onCancel}
    />
    </div>
  )
}
