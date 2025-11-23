import { useEffect, useState, useMemo } from 'react'
import { api, assetUrl } from '../../lib/api'
import { getSocket } from '../../lib/socket'
import '../../customer-menu.css'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../../customer-bilao.css'
import '../../customer-cart-overlay.css'

// NOTE: Extended UI with header / drawer navigation

const UI_CATS=['All','Chaopan','Boodle Fight','Bilao','Snacks','Platter','Sandwich']
const MAP_UI_TO_DB={Snacks:'Snack',Sandwich:'Sandwiches'}

export default function Menu(){
  const [items,setItems]=useState([])
  const [cat,setCat]=useState('All')
  const [open,setOpen]=useState(true)
  const [showClosedModal, setShowClosedModal] = useState(false)
  const [search,setSearch]=useState('')
  const [loading,setLoading]=useState(false)
  const [cart,setCart]=useState(()=>{ try{return JSON.parse(localStorage.getItem('cart')||'[]')}catch{return[]} })
  const [cartOpen,setCartOpen]=useState(false)
  const [orderNote, setOrderNote] = useState(() => { try { return localStorage.getItem('orderNote') || '' } catch { return '' } })
  // Add-ons state refactor:
  // globalAddons: fetched once (/addons/public)
  // categoryAddonsCache: map of DB category -> merged (global + category) list for that category
  // sheetAddons: current list shown in bottom sheet for selected cart line
  // allAddons: union of global + all category-specific loaded so far (used for pricing)
  const [globalAddons,setGlobalAddons]=useState([])
  const [categoryAddonsCache,setCategoryAddonsCache]=useState({})
  const [sheetAddons,setSheetAddons]=useState([])
  const [allAddons,setAllAddons]=useState([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetIndex, setSheetIndex] = useState(-1)
  const [sheetSelection, setSheetSelection] = useState({}) // { addonName: quantity }
  const [showCustom, setShowCustom] = useState(false)
  const [bilaoItems, setBilaoItems] = useState([])
  const [allBilaoItems, setAllBilaoItems] = useState([]) // Store original list for filtering
  const [fixedBilao, setFixedBilao] = useState([])
  const [showFixedSizeModal, setShowFixedSizeModal] = useState(false)
  const [selectedFixedBilao, setSelectedFixedBilao] = useState(null)
  const [bilaoSearchQuery, setBilaoSearchQuery] = useState('')
  const [bilaoConfig, setBilaoConfig] = useState(null)
  const [customSize, setCustomSize] = useState('Large')
  const [customPicked, setCustomPicked] = useState([]) // [{_id,name,price}]
  const resetCustomBilao = ()=> { setCustomPicked([]); setCustomSize('Large'); setBilaoSearchQuery('') }

  const persistCart=(next)=>{ setCart(next); try{ localStorage.setItem('cart',JSON.stringify(next)) }catch{/* ignore */} }
  const addToCart=(it)=>{
    console.log('[cart] add requested', it._id, it.name)
    setCart(prev=>{
      const idx = prev.findIndex(c=> c.productId===it._id)
      let next
      if(idx>=0){
        console.log('[cart] increment quantity for existing', it._id)
        next = [...prev]
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 }
      } else {
        console.log('[cart] push new item', it._id)
  next = [...prev,{productId:it._id,name:it.name,price:it.price,description:it.description,quantity:1}]
      }
      try{ localStorage.setItem('cart',JSON.stringify(next)) }catch{/* ignore */}
      return next
    })
    setCartOpen(true) // always open so user sees result
    // brief badge animation
    requestAnimationFrame(()=>{
      const fab=document.querySelector('.cust-cart-fab .badge')
      if(fab){
        fab.classList.remove('pulse')
        void fab.offsetWidth
        fab.classList.add('pulse')
        setTimeout(()=> fab.classList.remove('pulse'),500)
      }
    })
  }
  const openFixedSizeModal = (item) => {
    setSelectedFixedBilao(item)
    setShowFixedSizeModal(true)
  }
  const addFixedBilaoToCart = (item, selectedSize) => {
    const sizeData = item.sizes.find(s => s.size === selectedSize)
    if (!sizeData) return
    
    setCart(prev=>{
      const next=[...prev, {
        productId: item._id,
        name: `${item.name} (${selectedSize})`,
        price: Number(sizeData.price||0),
        quantity: 1,
        fixedBilao: {
          size: selectedSize,
          minPeople: sizeData.minPeople,
          maxPeople: sizeData.maxPeople,
          description: sizeData.description
        }
      }]
      try{ localStorage.setItem('cart', JSON.stringify(next)) }catch{}
      return next
    })
    setShowFixedSizeModal(false)
    setSelectedFixedBilao(null)
    setCartOpen(true)
  }
  const inc=(idx)=>{
    setCart(prev=>{
      const next=[...prev]; next[idx].quantity+=1; try{localStorage.setItem('cart',JSON.stringify(next))}catch{}; return next
    })
  }
  const dec=(idx)=>{
    setCart(prev=>{
      const next=[...prev]; next[idx].quantity-=1; if(next[idx].quantity<=0){ next.splice(idx,1) } try{localStorage.setItem('cart',JSON.stringify(next))}catch{}; return next
    })
  }
  const removeIdx=(idx)=>{
    setCart(prev=>{ const next=[...prev]; next.splice(idx,1); try{localStorage.setItem('cart',JSON.stringify(next))}catch{}; return next })
  }
  const addAddon=(idx, text)=>{
    const t=(text||'').trim(); if(!t) return;
    setCart(prev=>{
      const next=[...prev];
      const curr=next[idx];
      const addons = Array.isArray(curr.addons) ? curr.addons : [];
      next[idx] = { ...curr, addons: [...addons, t] }
      try{ localStorage.setItem('cart', JSON.stringify(next)) }catch{}
      return next
    })
  }
  const removeAddon=(idx, ai)=>{
    setCart(prev=>{
      const next=[...prev];
      const curr=next[idx];
      const addons = Array.isArray(curr.addons) ? [...curr.addons] : [];
      addons.splice(ai,1);
      next[idx] = { ...curr, addons }
      try{ localStorage.setItem('cart', JSON.stringify(next)) }catch{}
      return next
    })
  }
  // Helper to normalize addons (support both old string format and new object format)
  const normalizeAddons = (addons) => {
    if (!Array.isArray(addons)) return []
    return addons.map(ad => {
      if (typeof ad === 'string') {
        return { name: ad, quantity: 1 }
      }
      return { name: ad.name || '', quantity: ad.quantity || 1 }
    }).filter(ad => ad.name)
  }
  
  const openAddonsSheet = async (idx) => {
    setSheetIndex(idx)
    const current = cart[idx]
    const currentAddons = normalizeAddons(current.addons || [])
    // Convert to object format: { addonName: quantity }
    const selectionObj = {}
    currentAddons.forEach(ad => {
      if (ad.name) {
        selectionObj[ad.name] = ad.quantity || 1
      }
    })
    setSheetSelection(selectionObj)
    // Determine DB category of the item
    const cartLine = cart[idx]
    const itemObj = items.find(p=> p._id===cartLine.productId)
    const dbCatRaw = itemObj ? itemObj.category : undefined
    const dbCat = dbCatRaw || ''
    // If Bilao or no category, just show global add-ons
    if (!dbCat || dbCat==='Bilao') {
      setSheetAddons(globalAddons.slice())
      setSheetOpen(true)
      return
    }
    // If cached, merge cached category list with current global add-ons (dedup)
    if (categoryAddonsCache[dbCat]) {
      const seen = new Set()
      const merged = [...globalAddons, ...categoryAddonsCache[dbCat]].filter(ad => {
        const key = (ad.name||'').trim().toLowerCase()
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      })
      setSheetAddons(merged)
      // Update master list of all add-ons for pricing
      const all = [...merged]
      setAllAddons(all)
      setSheetOpen(true)
      return
    }
    // Fetch category-specific add-ons and merge
    setSheetOpen(true) // open immediately, can show spinner if desired
    try {
      const res = await api(`/addons/public/${encodeURIComponent(dbCat)}`)
      const categoryItems = (res.items||[])
      // Merge & dedupe by case-insensitive name
      const seen = new Set()
      const merged = [...globalAddons, ...categoryItems].filter(ad => {
        const key = (ad.name||'').trim().toLowerCase()
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      })
      setSheetAddons(merged)
      // Cache only the category-specific list; we'll merge with globals at open time to keep globals up-to-date
      const nextCache = { ...categoryAddonsCache, [dbCat]: categoryItems }
      setCategoryAddonsCache(nextCache)
      // Update master list of all add-ons for pricing
      const all = [...globalAddons]
      Object.values(nextCache).forEach(arr => arr.forEach(a => {
        const k=(a.name||'').trim().toLowerCase()
        if (!k) return
        if (!all.some(x => (x.name||'').trim().toLowerCase()===k)) all.push(a)
      }))
      setAllAddons(all)
    } catch(e){
      // On error fallback to global only
      setSheetAddons(globalAddons.slice())
    }
  }
  const updateAddonQuantity = (name, delta) => {
    setSheetSelection(prev => {
      const currentQty = prev[name] || 0
      const newQty = Math.max(0, currentQty + delta)
      const next = { ...prev }
      if (newQty > 0) {
        next[name] = newQty
      } else {
        delete next[name]
      }
      return next
    })
  }
  
  const setAddonQuantity = (name, quantity) => {
    setSheetSelection(prev => {
      const next = { ...prev }
      const qty = Math.max(0, Math.floor(Number(quantity) || 0))
      if (qty > 0) {
        next[name] = qty
      } else {
        delete next[name]
      }
      return next
    })
  }
  
  const applySheetSelection = () => {
    if (sheetIndex < 0) return setSheetOpen(false)
    setCart(prev => {
      const next=[...prev]
      const curr=next[sheetIndex]
      // Create a price map from available addons (case-insensitive)
      const priceMap = new Map()
      sheetAddons.forEach(ad => {
        if (ad.name) {
          const key = String(ad.name).trim().toLowerCase()
          const price = Number(ad.price || 0)
          priceMap.set(key, price)
        }
      })
      // Convert selection object to array of objects with quantities and prices
      const addonsArray = Object.entries(sheetSelection)
        .filter(([name, qty]) => name && qty > 0)
        .map(([name, qty]) => {
          const lookupKey = String(name).trim().toLowerCase()
          const storedPrice = priceMap.get(lookupKey) || 0
          return { 
            name: String(name).trim(), 
            quantity: Number(qty) || 1,
            price: storedPrice // Store price for later use
          }
        })
      next[sheetIndex] = { ...curr, addons: addonsArray }
      try{ localStorage.setItem('cart', JSON.stringify(next)) }catch{}
      return next
    })
    setSheetOpen(false)
    setSheetIndex(-1)
  }
  // Pricing map built from all loaded add-ons so far so previously selected category add-ons still contribute after sheet closes
  const addonsPriceMap = useMemo(()=> Object.fromEntries((allAddons||[]).map(a=> [a.name, Number(a.price||0)])),[allAddons])
  const total=useMemo(()=> {
    return cart.reduce((s,i)=>{
      const base = i.price * i.quantity
      const normalizedAddons = normalizeAddons(i.addons || [])
      const addOnSum = normalizedAddons.reduce((acc, ad) => {
        const addonPrice = addonsPriceMap[ad.name] || 0
        return acc + (addonPrice * (ad.quantity || 1))
      }, 0) * i.quantity
      return s + base + addOnSum
    },0)
  },[cart, addonsPriceMap])

  // (Removed) prefetch by category: using universal add-ons now

  useEffect(()=>{
    let mounted = true
  const load = async ()=> { if (!mounted) return; setLoading(true); try { setItems(await api('/menu/public')) } finally { if(mounted) setLoading(false) } }
    const loadFixedBilao = async ()=> { if (!mounted) return; try { const data = await api('/fixed-bilao/public'); if (mounted) setFixedBilao(data||[]) } catch(e){ if (mounted) setFixedBilao([]) } }
    const init = async ()=> {
      const isOpen = await api('/settings/public/is-open'); if (mounted) setOpen(isOpen.open)
      const loadCustom = async ()=>{
        try{
          const [cfg, items] = await Promise.all([
            api('/bilao-config').catch(()=>null),
            api('/bilao-items/public').catch(()=>[])
          ])
          if (mounted){ 
            setBilaoConfig(cfg||null)
            setAllBilaoItems(items||[])
            setBilaoItems(items||[])
          }
        }catch{ if(mounted){ setBilaoConfig(null); setBilaoItems([]) } }
      }
      await Promise.all([load(), loadFixedBilao(), loadCustom()])
    }
    init()
    const s = getSocket()
    const onMenu = ()=> { load(); loadFixedBilao() }
    const onConnect = ()=> { load(); loadFixedBilao() }
    s.on('menuUpdated', onMenu)
    s.on('connect', onConnect)
    return ()=>{ mounted = false; s.off('menuUpdated', onMenu); s.off('connect', onConnect) }
  },[])

  // Show the closed modal whenever the menu page loads and the shop is closed.
  useEffect(()=>{
    if (open === false) {
      // show modal on each visit while closed; do not persist dismissal
      setShowClosedModal(true)
    }
  }, [open])
  // Debug: log cart changes
  useEffect(()=>{ console.log('[cart] state changed', cart) },[cart])
  useEffect(()=>{ // fetch global add-ons once
    let alive = true
    ;(async()=>{
      try{ const res = await api(`/addons/public`); if(alive){ const items=(res.items||[]); setGlobalAddons(items); setAllAddons(items) } }
      catch(e){ if(alive){ setGlobalAddons([]); setAllAddons([]) } }
    })()
    return ()=>{ alive=false }
  },[])
  useEffect(()=>{ try{ localStorage.setItem('orderNote', orderNote) }catch{} },[orderNote])
  const filtered = useMemo(()=>{
    // For "All", show all non-Bilao menu items; otherwise filter by the mapped DB category
    let list
    if (cat === 'All') {
      list = items.filter(i => i.category !== 'Bilao')
    } else {
      const apiCat = MAP_UI_TO_DB[cat]||cat
      list = items.filter(i=> i.category===apiCat)
    }
    if (search.trim()){
      const q=search.toLowerCase()
      list = list.filter(i=> (i.name||'').toLowerCase().includes(q) || (i.description||'').toLowerCase().includes(q))
    }
    return list
  },[items,cat,search])
  const add=(it)=> addToCart(it)
  return (
    <div className="customer-menu-wrapper">
      <CustomerTopbarDrawer />
      {/* Search Bar */}
      <div className="customer-menu-search cm-search-bar">
        <i className="bi bi-search" style={{fontSize:'1rem',color:'#444'}}></i>
        <input placeholder="Search" value={search} onChange={e=>setSearch(e.target.value)} />
      </div>
      {/* Tabs (Categories / Track) */}
      <div className="customer-menu-tabs cm-tabs-line" style={{display:'flex',justifyContent:'space-around'}}>
        <a className="active" href="#" onClick={e=>e.preventDefault()}>Categories</a>
        <a href="/track" onClick={e=>{e.preventDefault(); window.location.href='/track';}}>Track Order</a>
      </div>
      {/* Category Pills Bar */}
      <div className="category-pills cm-cat-bar">
        {UI_CATS.map(c => (
          <button key={c} className={`category-pill ${cat===c?'active':''}`} onClick={()=>setCat(c)}>{c}</button>
        ))}
      </div>
  {/* closed banner removed: modal handles closed state */}
      {/* Closed popup: appears when store is closed; dismissable but reappears on next visit */}
      {showClosedModal && !open && (
        <div className="ck-modal">
          <div className="ck-modal-backdrop" onClick={()=> setShowClosedModal(false)} />
          <div className="ck-modal-dialog" style={{maxWidth:420, padding:0, borderRadius:10, overflow:'hidden'}}>
            {/* accent bar */}
            <div style={{height:8, background:'#E9C46A'}} />
            <div className="bilao-modal-head" style={{display:'flex',alignItems:'center',justifyContent:'space-between', padding:'12px 14px', gap:12}}>
              <div style={{display:'flex',alignItems:'center',gap:12}}>
                <div style={{width:48,height:48,borderRadius:24,background:'#E9C46A',display:'grid',placeItems:'center'}}>
                  <svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" style={{width:28,height:28}} fill="#4B3425" aria-hidden="true">
                    <g id="_x34_7_x2C__Closed_x2C__shop_x2C__sign_x2C__banned">
                      <g id="XMLID_1452_">
                        <g id="XMLID_1453_">
                          <path d="M486,478.5h-15v-35c0-2.762-2.238-5-5-5h-15V245.116c11.813-5.628,20-17.683,20-31.616     c0-0.108-0.003-24.927-0.003-25.032c-0.004-0.553-0.137-1.295-0.38-1.88c-0.02-0.048-0.046-0.092-0.067-0.14     c-0.065-0.144-0.13-0.289-0.209-0.428l-28.782-50.37c-7.807-13.662-22.432-22.149-38.168-22.149H391V93.666     c0-16.634-13.533-30.166-30.167-30.166H151.166C134.532,63.5,121,77.033,121,93.666V113.5h-12.391     c-15.736,0-30.361,8.487-38.167,22.149l-28.783,50.37c-0.079,0.139-0.144,0.284-0.209,0.428c-0.021,0.048-0.048,0.092-0.067,0.14     c-0.109,0.263-0.188,0.533-0.251,0.807c-0.067,0.301-0.126,0.718-0.129,1.073c0,0.105-0.003,24.924-0.003,25.032     c0,13.934,8.186,25.988,20,31.616V438.5H46c-2.762,0-5,2.238-5,5v35H26c-2.762,0-5,2.238-5,5s2.238,5,5,5     c19.302,0,430.036,0,460,0c2.762,0,5-2.238,5-5S488.762,478.5,486,478.5z M436,238.5c-13.785,0-25-11.215-25-25h50     C461,227.285,449.785,238.5,436,238.5z M51,193.5h50v10H51V193.5z M170.234,123.5l-8.571,60h-49.034l17.143-60H170.234z      M221,123.5v60h-49.234l8.571-60H221z M281,123.5v60h-50v-60H281z M331.663,123.5l8.571,60H291v-60H331.663z M461,203.5h-50v-10     h50V203.5z M171,193.5h50v10h-50V193.5z M231,193.5h50v10h-50V193.5z M291,193.5h50v10h-50V193.5z M351,193.5h50v10h-50V193.5z      M382.228,123.5l17.143,60h-49.034l-8.571-60H382.228z M111,193.5h50v10h-50V193.5z M161,213.5c0,13.785-11.215,25-25,25     c-13.785,0-25-11.215-25-25H161z M221,213.5c0,13.785-11.215,25-25,25c-13.785,0-25-11.215-25-25H221z M281,213.5     c0,13.785-11.215,25-25,25c-13.785,0-25-11.215-25-25H281z M341,213.5c0,13.785-11.215,25-25,25c-13.785,0-25-11.215-25-25H341z      M401,213.5c0,13.785-11.215,25-25,25c-13.785,0-25-11.215-25-25H401z M403.391,123.5c12.157,0,23.455,6.556,29.485,17.111     l24.508,42.889h-47.612l-17.143-60H403.391z M131,93.666c0-11.12,9.047-20.166,20.166-20.166h209.667     c11.12,0,20.167,9.047,20.167,20.166V113.5c-12.123,0-238.963,0-250,0V93.666z M79.125,140.61     c6.029-10.554,17.327-17.11,29.484-17.11h10.762l-17.143,60H54.616L79.125,140.61z M51,213.5h50c0,13.785-11.215,25-25,25     C62.215,238.5,51,227.285,51,213.5z M71,408.5h85c2.762,0,5-2.238,5-5s-2.238-5-5-5H71V248.137     c14.152,2.035,27.797-4.674,35-16.631c6.129,10.173,17.282,16.994,30,16.994c12.718,0,23.871-6.821,30-16.994     c6.129,10.173,17.282,16.994,30,16.994c12.718,0,23.871-6.821,30-16.994c6.129,10.173,17.282,16.994,30,16.994c12.718,0,23.871-6.821,30-16.994     c6.129,10.173,17.282,16.994,30,16.994c12.718,0,23.871-6.821,30-16.994c7.199,11.949,20.835,18.667,35,16.631V398.5h-85     c-2.762,0-5,2.238-5,5s2.238,5,5,5h85v30H295.948c26.783-14.323,45.052-42.564,45.052-75c0-46.869-38.131-85-85-85     s-85,38.131-85,85c0,32.436,18.269,60.677,45.052,75H71V408.5z M256,438.5c-41.356,0-75-33.645-75-75s33.644-75,75-75     c41.355,0,75,33.645,75,75S297.355,438.5,256,438.5z M51,478.5v-30c5.35,0,400.719,0,410,0v30H51z" id="XMLID_1472_"/>
                          <path d="M214.621,330.574c-2.237-2.237-5.977-1.859-7.716,0.793c-15.149,23.099-11.947,54.059,7.611,73.615     c11.079,11.08,25.811,17.182,41.481,17.183c0.001,0,0.002,0,0.003,0c11.474,0,22.584-3.31,32.131-9.57     c2.642-1.73,3.042-5.469,0.793-7.716L214.621,330.574z M221.587,397.912c-14.734-14.734-18.28-37.266-9.398-55.629l65.029,65.03     C259.602,415.855,237.033,413.356,221.587,397.912z" id="XMLID_1469_"/>
                          <path d="M297.483,322.017c-11.08-11.08-25.811-17.183-41.481-17.183c-11.476,0-22.587,3.31-32.135,9.569     c-2.646,1.735-3.037,5.475-0.793,7.717l74.305,74.305c0.942,0.942,2.216,1.465,3.535,1.465c1.681,0,3.255-0.845,4.181-2.258     C320.242,372.534,317.041,341.574,297.483,322.017z M299.811,384.716l-65.03-65.03c17.938-8.697,40.425-5.803,55.631,9.401     C305.146,343.822,308.692,366.353,299.811,384.716z" id="XMLID_1466_"/>
                          <circle cx="473.5" cy="301" id="XMLID_1345_" r="7.5"/>
                          <circle cx="456" cy="116" id="XMLID_1344_" r="7.5"/>
                          <circle cx="411" cy="46" id="XMLID_1343_" r="7.5"/>
                          <circle cx="133.5" cy="31" id="XMLID_1342_" r="7.5"/>
                          <circle cx="33.5" cy="136" id="XMLID_1341_" r="7.5"/>
                          <circle cx="43.5" cy="391" id="XMLID_1340_" r="7.5"/>
                          <path d="M466,78.5c13.785,0,25-11.215,25-25s-11.215-25-25-25c-13.785,0-25,11.215-25,25S452.215,78.5,466,78.5     z M466,38.5c8.272,0,15,6.729,15,15s-6.728,15-15,15s-15-6.729-15-15S457.728,38.5,466,38.5z" id="XMLID_1457_"/>
                          <path d="M56,103.5c19.299,0,35-15.701,35-35s-15.701-35-35-35c-19.299,0-35,15.701-35,35S36.701,103.5,56,103.5     z M56,43.5c13.785,0,25,11.215,25,25s-11.215,25-25,25c-13.785,0-25-11.215-25-25S42.215,43.5,56,43.5z" id="XMLID_1454_"/>
                        </g>
                      </g>
                    </g>
                    <g id="Layer_1" />
                  </svg>
                </div>
                <div>
                  <div className="title" style={{fontSize:18,fontWeight:800, color:'#4B3425'}}>We are closed</div>
                  <div style={{fontSize:13,color:'#6b7280'}}>Not accepting orders right now</div>
                </div>
              </div>
            </div>
            <div style={{ padding: 14, color: '#374151', lineHeight:1.45 }}>
              We're currently closed. Please come back during our operating hours — we look forward to serving you soon.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: 12, gap:8 }}>
              <button className="btn-sec" onClick={()=> setShowClosedModal(false)} style={{borderColor:'#d1c7b1'}}>Dismiss</button>
              
            </div>
          </div>
        </div>
      )}
      {loading && <div className="empty-state">Loading...</div>}
      {!loading && cat!=='Boodle Fight' && cat!=='Bilao' && filtered.length===0 && <div className="empty-state">No items found.</div>}
      {cat==='Bilao' ? (
        <div className="menu-cards-list fixed-bilao-list" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px,1fr))', gap:12}}>
          {fixedBilao.filter(f => !search.trim() || (f.name||'').toLowerCase().includes(search.toLowerCase())).map(item => (
            <div key={item._id} className="menu-item-card">
              {item.imageUrl ? (
                <img src={assetUrl(item.imageUrl)} alt={item.name} className="menu-item-thumb" />
              ) : (
                <div className="menu-item-thumb" style={{display:'grid',placeItems:'center',color:'#666'}}>
                  <i className="bi bi-box-seam"></i>
                </div>
              )}
              <div className="menu-item-body">
                <div className="menu-item-title">{item.name}</div>
                <div className="menu-item-desc">Bilao - 4 Sizes</div>
                {item.sizes && Array.isArray(item.sizes) && item.sizes.length > 0 && (
                  <div className="menu-item-desc" style={{fontSize:11,color:'#6b7280', marginTop:4}}>
                    {item.sizes.map(s => {
                      const desc = s.description ? `Good for ${s.minPeople} to ${s.maxPeople} people ${s.description}` : `Good for ${s.minPeople} to ${s.maxPeople} people`
                      return (
                        <div key={s.size} style={{marginBottom:2}}>
                          <strong>{s.size}:</strong> {desc} - ₱{Number(s.price||0).toFixed(2)}
                        </div>
                      )
                    })}
                  </div>
                )}
                <div className="menu-item-actions">
                  <button className="menu-more-btn" disabled={!open} onClick={()=> openFixedSizeModal(item)}>Select Size</button>
                </div>
              </div>
              <div className="status-indicator">Available</div>
            </div>
          ))}
          {fixedBilao.length===0 && !loading && <div className="empty-state">No bilao items available.</div>}
        </div>
      ) : cat!=='Boodle Fight' ? (
        <div className="menu-cards-list">
        {filtered.map(it=> {
          // Only treat as unavailable if explicitly false; undefined means available
            const unavailable = it.availability === false
          const displayCat = it.category==='Snack'?'Snacks':(it.category==='Sandwiches'?'Sandwich':it.category)
          return (
            <div key={it._id} className={`menu-item-card ${unavailable?'dimmed':''}`}> 
              {it.imageUrl ? <img src={assetUrl(it.imageUrl)} alt={it.name} className="menu-item-thumb" /> : <div className="menu-item-thumb" style={{display:'grid',placeItems:'center',color:'#666'}}><i className="bi bi-image"></i></div>}
              <div className="menu-item-body">
                <div className="menu-item-title">{it.name}</div>
                <div className="menu-item-desc">{it.description||displayCat}</div>
                <div className="menu-item-price">₱{Number(it.price).toFixed(2)}</div>
                <div className="menu-item-actions">
                  <button className="menu-more-btn" disabled={!open||unavailable} onClick={()=>{ console.log('[cart] add button clicked', it._id); add(it) }}>Add to cart</button>
                </div>
              </div>
              <div className={`status-indicator ${unavailable?'unavailable':''}`}>{unavailable?'Not Available':'Available'}</div>
            </div>
          )
        })}
        </div>
      ) : (
        <div className="menu-cards-list bilao-sets-list" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px,1fr))', gap:12}}>
          <div className="menu-item-card bilao-custom-card">
            <div className="menu-item-body">
              <div className="menu-item-title">Customize Your Boodle Fight</div>
              <div className="menu-item-desc">Pick items and size to build your own.</div>
              <div className="menu-item-actions">
                <button className="menu-more-btn" disabled={!open} onClick={()=> { resetCustomBilao(); setShowCustom(true) }}>Start customizing</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customize Bilao Modal */}
      {showCustom && (
        <div className="ck-modal bilao-modal">
          <div className="ck-modal-backdrop" onClick={()=> { resetCustomBilao(); setShowCustom(false) }} />
          <div className="ck-modal-dialog bilao-modal-dialog">
              <div className="bilao-modal-head">
              <div className="title">Customize Your Bilao</div>
                <button className="close" onClick={()=> { resetCustomBilao(); setShowCustom(false) }} aria-label="Close">×</button>
            </div>
            <div className="bilao-modal-body">
              <div className="bilao-modal-toolbar">
                <div className="bilao-capacity-badge">
                  <span className="dot"></span>
                  {customPicked.length} {customPicked.length === 1 ? 'item' : 'items'} selected
                </div>
                {/* Size selector: friendly pills */}
                <div role="radiogroup" aria-label="Bilao size" className="size-pills">
                  {(() => {
                    // Only Large and Extra Large with fixed prices from config
                    const fixedPrices = bilaoConfig?.fixedPrices || {
                      'Large': 1500,
                      'Extra Large': 2000
                    }
                    const sizes = [
                      { name: 'Large', price: fixedPrices.Large || 1500 },
                      { name: 'Extra Large', price: fixedPrices['Extra Large'] || 2000 }
                    ]
                    return sizes.map(sz => {
                      const active = customSize===sz.name
                      return (
                        <button
                          type="button"
                          key={sz.name}
                          role="radio"
                          aria-checked={active}
                          className={`size-pill ${active?'active':''}`}
                          onClick={()=>{
                            if (sz.name===customSize) return
                            setCustomSize(sz.name)
                          }}
                        >
                          <span className="label">{sz.name}</span>
                          <span className="hint">₱{sz.price.toFixed(0)}</span>
                        </button>
                      )
                    })
                  })()}
                </div>
              </div>
              <div className="bilao-search">
                  <i className="bi bi-search" />
                  <input 
                    type="text"
                    placeholder="Search bilao items" 
                    value={bilaoSearchQuery}
                    onChange={(e)=>{
                      const q = e.target.value
                      setBilaoSearchQuery(q)
                      const query = q.trim().toLowerCase()
                      if (!query) {
                        setBilaoItems(allBilaoItems)
                      } else {
                        const filtered = allBilaoItems.filter(item => 
                          (item.name || '').toLowerCase().includes(query)
                        )
                        setBilaoItems(filtered)
                      }
                    }} 
                  />
                </div>
              
              <div className="bilao-items-grid">
                {bilaoItems.map(it => {
                  const active = customPicked.some(p => p._id===it._id)
                  return (
                    <div key={it._id} className="bilao-item-card">
                      <div className="info">
                        <div className="name">{it.name}</div>
                        {it.description && <div className="desc" style={{fontSize:12,color:'#6b7280',marginTop:4}}>{it.description}</div>}
                      </div>
                      {!active ? (
                        <button type="button" className="btn-sec add-btn" aria-pressed={false} onClick={()=> {
                          setCustomPicked(prev=> [...prev, it])
                        }}>
                          <i className="bi bi-plus-lg"></i> Add
                        </button>
                      ) : (
                        <button type="button" className="btn-sec add-btn active" aria-pressed={true} onClick={()=> setCustomPicked(prev=> prev.filter(p=> p._id!==it._id))}>
                          <i className="bi bi-check-lg"></i> Added
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
              {!!customPicked.length && (
                <div className="bilao-selected-row">
                  {customPicked.map(i=> <span key={i._id} className="bilao-chip">{i.name}</span>)}
                </div>
              )}
            </div>
            {(() => { 
              // Fixed prices for Large and Extra Large from config
              const fixedPrices = bilaoConfig?.fixedPrices || {
                'Large': 1500,
                'Extra Large': 2000
              }
              const final = fixedPrices[customSize] || 0
              return (
                <div className="bilao-modal-footer">
                  <div className="bilao-total">
                    Total: ₱{final.toFixed(2)}
                  </div>
                  <div className="bilao-footer-actions">
                    <button className="btn-pri" disabled={!customPicked.length} onClick={()=>{
                      const cartLine = {
                        productId: undefined,
                        name: `Custom Bilao (${customSize})`,
                        price: final,
                        quantity: 1,
                        bilao: {
                          size: customSize,
                          items: customPicked.map(i=> ({ name: i.name, itemId: i._id, quantity: 1 })),
                          total: final
                        }
                      }
                      setCart(prev=>{ const next=[...prev, cartLine]; try{ localStorage.setItem('cart', JSON.stringify(next)) }catch{}; return next })
                      resetCustomBilao();
                      setShowCustom(false); setCartOpen(true)
                    }}>Add to cart</button>
                  </div>
                </div>
              )
            })()}
          </div>
        </div>
      )}
      {/* Floating Cart Button */}
      <button aria-label="Cart" className="cust-cart-fab" onClick={()=> setCartOpen(o=>!o)}>
        <i className="bi bi-bag"></i>
        {cart.length>0 && <span className="badge">{cart.reduce((s,i)=>s+i.quantity,0)}</span>}
      </button>
      {cartOpen && <div className="cust-cart-overlay" onClick={()=>setCartOpen(false)} />}
      <div className={`cust-cart-panel ${cartOpen?'show':''}`} aria-hidden={!cartOpen}>
        <div className="ccp-header">
          <h3>Your Cart</h3>
          <button className="close" onClick={()=>setCartOpen(false)}><i className="bi bi-x-lg"></i></button>
        </div>
        <div className="ccp-body">
          <div className="ccp-order-note">
            <label htmlFor="order-note">Order note</label>
            <textarea id="order-note" placeholder="Add a note for this order (e.g., no onions, extra sauce)" value={orderNote} onChange={e=>setOrderNote(e.target.value)} rows={3} />
          </div>
          {cart.length===0 && <div className="ccp-empty">Cart is empty.</div>}
          {cart.map((it,idx)=> {
            const full = it.description || (items.find(p=>p._id===it.productId)||{}).description
            return (
            <div key={idx} className="ccp-line">
              <div className="info">
                <div className="name">{it.name}</div>
                {full && <div className="desc">{full}</div>}
                {it.note && <div className="note">Note: {it.note}</div>}
                {(() => {
                  const normalizedAddons = normalizeAddons(it.addons || [])
                  if (normalizedAddons.length === 0) return null
                  return (
                    <div className="ccp-addons-chips">
                      {normalizedAddons.map((ad, ai)=> (
                        <span key={ai} className="ccp-addon-chip">
                          {ad.name}{ad.quantity > 1 ? ` ×${ad.quantity}` : ''}
                          <button aria-label="Remove add-on" onClick={()=>removeAddon(idx, ai)}>&times;</button>
                        </span>
                      ))}
                    </div>
                  )
                })()}
                {(() => {
                  const itemObj = items.find(p=>p._id===it.productId)
                  const dbCat = itemObj ? itemObj.category : undefined
                  // Always allow opening add-ons for regular menu items (non-Bilao).
                  // The sheet will fetch and merge global + category add-ons on demand.
                  const showBtn = dbCat !== 'Bilao'
                  return showBtn ? (
                    <div style={{marginTop:6}}>
                      <button type="button" className="ccp-addon-btn" onClick={()=>openAddonsSheet(idx)}>
                        <i className="bi bi-plus-lg"></i> Add-ons
                      </button>
                    </div>
                  ) : null
                })()}
                <div className="price">₱{Number(it.price*it.quantity).toFixed(2)}</div>
              </div>
              <div className="qty-controls">
                <button onClick={()=>dec(idx)} aria-label="Decrease">-</button>
                <span>{it.quantity}</span>
                <button onClick={()=>inc(idx)} aria-label="Increase">+</button>
              </div>
              <button className="remove" onClick={()=>removeIdx(idx)} aria-label="Remove"><i className="bi bi-trash"></i></button>
              {/* Input-based add-ons removed; now using admin-defined selectable add-ons */}
            </div>
          )})}
        </div>
        <div className="ccp-footer">
          <div className="tot">Total: <strong>₱{total.toFixed(2)}</strong></div>
          <div className="actions">
            <button onClick={()=>setCartOpen(false)} className="btn-sec">Close</button>
            <button onClick={()=>{ window.location.href='/cart' }} disabled={!cart.length} className="btn-pri">Check Out</button>
          </div>
        </div>
      </div>
      {/* Bottom sheet for add-ons selection */}
      <div className={`bs-overlay ${sheetOpen?'show':''}`} onClick={()=>setSheetOpen(false)}></div>
      <div className={`bs-panel ${sheetOpen?'show':''}`} role="dialog" aria-modal="true" aria-label="Add-ons">
        <div className="bs-header">
          <div className="bs-title">Choose add-ons</div>
          <button className="bs-close" onClick={()=>setSheetOpen(false)} aria-label="Close"><i className="bi bi-x-lg"></i></button>
        </div>
        <div className="bs-body">
          {sheetAddons.map(ad => {
            const quantity = sheetSelection[ad.name] || 0
            const isSelected = quantity > 0
            return (
              <div key={ad.name} className={`bs-choice-wrapper ${isSelected?'selected':''}`}>
                <div className="bs-choice-info">
                  <span className="bs-choice-name">{ad.name}</span>
                  {ad.price && <span className="bs-choice-price">+₱{Number(ad.price).toFixed(0)}</span>}
                </div>
                {isSelected ? (
                  <div className="bs-choice-qty-controls">
                    <button 
                      type="button" 
                      className="bs-qty-btn bs-qty-minus" 
                      onClick={(e)=>{ e.stopPropagation(); updateAddonQuantity(ad.name, -1) }}
                      aria-label="Decrease quantity"
                    >
                      <i className="bi bi-dash-lg"></i>
                    </button>
                    <input 
                      type="number" 
                      min="0" 
                      value={quantity} 
                      onChange={(e)=> setAddonQuantity(ad.name, e.target.value)}
                      className="bs-qty-input"
                      onClick={(e)=> e.stopPropagation()}
                    />
                    <button 
                      type="button" 
                      className="bs-qty-btn bs-qty-plus" 
                      onClick={(e)=>{ e.stopPropagation(); updateAddonQuantity(ad.name, 1) }}
                      aria-label="Increase quantity"
                    >
                      <i className="bi bi-plus-lg"></i>
                    </button>
                  </div>
                ) : (
                  <button 
                    type="button" 
                    className="bs-choice-add-btn" 
                    onClick={()=> updateAddonQuantity(ad.name, 1)}
                  >
                    <i className="bi bi-plus-lg"></i> Add
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <div className="bs-footer">
          <div className="info">
            {Object.values(sheetSelection).reduce((sum, qty) => sum + qty, 0)} item{Object.values(sheetSelection).reduce((sum, qty) => sum + qty, 0) !== 1 ? 's' : ''} selected
          </div>
          <button className="bs-footer btn-save" onClick={applySheetSelection}>Apply</button>
        </div>
      </div>
      
      {/* Bilao Size Selection Modal */}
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
                  <div key={size.size} style={{padding:16, marginBottom:12, background:'#f9fafb', borderRadius:8, border:'1px solid #e5e7eb', cursor:'pointer'}} 
                    onClick={()=> addFixedBilaoToCart(selectedFixedBilao, size.size)}
                    onMouseEnter={(e)=> e.currentTarget.style.background='#f3f4f6'}
                    onMouseLeave={(e)=> e.currentTarget.style.background='#f9fafb'}>
                    <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8}}>
                      <div style={{fontWeight:700, fontSize:16, color:'#1f2937'}}>{size.size}</div>
                      <div style={{fontWeight:700, fontSize:18, color:'#059669'}}>₱{Number(size.price||0).toFixed(2)}</div>
                    </div>
                    <div style={{fontSize:13, color:'#6b7280'}}>{desc}</div>
                  </div>
                )
              })}
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={()=> setShowFixedSizeModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
