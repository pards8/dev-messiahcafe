import { useEffect, useMemo, useState } from 'react'
import { api, assetUrl } from '../../lib/api'
import { getSocket, joinAdminRoom } from '../../lib/socket'
import { getOrderCode } from '../../lib/orderHelpers'
import AdminNavbar from '../../components/AdminNavbar.jsx'
import '../../cashier.css'
import PosItemModal from '../../components/PosItemModal.jsx'

// Small inline icon for Sandwich category
const SandwichIcon = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    fill="currentColor"
  >
    <g>
      <path d="M29,12.54C28.41,12.2,27.73,12,27,12H5c-0.73,0-1.41,0.2-2,0.54C1.8,13.23,1,14.52,1,16c0,1.48,0.8,2.77,2,3.46 C3.59,19.8,4.27,20,5,20h22c0.73,0,1.41-0.2,2-0.54c1.2-0.69,2-1.98,2-3.46C31,14.52,30.2,13.23,29,12.54z M10,15 c0,0.55-0.45,1-1,1s-1-0.45-1-1v-1c0-0.55,0.45-1,1-1s1,0.45,1,1V15z M17,15c0,0.55-0.45,1-1,1s-1-0.45-1-1v-1c0-0.55,0.45-1,1-1 s1,0.45,1,1V15z M24,15c0,0.55-0.45,1-1,1s-1-0.45-1-1v-1c0-0.55,0.45-1,1-1s1,0.45,1,1V15z" />
      <path d="M5,21c-0.71,0-1.39-0.15-2-0.41V21c0,2.76,2.24,5,5,5h16c2.76,0,5-2.24,5-5v-0.41C28.39,20.85,27.71,21,27,21H5z" />
      <path d="M27,11c0.71,0,1.39,0.15,2,0.41V11c0-2.76-2.24-5-5-5H8c-2.76,0-5,2.24-5,5v0.41C3.61,11.15,4.29,11,5,11H27z" />
    </g>
  </svg>
)

// Small inline icon for Snack category
const SnackIcon = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    fill="currentColor"
  >
    <path d="M20,11V4h-2V2l-3-2v2h-1V1l-3,2v1h-1V2L7,0v3H5v8H4c-0.6,0-1,0.4-1,1l1,11c0,0.6,0.4,1,1,1h14c0.6,0,1-0.4,1-1l1-11  C21,11.4,20,11,20,11z M16,10V2l1,0.7V5v5v1h-1V10z M14,3h1v7v1h-1V3z M12,4V3.7L13,3v8h-1V4z M10,10V5l1,0v6h-1V10z M8,10V3V2  l1,0.7V10v1H8V10z M6,4h1v6v1H6V4z M5.2,16h13.5l-0.2,3h-13L5.2,16z M5.8,22l-0.2-2h12.8l-0.2,2H5.8z M18.8,15H5.2L5,13h14L18.8,15z   M19,11h-1v-1V5h1V11z"/>
  </svg>
)

// Small inline icon for Chaopan category
const ChaopanIcon = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    fill="currentColor"
  >
    <path d="M21,10h0a3.58,3.58,0,0,0-1.8-3,3.66,3.66,0,0,0-3.63-3.13,3.86,3.86,0,0,0-1,.13A3.7,3.7,0,0,0,9.46,4a3.86,3.86,0,0,0-1-.13A3.66,3.66,0,0,0,4.81,7,3.58,3.58,0,0,0,3,10H3a1,1,0,0,0-1,1,10,10,0,0,0,5,8.66V21a1,1,0,0,0,1,1h8a1,1,0,0,0,1-1V19.66A10,10,0,0,0,22,11,1,1,0,0,0,21,10ZM5,10A1.59,1.59,0,0,1,6.11,8.61l.83-.26L6.78,7.5A1.64,1.64,0,0,1,8.44,5.88a1.78,1.78,0,0,1,.83.2l.81.45.5-.77a1.71,1.71,0,0,1,2.84,0l.5.77.81-.45a1.78,1.78,0,0,1,.83-.2,1.65,1.65,0,0,1,1.67,1.6l-.16.85.82.28A1.59,1.59,0,0,1,19,10Z"/>
  </svg>
)

// Small inline icon for Bilao category
const BilaoIcon = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 400.48 400.48"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    fill="currentColor"
  >
    <path d="M304.67,29.36l0-.06-4.65-2.69-.25-.14-3.76-2.17,0,.05A199.31,199.31,0,0,0,200.24,0C89.65,0,0,89.65,0,200.24S89.65,400.48,200.24,400.48s200.24-89.65,200.24-200.24A200.1,200.1,0,0,0,304.67,29.36ZM24.94,126.19A190.49,190.49,0,0,1,274.29,24.94Q282.89,28.57,291,33L197.35,195.24H10.06A188.81,188.81,0,0,1,24.94,126.19ZM274.29,375.54A190.18,190.18,0,0,1,10.06,205.24H197.35L291,367.48Q282.89,371.91,274.29,375.54Zm60.47-40.78a190.24,190.24,0,0,1-35.08,27.71L206,200.24,299.68,38a190.13,190.13,0,0,1,35.08,296.75Z"/>
    <path d="M234.1,208.9c-2.75-4.76-2.75-12.56,0-17.32l67-116a8.09,8.09,0,0,1,12.64-2.21s2.29,1.93,6.87,6.52a170,170,0,0,1,0,240.75c-4.58,4.59-6.88,6.53-6.88,6.53a8.09,8.09,0,0,1-12.64-2.21Z"/>
    <path d="M210.2,369.55a124.85,124.85,0,0,1-19.91-.06S154.94,366,134,357.12A171.1,171.1,0,0,1,43.36,266.5C37.76,253.26,33.89,235,33.89,235a7.78,7.78,0,0,1,7.92-9.78h134c5.5,0,12.25,3.9,15,8.66l67,116.07c2.75,4.76.67,9.91-4.61,11.44Z"/>
    <path d="M41.81,175.24a7.78,7.78,0,0,1-7.92-9.78s3.87-18.24,9.47-31.48A170.05,170.05,0,0,1,200.24,30c21.67,0,53,9.07,53,9.07,5.28,1.53,7.36,6.68,4.61,11.44l-67,116.07c-2.75,4.76-9.5,8.66-15,8.66Z"/>
  </svg>
)

export default function Pos(){
  const [menu, setMenu] = useState([])
  const [fixedBilao, setFixedBilao] = useState([])
  const [addonItems, setAddonItems] = useState([])
  const [bilaoItems, setBilaoItems] = useState([])
  const [bilaoConfig, setBilaoConfig] = useState(null)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('menu') // menu | bilao | boodle
  const [showFixedSizeModal, setShowFixedSizeModal] = useState(false)
  const [selectedFixedBilao, setSelectedFixedBilao] = useState(null)
  const [category, setCategory] = useState('All')
  const [cart, setCart] = useState([])
  // Cashier handles Dine-in only
  const [payment, setPayment] = useState('cod') // cod | gcash
  const [posOrderType, setPosOrderType] = useState('Dine-in') // 'Dine-in' | 'Pickup'
  const [customerName, setCustomerName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [lastOrderId, setLastOrderId] = useState(null)
  const [placing, setPlacing] = useState(false)
  const [showBilaoBuilder, setShowBilaoBuilder] = useState(false)
  const [builder, setBuilder] = useState({ size:'Large', picked:[] })
  const [pendingItem, setPendingItem] = useState(null)
  const [showItemModal, setShowItemModal] = useState(false)
  const [cashGiven, setCashGiven] = useState('')

  // Load menu, bilao, and global add-ons
  useEffect(()=>{
    let active = true
    const load = async ()=>{
      try{
        const [m, fixed, addonsRes] = await Promise.all([
          api('/menu/public'),
          api('/fixed-bilao/public'),
          api('/addons/public').catch(()=>({ items: [] }))
        ])
        if (!active) return
        setMenu(Array.isArray(m)? m : [])
        setFixedBilao(Array.isArray(fixed)? fixed : [])
        const addItems = Array.isArray(addonsRes?.items) ? addonsRes.items.filter(i => i && i.active !== false) : []
        setAddonItems(addItems)
      }catch{}
    }
    load()
    joinAdminRoom()
    const s = getSocket();
    const onAny = ()=> load()
    s.on('menuUpdated', onAny); s.on('connect', onAny)
    return ()=>{ active=false; s.off('menuUpdated', onAny); s.off('connect', onAny) }
  },[])

  const categories = useMemo(()=>{
    const cats = Array.from(new Set((menu||[]).map(i=> i.category).filter(Boolean)))
    return ['All', ...cats, 'Add-ons', 'Bilao', 'Boodle Fight']
  },[menu])

  const sideCategories = useMemo(()=>{
    const iconFor = (c)=>{
      const n = String(c||'').toLowerCase()
      if (c==='All') return 'bi-grid-3x3-gap';
      if (c==='Add-ons') return 'bi-plus-circle';
      if (c==='Bilao' || n.includes('bilao')) return 'custom-bilao-svg';
      if (c==='Boodle Fight' || n.includes('boodle')) return 'custom-bilao-svg';
      if (n.includes('burger')) return 'bi-basket';
      if (n.includes('chicken') || n.includes('platter')) return 'bi-egg-fried';
      if (n.includes('drink')) return 'bi-cup-straw';
      if (n.includes('coffee')) return 'bi-cup-hot';
      if (n.includes('dessert')) return 'bi-ice-cream';
      if (n.includes('snack')) return 'custom-snack-svg';
      if (n.includes('sandwich')) return 'custom-sandwich-svg';
      if (n.includes('chaopan')) return 'custom-chaopan-svg';
      return 'bi-grid';
    }
    return categories.map(c => ({ 
      key:c, 
      label: c==='All' ? 'All Menu' : c, 
      tab: (c==='Bilao' || c==='Boodle Fight') ? (c==='Bilao' ? 'bilao' : 'boodle') : (c==='Add-ons' ? 'addons' : 'menu'), 
      icon: iconFor(c) 
    }))
  },[categories])

  const renderCatIcon = (key, icon) => {
    const n = String(key||'').toLowerCase()
    if (icon === 'custom-sandwich-svg' || n.includes('sandwich')) {
      return <SandwichIcon size={16} />
    }
    if (icon === 'custom-snack-svg' || n.includes('snack')) {
      return <SnackIcon size={16} />
    }
    if (icon === 'custom-bilao-svg' || n.includes('bilao')) {
      return <BilaoIcon size={16} />
    }
    if (icon === 'custom-chaopan-svg' || n.includes('chaopan')) {
      return <ChaopanIcon size={16} />
    }
    return <i className={`bi ${icon}`}></i>
  }

  const filteredMenu = useMemo(()=>{
    const q = search.trim().toLowerCase()
    let data = menu.filter(i=> i.availability !== false)
    if (q) data = data.filter(i=> (i.name||'').toLowerCase().includes(q) || (i.category||'').toLowerCase().includes(q))
    if (category && category !== 'All') data = data.filter(i=> i.category === category)
    return data
  },[menu,search,category])

  const currentListTitle = useMemo(()=>{
    if (tab === 'bilao') return 'Bilao';
    if (tab === 'boodle') return 'Boodle Fight';
    if (tab === 'addons') return 'Add-ons';
    if (category === 'All') return 'All Menu';
    return category || 'Menu';
  }, [tab, category])

  const subtotal = useMemo(()=> cart.reduce((s,i)=> s + Number(i.lineTotal ?? ((Number(i.price||0)+Number(i.unitAddonsTotal||0))*Number(i.quantity||1))), 0), [cart])
  const cashChange = useMemo(()=> {
    const amt = Number(String(cashGiven || '').replace(/[^0-9.]/g,''))
    if (!isFinite(amt)) return 0
    const diff = amt - subtotal
    return diff > 0 ? diff : 0
  }, [cashGiven, subtotal])

  const addItem = (item)=>{ setPendingItem(item); setShowItemModal(true) }
  const confirmAddItem = (line)=>{
    setCart(prev => [...prev, line])
    setShowItemModal(false); setPendingItem(null)
    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Added', body:`${line.quantity}× ${line.name} added`, type:'success' }) } catch {}
  }
  const addAddonItem = (addon) => {
    const price = Number(addon.price || 0)
    setCart(prev => [...prev, {
      name: addon.name,
      quantity: 1,
      price,
      unitAddonsTotal: 0,
      addons: [],
      lineTotal: price
    }])
    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Added', body:`1× ${addon.name} added`, type:'success' }) } catch {}
  }
  const addFixedBilao = (item, selectedSize) => {
    const sizeData = item.sizes.find(s => s.size === selectedSize)
    if (!sizeData) return
    const price = Number(sizeData.price || 0)
    setCart(prev => [...prev, {
      name: `${item.name} (${selectedSize})`,
      quantity: 1,
      price,
      unitAddonsTotal: 0,
      lineTotal: price,
      fixedBilao: {
        size: selectedSize,
        minPeople: sizeData.minPeople,
        maxPeople: sizeData.maxPeople,
        description: sizeData.description
      }
    }])
    setShowFixedSizeModal(false)
    setSelectedFixedBilao(null)
    try { if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Added', body: `${item.name} (${selectedSize}) added`, type: 'success' }) } catch {}
  }
  const updateQty = (idx, delta)=>{
    setCart(prev=> prev.map((it,i)=> i!==idx? it : ({...it, quantity: Math.max(1, (it.quantity||1)+delta), lineTotal: (Number(it.price||0)+Number(it.unitAddonsTotal||0)) * Math.max(1, (it.quantity||1)+delta)})))
  }
  const removeLine = (idx)=> setCart(prev=> prev.filter((_,i)=> i!==idx))

  // Bilao Builder
  const openBuilder = async ()=>{
    try{
      const [items, cfg] = await Promise.all([
        api('/bilao-items/public'),
        api('/bilao-config')
      ])
      setBilaoItems(Array.isArray(items)? items : [])
      setBilaoConfig(cfg||null)
      setBuilder({ size:'Large', picked:[] })
      setShowBilaoBuilder(true)
    }catch(e){ if (window.__APP_TOAST) window.__APP_TOAST({ title:'Failed', body:e?.message||'Failed to open builder', type:'danger' }) }
  }
  const builderPrice = useMemo(() => {
    const fixedPrices = bilaoConfig?.fixedPrices || { Large: 1500, 'Extra Large': 2000 }
    return fixedPrices[builder.size] || 0
  }, [bilaoConfig, builder.size])
  const togglePick = (it)=>{
    setBuilder(b=>{
      const idx = b.picked.findIndex(p=> p.itemId===it._id)
      if (idx>=0){ const cp=[...b.picked]; cp.splice(idx,1); return {...b, picked:cp} }
      // No max items limit - customers can add as many items as they want
      return { ...b, picked: [...b.picked, { itemId: it._id, name: it.name, quantity: 1 }] }
    })
  }
  const setPickQty = (itemId, qty)=>{
    setBuilder(b=> ({...b, picked: b.picked.map(p=> p.itemId===itemId? {...p, quantity: Math.max(1, qty)} : p)}))
  }
  const addBuiltBilao = ()=>{
    if (!builder.picked.length) {
      try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Empty', body:'Please select at least one item', type:'warning' }) } catch {}
      return
    }
    setCart(prev=> [...prev, {
      name: `Custom Boodle Fight (${builder.size})`,
      quantity: 1,
      price: builderPrice,
      unitAddonsTotal: 0,
      lineTotal: builderPrice,
      bilao: {
        size: builder.size,
        items: (builder.picked||[]).map(p=> ({ name:p.name, itemId:p.itemId, quantity:p.quantity }))
      }
    }])
    setShowBilaoBuilder(false)
    try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Added', body:'Custom Boodle Fight added to order', type:'success' }) } catch {}
  }

  const placeOrder = async ()=>{
    if (!cart.length) { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Empty', body:'Add items to the order first', type:'warning' }); return }
    if (!customerName.trim()) { setNameTouched(true); if (window.__APP_TOAST) window.__APP_TOAST({ title:'Name required', body:'Please enter the customer name', type:'warning' }); return }
    setPlacing(true)
    try{
  const payload = { items: cart, totalPrice: subtotal, orderType: posOrderType, paymentMethod: payment, customerName: customerName.trim() }
    const created = await api('/orders/pos', { method:'POST', auth:true, body: payload })
      setCart([])
  setLastOrderId(created?._id || null)
  setCustomerName('')
  setNameTouched(false)
  setPosOrderType('Dine-in')
  if (window.__APP_TOAST) window.__APP_TOAST({ title:'Order placed', body:`Order ${getOrderCode(created)} created`, type:'success' })
    }catch(e){ if (window.__APP_TOAST) window.__APP_TOAST({ title:'Failed', body:e?.message||'Could not place order', type:'danger' }) }
    finally{ setPlacing(false) }
  }

  return (
    <div>
      {/* Admin navbar reused for cashier app */}
      <AdminNavbar collapsed={true} onToggleSidebar={()=>{}} />
  <div className="container-fluid" style={{paddingTop:0}}>
  <div className="row pos-shell" style={{display:'grid', gridTemplateColumns:'1fr var(--pos-divider-w, 1px) var(--pos-order-panel-w, 420px)', gap:8}}>
        {/* Left: Catalog */}
        <div>
          <div className="d-flex flex-wrap pos-header-row mb-2" style={{marginTop:0}}>
              <div className="pos-header-left">
                <h2 className="pos-header-title" style={{fontWeight:800}}>Cashier POS</h2>
                <div className="page-subtext" style={{marginBottom:8}}>Browse menu and bilao, build the order, and place it.</div>
              </div>
            <div className="ms-auto" style={{flex:'1 1 280px', maxWidth:480}}>
              <div className="pos-search">
                <i className="bi bi-search icon" aria-hidden="true"></i>
                <input className="form-control pos-search-input" placeholder="Search..." value={search} onChange={e=>setSearch(e.target.value)} aria-label="Search menu" />
              </div>
            </div>
          </div>

          <div className="pos-catalog" style={{display:'flex', gap:12}}>
            <aside className="pos-sidecats" style={{width:180, flex:'0 0 180px'}}>
              {sideCategories.map(c => {
                const active =
                  (c.tab === 'bilao' && tab === 'bilao') ||
                  (c.tab === 'boodle' && tab === 'boodle') ||
                  (c.tab === 'addons' && tab === 'addons') ||
                  (c.tab === 'menu' && tab === 'menu' && ((c.key === 'All' && category === 'All') || category === c.key));
                return (
                  <button key={c.key} className={`pos-sidecat ${active? 'active':''}`} onClick={()=>{ 
                    if (c.tab === 'bilao') {
                      setTab('bilao');
                    } else if (c.tab === 'boodle') {
                      setTab('boodle');
                    } else if (c.tab === 'addons') {
                      setTab('addons');
                    } else {
                      setTab('menu');
                      setCategory(c.key);
                    }
                  }}>
                    <span className="pos-sidecat-icon">{renderCatIcon(c.key, c.icon)}</span>
                    <span>{c.label}</span>
                  </button>
                )
              })}
            </aside>

            <main className="pos-content" style={{flex:1, minWidth:0}}>
              <div className="d-flex align-items-center justify-content-between">
                <div className="h6 mb-0" style={{fontWeight:800}}>{currentListTitle}</div>
              </div>
              {tab==='menu' ? (
                <div className="grid pos-grid" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10}}>
                  {filteredMenu.map(it=> (
                    <div key={it._id} className="card pos-card fade-in" style={{display:'flex', flexDirection:'column'}}>
                      {it.imageUrl ? (
                        <img src={assetUrl(it.imageUrl)} alt={it.name} style={{width:'100%',height:140,objectFit:'cover',borderRadius:6}} />
                      ) : (
                        <div style={{height:140,display:'grid',placeItems:'center',background:'#f3f4f6',color:'#9ca3af',borderRadius:6}}>
                          <i className="bi bi-image" style={{fontSize:'28px'}}></i>
                        </div>
                      )}
                      <div style={{padding:10,flex:1}}>
                        <div style={{fontWeight:800}}>{it.name}</div>
                        <div className="small text-muted">{it.category}</div>
                        <div style={{marginTop:8,fontWeight:700}}>₱{Number(it.price||0).toFixed(2)}</div>
                      </div>
                      <div style={{padding:10}}>
                        <button className="btn btn-primary w-100 jiggle-once" onClick={()=>addItem(it)}>Add item</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : tab==='bilao' ? (
                <div className="grid pos-grid" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10}}>
                  {fixedBilao
                    .filter(item => {
                      const q = search.trim().toLowerCase();
                      if (!q) return true; return (item.name||'').toLowerCase().includes(q)
                    })
                    .map(item=> (
                    <div key={item._id} className="card pos-card fade-in" style={{display:'flex',flexDirection:'column'}}>
                      {item.imageUrl ? (
                        <img src={assetUrl(item.imageUrl)} alt={item.name} style={{width:'100%',height:140,objectFit:'cover',borderRadius:6}} />
                      ) : (
                        <div style={{height:140,display:'grid',placeItems:'center',background:'#f3f4f6',color:'#9ca3af',borderRadius:6}}>
                          <i className="bi bi-box-seam" style={{fontSize:'28px'}}></i>
                        </div>
                      )}
                      <div style={{padding:10,flex:1}}>
                        <div style={{fontWeight:800}}>{item.name}</div>
                        <div className="small text-muted">Bilao - 4 Sizes</div>
                        {item.sizes && Array.isArray(item.sizes) && item.sizes.length > 0 && (
                          <div className="small text-muted" style={{marginTop:6}}>
                            {item.sizes.map(s => `${s.size}: ₱${Number(s.price||0).toFixed(0)}`).join(' • ')}
                          </div>
                        )}
                      </div>
                      <div style={{padding:10}}>
                        <button className="btn btn-primary w-100 jiggle-once" onClick={()=>{ setSelectedFixedBilao(item); setShowFixedSizeModal(true) }}>Select Size</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : tab==='addons' ? (
                <div className="grid pos-grid" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10}}>
                  {addonItems
                    .filter(a => {
                      const q = search.trim().toLowerCase()
                      if (!q) return true
                      return (a.name || '').toLowerCase().includes(q)
                    })
                    .map((addon, idx) => (
                      <div key={`${addon.name}-${idx}`} className="card pos-card fade-in" style={{display:'flex', flexDirection:'column'}}>
                        <div style={{height:140,display:'grid',placeItems:'center',background:'#f3f4f6',color:'#9ca3af',borderRadius:6}}>
                          <i className="bi bi-plus-circle" style={{fontSize:'28px'}}></i>
                        </div>
                        <div style={{padding:10,flex:1}}>
                          <div style={{fontWeight:800}}>{addon.name}</div>
                          <div className="small text-muted">Add-on</div>
                          <div style={{marginTop:8,fontWeight:700}}>₱{Number(addon.price||0).toFixed(2)}</div>
                        </div>
                        <div style={{padding:10}}>
                          <button className="btn btn-primary w-100 jiggle-once" onClick={()=> addAddonItem(addon)}>Add item</button>
                        </div>
                      </div>
                    ))}
                  {addonItems.length === 0 && (
                    <div className="text-muted" style={{gridColumn:'1 / -1'}}>No add-ons configured.</div>
                  )}
                </div>
              ) : (
                <div style={{padding:40, textAlign:'center', color:'#6b7280'}}>
                  <div style={{fontSize:16, fontWeight:600, marginBottom:8}}>Boodle Fight</div>
                  <div style={{fontSize:14, marginBottom:16}}>Click "Custom Boodle Fight" to build your own</div>
                  <button className="btn btn-primary" onClick={openBuilder}><i className="bi bi-plus-circle me-1"></i>Custom Boodle Fight</button>
                </div>
              )}
            </main>
          </div>
        </div>

  {/* Divider */}
  <div className="pos-divider" />

  {/* Right: Cart */}
        <div style={{alignSelf:'start'}}>
          <div className="card pos-cart" style={{padding:10, display:'flex', flexDirection:'column', marginTop:'var(--pos-header-offset)'}}>
            <div className="h5 mb-2">Order Details</div>
            <div className="small text-muted mb-2">Order ID: {lastOrderId? getOrderCode(lastOrderId) : '—'}</div>

            <div className="d-flex align-items-center gap-2 mb-2">
              <label className="me-2" style={{fontSize:12,fontWeight:600, minWidth:72}}>Type</label>
              <div className="pos-type-toggle" role="tablist" aria-label="Order Type">
                <button type="button" className={posOrderType==='Dine-in' ? 'active' : ''} onClick={()=> setPosOrderType('Dine-in')} aria-selected={posOrderType==='Dine-in'}>
                  <span>Dine In</span>
                </button>
                <button type="button" className={posOrderType==='Pickup' ? 'active' : ''} onClick={()=> setPosOrderType('Pickup')} aria-selected={posOrderType==='Pickup'}>
                  <span>Take Out</span>
                </button>
              </div>
            </div>

            <div className="form-row mb-2">
              <label className="me-2" style={{fontSize:12,fontWeight:600}}>Customer Name <span className="text-danger">*</span></label>
              <input className="form-control" placeholder="Enter customer name" value={customerName} onChange={e=> setCustomerName(e.target.value)} onBlur={()=> setNameTouched(true)} aria-invalid={nameTouched && !customerName.trim()} />
              {nameTouched && !customerName.trim() && (
                <div className="small text-danger mt-1">Customer name is required</div>
              )}
            </div>

            <div className="scroll-area" style={{flex:1, overflow:'auto', marginBottom:8}}>
              {(cart||[]).map((it,idx)=> (
                <div key={idx} className="pos-cart-line fade-in mb-2">
                  <div style={{minWidth:0}}>
                    <div className="pos-cart-name" title={it.name}>{it.name}</div>
                    {it.bilao ? (
                      <div className="pos-cart-details" title={(it.bilao.items||[]).map(b=>`${b.quantity}x ${b.name}`).join(', ')}>
                        {(it.bilao.items||[]).map((b,i)=> <span key={i}>{b.quantity}x {b.name}{i<(it.bilao.items.length-1)?', ':''}</span>)}
                      </div>
                    ) : it.fixedBilao ? (
                      <div className="pos-cart-details" style={{fontSize:12, color:'#6b7280'}}>
                        Size: {it.fixedBilao.size} • Good for {it.fixedBilao.minPeople} to {it.fixedBilao.maxPeople} people
                        {it.fixedBilao.description && ` • ${it.fixedBilao.description}`}
                      </div>
                    ) : (it.addons && it.addons.length>0) ? (
                      <div className="pos-cart-details" title={it.addons.join(', ')}>
                        {it.addons.join(', ')}
                      </div>
                    ) : null}
                    {it.note && <div className="pos-cart-details" title={it.note}>{it.note}</div>}
                    <div className="pos-cart-unit">₱{Number(it.price||0).toFixed(2)}{Number(it.unitAddonsTotal||0) ? ` + ₱${Number(it.unitAddonsTotal||0).toFixed(2)}` : ''}</div>
                  </div>
                  <div className="pos-cart-qty d-flex align-items-center gap-1">
                    <button className="btn btn-light btn-sm" onClick={()=>updateQty(idx,-1)} aria-label="Decrease quantity">-</button>
                    <div className="qty">{it.quantity||1}</div>
                    <button className="btn btn-light btn-sm" onClick={()=>updateQty(idx,1)} aria-label="Increase quantity">+</button>
                  </div>
                  <div className="pos-cart-total">₱{Number(it.lineTotal || ((Number(it.price||0)+Number(it.unitAddonsTotal||0))*(it.quantity||1))).toFixed(2)}</div>
                  <button className="btn btn-danger pos-cart-remove ms-1" onClick={()=>removeLine(idx)} title="Remove">
                    <i className="bi bi-x-lg"></i>
                  </button>
                </div>
              ))}
              {cart.length===0 && <div className="text-muted">No items yet.</div>}
            </div>

            <div className="d-flex justify-content-between small"><span>Subtotal</span><span>₱{subtotal.toFixed(2)}</span></div>
            <div className="d-flex justify-content-between small fw-bold border-top pt-2 mt-2"><span>Total</span><span>₱{subtotal.toFixed(2)}</span></div>

            <div className="form-row inline" style={{marginTop:10, alignItems:'center'}}>
              <label className="me-2" style={{fontSize:12,fontWeight:600}}>Payment</label>
              <div className="pos-type-toggle" role="tablist" aria-label="Payment">
                <button type="button" className={payment==='cod' ? 'active' : ''} onClick={()=>setPayment('cod')} aria-selected={payment==='cod'}>
                  <span>Cash</span>
                </button>
                <button type="button" className={payment==='gcash' ? 'active' : ''} onClick={()=>setPayment('gcash')} aria-selected={payment==='gcash'}>
                  <span>GCash</span>
                </button>
              </div>
            </div>
            {payment === 'cod' && (
              <div className="form-row mb-2" style={{marginTop:6}}>
                <label className="me-2" style={{fontSize:12,fontWeight:600}}>Cash Received</label>
                <input
                  type="text"
                  inputMode="decimal"
                  className="form-control"
                  placeholder="Enter cash amount"
                  value={cashGiven}
                  onChange={e=> {
                    const v = e.target.value.replace(/[^0-9.]/g,'')
                    setCashGiven(v)
                  }}
                />
                <div className="small text-muted mt-1">
                  Change: <strong>₱{cashChange.toFixed(2)}</strong>
                </div>
              </div>
            )}
            <button className="btn btn-primary w-100 mt-2" disabled={placing || cart.length===0 || !customerName.trim()} onClick={placeOrder}>
              {placing ? 'Placing…' : 'Place Order'}
            </button>
          </div>
        </div>
      </div>

  {/* Bilao Builder Modal */}
      {showBilaoBuilder && (
        <div className="modal-overlay" onMouseDown={(e)=>{ if(e.target.classList.contains('modal-overlay')) setShowBilaoBuilder(false) }}>
          <div className="modal modal-centered" onMouseDown={(e)=> e.stopPropagation()} style={{maxWidth:'680px', width:'100%'}}>
            <div className="modal-header" style={{background:'#fef3c7', borderBottom:'2px solid #fbbf24', padding:'16px 20px'}}>
              <div className="modal-title" style={{fontSize:18, fontWeight:700, color:'#78350f'}}>Custom Boodle Fight</div>
              <button className="modal-close" onClick={()=> setShowBilaoBuilder(false)} style={{fontSize:24, color:'#78350f'}}>&times;</button>
            </div>
            <div className="modal-body" style={{padding:'20px'}}>
              {/* Size Selection & Price */}
              <div style={{marginBottom:20, paddingBottom:16, borderBottom:'1px solid #e5e7eb'}}>
                <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', gap:16}}>
                  {/* Size Toggle Buttons */}
                  <div style={{flex:1}}>
                    <label style={{display:'block', fontSize:12, fontWeight:600, color:'#374151', marginBottom:8}}>Select Size</label>
                    <div style={{display:'flex', gap:8}}>
                      <button
                        type="button"
                        onClick={()=> setBuilder(b=> ({...b, size:'Large'}))}
                        style={{
                          flex:1,
                          padding:'12px 16px',
                          border:`2px solid ${builder.size === 'Large' ? '#fbbf24' : '#d1d5db'}`,
                          borderRadius:8,
                          background:builder.size === 'Large' ? '#fef3c7' : '#fff',
                          color:builder.size === 'Large' ? '#78350f' : '#6b7280',
                          fontSize:14,
                          fontWeight:600,
                          cursor:'pointer',
                          transition:'all 0.2s',
                          display:'flex',
                          alignItems:'center',
                          justifyContent:'center',
                          gap:6
                        }}
                      >
                        <i className="bi bi-check-circle-fill" style={{fontSize:16, opacity:builder.size === 'Large' ? 1 : 0}}></i>
                        Large
                      </button>
                      <button
                        type="button"
                        onClick={()=> setBuilder(b=> ({...b, size:'Extra Large'}))}
                        style={{
                          flex:1,
                          padding:'12px 16px',
                          border:`2px solid ${builder.size === 'Extra Large' ? '#fbbf24' : '#d1d5db'}`,
                          borderRadius:8,
                          background:builder.size === 'Extra Large' ? '#fef3c7' : '#fff',
                          color:builder.size === 'Extra Large' ? '#78350f' : '#6b7280',
                          fontSize:14,
                          fontWeight:600,
                          cursor:'pointer',
                          transition:'all 0.2s',
                          display:'flex',
                          alignItems:'center',
                          justifyContent:'center',
                          gap:6
                        }}
                      >
                        <i className="bi bi-check-circle-fill" style={{fontSize:16, opacity:builder.size === 'Extra Large' ? 1 : 0}}></i>
                        Extra Large
                      </button>
                    </div>
                  </div>
                  {/* Price Display */}
                  <div style={{minWidth:120, padding:'12px 16px', background:'#fef3c7', border:'2px solid #fbbf24', borderRadius:8, textAlign:'center'}}>
                    <div style={{fontSize:11, fontWeight:600, color:'#78350f', marginBottom:4}}>Price</div>
                    <div style={{fontSize:18, fontWeight:800, color:'#92400e'}}>₱{builderPrice.toFixed(2)}</div>
                  </div>
                </div>
              </div>

              {/* Selected Items Summary */}
              {builder.picked.length > 0 && (
                <div style={{marginBottom:16, padding:12, background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8}}>
                  <div style={{fontSize:12, fontWeight:600, color:'#166534', marginBottom:8, display:'flex', alignItems:'center', gap:6}}>
                    <i className="bi bi-check-circle-fill" style={{fontSize:14}}></i>
                    Selected Items ({builder.picked.length})
                  </div>
                  <div style={{display:'flex', flexWrap:'wrap', gap:6}}>
                    {builder.picked.map((p, idx) => (
                      <span key={idx} style={{padding:'4px 10px', background:'#fff', border:'1px solid #86efac', borderRadius:12, fontSize:12, color:'#166534', fontWeight:500}}>
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Items List */}
              <div style={{marginBottom:12}}>
                <div style={{fontSize:13, fontWeight:600, color:'#374151', marginBottom:8, display:'flex', alignItems:'center', gap:6}}>
                  <i className="bi bi-list-ul" style={{fontSize:14, color:'#6b7280'}}></i>
                  Available Items
                </div>
              </div>
              <div style={{maxHeight:'320px', overflowY:'auto', border:'1px solid #e5e7eb', borderRadius:8, padding:8, background:'#f9fafb'}}>
                {bilaoItems.map(it=>{
                  const active = builder.picked.some(p=> p.itemId===it._id)
                  const pickedItem = builder.picked.find(p=> p.itemId===it._id)
                  return (
                    <div 
                      key={it._id} 
                      style={{
                        padding:12,
                        marginBottom:8,
                        background:active ? '#eff6ff' : '#fff',
                        border:active ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                        borderRadius:8,
                        display:'flex',
                        alignItems:'center',
                        gap:12,
                        transition:'all 0.2s'
                      }}
                    >
                      <div style={{flex:1, minWidth:0}}>
                        <div style={{fontWeight:700, fontSize:14, color:'#1f2937', marginBottom:4}}>{it.name}</div>
                        {it.description && (
                          <div style={{fontSize:12, color:'#6b7280', lineHeight:1.4}}>{it.description}</div>
                        )}
                      </div>
                      {!active ? (
                        <button 
                          type="button" 
                          className="btn-primary"
                          onClick={()=> togglePick(it)}
                          style={{
                            padding:'6px 16px',
                            fontSize:13,
                            fontWeight:600,
                            border:'none',
                            borderRadius:6,
                            cursor:'pointer',
                            whiteSpace:'nowrap'
                          }}
                        >
                          Add
                        </button>
                      ) : (
                        <button 
                          className="btn-danger" 
                          onClick={()=> togglePick(it)} 
                          title="Remove"
                          style={{
                            padding:'6px 16px',
                            fontSize:13,
                            fontWeight:600,
                            border:'none',
                            borderRadius:6,
                            cursor:'pointer',
                            whiteSpace:'nowrap',
                            background:'#fee2e2',
                            color:'#dc2626'
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )
                })}
                {bilaoItems.length === 0 && (
                  <div style={{padding:40, textAlign:'center', color:'#9ca3af'}}>No items available</div>
                )}
              </div>
            </div>
            <div className="modal-actions" style={{padding:'16px 20px', borderTop:'1px solid #e5e7eb', background:'#f9fafb', display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <div>
                <div style={{fontSize:12, fontWeight:600, color:'#6b7280', marginBottom:2}}>Total Price</div>
                <div style={{fontSize:20, fontWeight:800, color:'#059669'}}>₱{builderPrice.toFixed(2)}</div>
              </div>
              <div style={{display:'flex', gap:8}}>
                <button 
                  className="btn-secondary" 
                  onClick={()=> setShowBilaoBuilder(false)}
                  style={{
                    padding:'10px 20px',
                    fontSize:14,
                    fontWeight:600,
                    borderRadius:8,
                    border:'1px solid #d1d5db',
                    background:'#fff',
                    cursor:'pointer'
                  }}
                >
                  Cancel
                </button>
                <button 
                  className="btn-primary" 
                  onClick={addBuiltBilao} 
                  disabled={builder.picked.length===0}
                  style={{
                    padding:'10px 24px',
                    fontSize:14,
                    fontWeight:600,
                    borderRadius:8,
                    border:'none',
                    background:builder.picked.length===0 ? '#d1d5db' : '#059669',
                    color:builder.picked.length===0 ? '#9ca3af' : '#fff',
                    cursor:builder.picked.length===0 ? 'not-allowed' : 'pointer',
                    opacity:builder.picked.length===0 ? 0.6 : 1
                  }}
                >
                  Add to Order
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bilao Size Selection Modal */}
      {showFixedSizeModal && selectedFixedBilao && (
        <div className="modal-overlay" onClick={()=> setShowFixedSizeModal(false)}>
          <div className="modal modal-centered modal-sm" onClick={(e)=>e.stopPropagation()} style={{maxWidth:480}}>
            <div className="modal-header">
              <div className="modal-title">Select Size - {selectedFixedBilao.name}</div>
              <button className="modal-close" onClick={()=> setShowFixedSizeModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {selectedFixedBilao.sizes && Array.isArray(selectedFixedBilao.sizes) && selectedFixedBilao.sizes.map(size => {
                const desc = size.description 
                  ? `Good for ${size.minPeople} to ${size.maxPeople} people ${size.description}`
                  : `Good for ${size.minPeople} to ${size.maxPeople} people`
                return (
                  <div key={size.size} style={{padding:12, marginBottom:8, border:'1px solid #e5e7eb', borderRadius:8, cursor:'pointer'}} onClick={()=> addFixedBilao(selectedFixedBilao, size.size)}>
                    <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                      <div>
                        <div style={{fontWeight:700, fontSize:15}}>{size.size}</div>
                        <div style={{fontSize:12, color:'#6b7280', marginTop:4}}>{desc}</div>
                      </div>
                      <div style={{fontWeight:700, fontSize:16}}>₱{Number(size.price||0).toFixed(2)}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
      {/* Item Add Modal */}
      {showItemModal && pendingItem && (
        <PosItemModal
          open={showItemModal}
          item={pendingItem}
          onClose={()=>{ setShowItemModal(false); setPendingItem(null) }}
          onAdd={confirmAddItem}
        />
      )}
      </div>
    </div>
  )
}
