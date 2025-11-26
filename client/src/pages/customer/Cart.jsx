import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import DeliveryAddressForm from '../../components/DeliveryAddressForm'
import { api, Auth, assetUrl } from '../../lib/api'
import { getSocket } from '../../lib/socket'
import '../../customer-cart-overlay.css'
import '../../customer-checkout.css'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import '../../customer-menu.css'

// Basic checkout page leveraging existing cart (localStorage) and settings endpoints
export default function Cart(){
  const navigate = useNavigate()
  const [cart,setCart]=useState(()=>{ try{return JSON.parse(localStorage.getItem('cart')||'[]')}catch{return[]} })
  const [orderType,setOrderType]=useState('pickup') // 'delivery' | 'pickup'
  const [payment,setPayment]=useState('cod') // 'cod' | 'gcash'
  const [gcashRef,setGcashRef]=useState('') // 13-digit reference
  const [gcashProof,setGcashProof]=useState(null) // File object
  const [gcashProofUrl,setGcashProofUrl]=useState('') // Uploaded URL from server
  const [uploading,setUploading]=useState(false)
  const [address,setAddress]=useState('')
  const [showAddressForm,setShowAddressForm]=useState(false)
  const [savedAddressObj,setSavedAddressObj]=useState(null)
  const [settings,setSettings]=useState({ gcashNumber:'', gcashQrUrl:'', defaultDeliveryMinutes:30, deliveryFee:20 })
  const [showQr,setShowQr]=useState(false)
  const [placing,setPlacing]=useState(false)
  const [distanceFee,setDistanceFee]=useState(null)
  const [distanceKm,setDistanceKm]=useState(null)
  const [feeLoading,setFeeLoading]=useState(false)
  const [showTotals,setShowTotals]=useState(false)
  const [orderNote, setOrderNote] = useState(() => { try { return localStorage.getItem('orderNote') || '' } catch { return '' } })
  const [addons, setAddons] = useState([])
  const [addresses, setAddresses] = useState([])
  const [addrMenuOpen, setAddrMenuOpen] = useState(false)
  const [confirmState, setConfirmState] = useState({ open:false })
  // Hoisted helper so it's safe to use above in hooks
  function composeAddr(a){
    if(!a) return ''
    return [a.houseNumber,a.street,a.barangay,a.city,a.province].filter(Boolean).join(', ')
  }
  const selectedIndex = useMemo(() => {
    if(!Array.isArray(addresses) || !addresses.length) return -1
    const idx = addresses.findIndex(a => composeAddr(a) === address)
    return idx
  }, [addresses, address])

  // Delivery fee uses distance-based if computed, otherwise fallback to settings base
  const deliveryFee = useMemo(()=> {
    if(orderType!=='delivery') return 0;
    if(distanceFee!=null) return distanceFee;
    return settings.deliveryFee||0;
  },[orderType, distanceFee, settings.deliveryFee])
  const addonsPriceMap = useMemo(()=> Object.fromEntries((addons||[]).map(a=> [a.name, Number(a.price||0)])),[addons])
  
  // Helper to normalize addons (support both old string format and new object format)
  const normalizeAddons = (addons) => {
    if (!Array.isArray(addons)) return []
    // Create case-insensitive price lookup map
    const priceLookup = new Map()
    Object.entries(addonsPriceMap).forEach(([name, price]) => {
      priceLookup.set(name.toLowerCase().trim(), price)
    })
    
    return addons.map(ad => {
      if (typeof ad === 'string') {
        const lookupKey = ad.toLowerCase().trim()
        return { 
          name: ad, 
          quantity: 1, 
          price: priceLookup.get(lookupKey) || addonsPriceMap[ad] || 0 
        }
      }
      const name = ad.name || ''
      const lookupKey = name.toLowerCase().trim()
      // Use stored price if available and > 0, otherwise look it up
      const storedPrice = ad.price !== undefined && ad.price !== null ? Number(ad.price) : null
      const lookedUpPrice = priceLookup.get(lookupKey) || addonsPriceMap[name] || 0
      return { 
        name, 
        quantity: ad.quantity || 1,
        price: storedPrice !== null && storedPrice > 0 ? storedPrice : lookedUpPrice
      }
    }).filter(ad => ad.name)
  }
  
  const subtotal = useMemo(()=> {
    return cart.reduce((s,i)=> {
      const base = Number(i.price || 0) * Number(i.quantity || 1)
      const normalizedAddons = normalizeAddons(i.addons || [])
      const addOnSum = normalizedAddons.reduce((acc, ad) => {
        // Use the price from the normalized addon (which includes stored price or lookup)
        const addonPrice = Number(ad.price || 0)
        const addonQty = Number(ad.quantity || 1)
        return acc + (addonPrice * addonQty)
      }, 0) * Number(i.quantity || 1)
      const lineTotal = base + addOnSum
      return s + lineTotal
    },0)
  },[cart, addonsPriceMap])
  const total = useMemo(()=> subtotal + deliveryFee, [subtotal,deliveryFee])

  const loadPublic = async ()=>{
    try{ const pay = await api('/settings/public/payment'); setSettings(s=>({...s,...pay})) }catch(e){ console.warn('settings load fail',e) }
  }
  useEffect(()=>{ loadPublic() },[])
  // Enforce prepayment for pickup: automatically switch to GCash when pickup is chosen
  useEffect(()=>{
    if (orderType === 'pickup') setPayment('gcash')
  }, [orderType])
  // Prefill default address (if any) and compute distance-based fee
  useEffect(()=>{
    let alive = true
    ;(async()=>{
      try{
        const list = await api('/customers/addresses', { auth:true }).catch(()=>({ addresses: [] }))
        const addressesArr = Array.isArray(list?.addresses) ? list.addresses : []
        if(alive) setAddresses(addressesArr)
        const def = addressesArr.find(a=> a.isDefault) || addressesArr[0]
        if(def && alive){
          setSavedAddressObj(def)
          const composed = [def.houseNumber,def.street,def.barangay,def.city,def.province].filter(Boolean).join(', ')
          setAddress(composed)
          // Prefer delivery if we have a default address
          setOrderType('delivery')
          if(def.coords){
            setFeeLoading(true)
            try{
              const r = await api('/customers/delivery-fee',{ method:'POST', auth:true, body:{ coords: def.coords } })
              if(alive){ setDistanceFee(r.fee); setDistanceKm(r.distanceKm) }
            }catch{ if(alive){ setDistanceFee(null); setDistanceKm(null) } }
            finally{ if(alive) setFeeLoading(false) }
          }
        }
      }catch{
        /* ignore */
      }
    })()
    return ()=>{ alive = false }
  },[])

  // Load/refresh addresses when Delivery is selected
  useEffect(()=>{
    if(orderType !== 'delivery') return
    let active = true
    ;(async()=>{
      try{
        const list = await api('/customers/addresses', { auth:true }).catch(()=>({ addresses: [] }))
        if(active) setAddresses(Array.isArray(list?.addresses) ? list.addresses : [])
      }catch{ if(active) setAddresses([]) }
    })()
    return ()=>{ active = false }
  },[orderType])

  const computeFeeFor = async(a)=>{
    if(!a?.coords) { setDistanceFee(null); setDistanceKm(null); return }
    setFeeLoading(true)
    try{
      const r = await api('/customers/delivery-fee',{ method:'POST', auth:true, body:{ coords: a.coords } })
      setDistanceFee(r.fee); setDistanceKm(r.distanceKm)
    }catch{ setDistanceFee(null); setDistanceKm(null) }
    finally{ setFeeLoading(false) }
  }
  useEffect(()=>{ // fetch universal add-ons once for pricing reconciliation
    let alive=true
    ;(async()=>{ 
      try{ 
        const res = await api('/addons/public')
        if(alive) {
          const items = res.items || []
          setAddons(items)
          // If cart has addons without prices, we'll use this map to look them up
        }
      }catch(e){ 
        console.warn('Failed to load addons for pricing:', e)
        if(alive) setAddons([]) 
      } 
    })()
    return ()=>{ alive=false }
  },[])
  useEffect(()=>{
    const s = getSocket();
    const onSettings=()=>{ loadPublic() }
    s.on('settingsUpdated', onSettings)
    return ()=>{ s.off('settingsUpdated', onSettings) }
  },[])
  useEffect(()=>{ localStorage.setItem('cart',JSON.stringify(cart)) },[cart])

  const inc=(idx)=> setCart(prev=>{ const next=[...prev]; next[idx].quantity+=1; return next })
  const dec=(idx)=> setCart(prev=>{ const next=[...prev]; next[idx].quantity-=1; if(next[idx].quantity<=0) next.splice(idx,1); return next })
  const clear=()=>{
    setConfirmState({
      open: true,
      title: 'Clear cart',
      message: 'This will remove all items from your cart. This action cannot be undone.',
      onConfirm: ()=>{ 
        setConfirmState(s=> ({...s, open:false}))
        setCart([])
        try { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Cart cleared', body:'Your cart is now empty.', type:'warning' }) } catch {}
      },
      onCancel: ()=> setConfirmState(s=> ({...s, open:false}))
    })
  }

  const placeOrder=async()=>{
    if(!cart.length) return
    if(orderType==='delivery' && !address.trim()){
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Address required', body:'Please enter delivery address.', type:'warning' })
      return
    }
    // Enforce prepayment for pickup
    if(orderType==='pickup' && payment!=='gcash'){
      window.__APP_TOAST?.({ title:'Prepayment required', body:'Pickup orders require GCash payment before ordering.', type:'warning' })
      return
    }
    // If GCash selected, ensure ref + proof
    if(payment==='gcash'){
      if(!/^\d{13}$/.test(gcashRef.trim())){
        window.__APP_TOAST?.({ title:'GCash reference required', body:'Enter 13-digit GCash reference number.', type:'warning' })
        return
      }
      if(!gcashProofUrl){
        window.__APP_TOAST?.({ title:'Payment proof required', body:'Upload screenshot of GCash payment.', type:'warning' })
        return
      }
    }
    if(!Auth.tokenFor('customer')){
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Login required', body:'Please log in to place an order.', type:'warning' })
      return navigate('/login')
    }
    setPlacing(true)
    try{
      const mapType = orderType==='delivery' ? 'Delivery' : 'Pickup'
      const items = cart.map(i=> {
        const normalizedAddons = normalizeAddons(i.addons || [])
        const unitAddonsTotal = normalizedAddons.reduce((acc, ad) => {
          // Use the price from the normalized addon (which includes stored price or lookup)
          const addonPrice = ad.price || 0
          return acc + (addonPrice * (ad.quantity || 1))
        }, 0)
        const lineTotal = (i.price + unitAddonsTotal) * i.quantity
        const base = {
          productId: i.productId,
          name: i.name,
          quantity: i.quantity,
          price: i.price,
          unitAddonsTotal,
          lineTotal
        }
        if (i.bilao) base.bilao = i.bilao
        if (i.fixedBilao) base.fixedBilao = i.fixedBilao
        // Send as array of display strings; include quantity prefix when > 1 so
        // order tracking / confirmation screens can show "2x extra cheese"
        if (normalizedAddons.length > 0) {
          base.addons = normalizedAddons.map(ad => {
            const qty = ad.quantity || 1
            return qty > 1 ? `${qty}x ${ad.name}` : ad.name
          })
        }
        return base
      })
  const payload = { items, totalPrice: total, orderType: mapType, address: mapType==='Delivery' ? address : '', note: orderNote, paymentMethod: payment, gcashRef: payment==='gcash'? gcashRef.trim() : undefined, gcashProofUrl: payment==='gcash'? gcashProofUrl : undefined }
  const order = await api('/orders', { method:'POST', auth:true, body: payload })
  try { localStorage.setItem('last_order_id', String(order._id)) } catch {}
      // Keep QR visible after submission if gcash selected
      if(payment==='gcash'){
        setShowQr(true)
      }
      try { localStorage.removeItem('cart'); localStorage.removeItem('orderNote') } catch {}
      setCart([])
      navigate(`/order-confirmed?id=${encodeURIComponent(order._id)}`)
    } finally { setPlacing(false) }
  }

  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="checkout-wrapper">
      <div className="d-flex align-items-center gap-2">
  <button type="button" onClick={() => window.history.back()} className="ck-back-btn">
    <i className="bi bi-caret-left-fill"></i>
    <span className="ck-back-row-label">Back</span>
  </button>
</div>


      <div className="ck-card ck-cart-items">
         <h2 className="ck-title">Your Cart</h2>
        {cart.length===0 && <div className="ck-empty">Cart is empty.</div>}
        {cart.map((it,idx)=> (
          <div key={idx} className="ck-item-row">
            <div className="ck-item-main">
              <div className="ck-item-name">{it.name}</div>
              {it.description && <div className="ck-item-desc">{it.description}</div>}
              {(() => {
                const normalizedAddons = normalizeAddons(it.addons || [])
                if (normalizedAddons.length > 0) {
                  return (
                    <div className="ck-item-addons" style={{marginTop:4, fontSize:'0.85rem', color:'#6b7280'}}>
                      <div style={{fontWeight:600}}>Add-ons:</div>
                      <ul style={{margin:'2px 0 0', paddingLeft:'1.1rem'}}>
                        {normalizedAddons.map((ad, ai) => (
                          <li key={ai}>
                            {ad.quantity && ad.quantity > 1 ? `${ad.quantity}x ${ad.name}` : ad.name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                }
                return null
              })()}
              <div className="ck-item-lineprice">{
                (()=>{
                  const normalizedAddons = normalizeAddons(it.addons || [])
                  const unitAddonsTotal = normalizedAddons.reduce((acc, ad) => {
                    // Use the price from the normalized addon (which includes stored price or lookup)
                    const addonPrice = Number(ad.price || 0)
                    const addonQty = Number(ad.quantity || 1)
                    return acc + (addonPrice * addonQty)
                  }, 0)
                  const basePrice = Number(it.price || 0)
                  const itemQty = Number(it.quantity || 1)
                  const addOnSum = unitAddonsTotal * itemQty
                  const line = (basePrice * itemQty) + addOnSum
                  return (
                    <div>
                      <div style={{fontSize:'0.9rem', fontWeight:600}}>₱{Number(line).toFixed(2)}</div>
                      {unitAddonsTotal > 0 && (
                        <div style={{fontSize:'0.75rem', color:'#6b7280', marginTop:2}}>
                          ₱{basePrice.toFixed(2)} + ₱{unitAddonsTotal.toFixed(2)} add-ons
                        </div>
                      )}
                    </div>
                  )
                })()
              }</div>
            </div>
            <div className="ck-item-qty">
              <div className="ck-qty-box">
                <button onClick={()=>dec(idx)} aria-label="Decrease">−</button>
                <span>{it.quantity}</span>
                <button onClick={()=>inc(idx)} aria-label="Increase">+</button>
              </div>
            </div>
          </div>
        ))}
        {!!cart.length && <button onClick={clear} className="ck-clear-btn">Clear</button>}
      </div>
      <div className="ck-card ck-order-type">
        <div className="ck-section-label">How would you like to receive your order?</div>
        {[
          {key:'pickup',label:'Pick Up',icon:'🧺'},
          {key:'delivery',label:'Delivery',icon:'🚚'}
        ].map(o=> (
          <label
            key={o.key}
            className={`ck-order-option ${orderType===o.key?'active':''}`}
            onClick={()=>setOrderType(o.key)}
            role="button"
            aria-pressed={orderType===o.key}
          >
            <span>{o.label} <span className="ck-option-icn">{o.icon}</span></span>
            <div className="ck-order-right">{orderType===o.key && <span className="ck-order-check"><i className="bi bi-check-lg"></i></span>}</div>
            <input className="ck-visually-hidden" type="radio" name="ordertype" checked={orderType===o.key} onChange={()=>setOrderType(o.key)} />
          </label>
        ))}
        {orderType==='delivery' && (
          <div className="ck-address-block">
            {!!addresses.length && (
              <div className="ck-address-select">
                <div className="ck-section-label" style={{marginTop:10}}>Choose an address</div>
                <div className={`ck-select-wrap ${addrMenuOpen?'open':''}`}>
                  <button type="button" className="ck-select-display" onClick={()=> setAddrMenuOpen(o=>!o)} aria-haspopup="listbox" aria-expanded={addrMenuOpen}>
                    <span className="ck-select-text">
                      {selectedIndex>=0 ? `${composeAddr(addresses[selectedIndex])}${addresses[selectedIndex]?.isDefault ? ' (Default)' : ''}` : 'Select saved address…'}
                    </span>
                    <span className="ck-select-caret"><i className="bi bi-chevron-down"></i></span>
                  </button>
                  {addrMenuOpen && (
                    <div className="ck-select-menu" role="listbox">
                      {addresses.map((a, idx)=> {
                        const label = `${composeAddr(a)}${a.isDefault ? ' (Default)' : ''}`
                        const selected = idx === selectedIndex
                        return (
                          <button
                            type="button"
                            key={idx}
                            role="option"
                            aria-selected={selected}
                            className={`ck-option ${selected? 'selected':''}`}
                            onClick={async ()=>{
                              setAddrMenuOpen(false)
                              setSavedAddressObj(a)
                              setAddress(label.replace(' (Default)',''))
                              await computeFeeFor(a)
                            }}
                          >
                            <span className="ck-option-radio">{selected ? <i className="bi bi-check-lg"></i> : <i className="bi bi-circle" style={{opacity:.35}}></i>}</span>
                            <span className="ck-option-label">{label}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
                <div style={{marginTop:8}}>
                  <button type="button" className="ck-map-btn" onClick={()=>{ setSavedAddressObj(null); setShowAddressForm(true); setAddrMenuOpen(false) }}>
                    <span className="ck-map-btn-icn"><i className="bi bi-plus-lg"></i></span>
                    <span className="ck-map-btn-label">Add new address</span>
                  </button>
                </div>
              </div>
            )}
            {!addresses.length && (
              <div className="ck-address-select">
                <div className="ck-section-label" style={{marginTop:10}}>Add an address</div>
                <button type="button" className="ck-map-btn" onClick={()=>{ setSavedAddressObj(null); setShowAddressForm(true) }}>
                  <span className="ck-map-btn-icn"><i className="bi bi-geo-alt-fill"></i></span>
                  <span className="ck-map-btn-label">Use Map to add address</span>
                </button>
              </div>
            )}
            {showAddressForm && (
              <div className="ck-map-form-wrapper" id="delivery-map-panel">
                <DeliveryAddressForm
                  initialValue={savedAddressObj||undefined}
                  onSaved={(obj)=>{
                    setSavedAddressObj(obj)
                    const composed = [obj.houseNumber,obj.street,obj.barangay,obj.city,obj.province].filter(Boolean).join(', ')
                    setAddress(composed)
                    setShowAddressForm(false)
                    // trigger distance fee calculation
                    if(obj.coords){
                      setFeeLoading(true)
                      api('/customers/delivery-fee',{ method:'POST', auth:true, body:{ coords: obj.coords }})
                        .then(r=>{ setDistanceFee(r.fee); setDistanceKm(r.distanceKm) })
                        .catch(()=>{ setDistanceFee(null); setDistanceKm(null) })
                        .finally(()=> setFeeLoading(false))
                    }
                    // refresh saved addresses so the new one appears in the dropdown
                    api('/customers/addresses', { auth:true })
                      .then(r=>{ setAddresses(Array.isArray(r?.addresses)? r.addresses : []) })
                      .catch(()=>{})
                  }}
                  onCancel={()=>{
                    setShowAddressForm(false)
                    setSavedAddressObj(null)
                  }}
                  // saveEndpoint can be adapted once backend exists; currently will try and may fail silently if 404
                  saveEndpoint="/customers/address"
                  height={260}
                />
              </div>
            )}
          </div>
        )}
        {orderType==='pickup' && (
          <div className="ck-address-block">
            <div className="ck-hint" role="note">For pickup orders, prepayment is required to ensure order commitment. Cash on Delivery is not available for pickup.</div>
          </div>
        )}
      </div>
      <div className="ck-card ck-payment">
        <div className="ck-section-label">Choose your payment method</div>
        <button onClick={()=>{ if(orderType!=='pickup') setPayment('cod') }} disabled={orderType==='pickup'} aria-disabled={orderType==='pickup'} className={`ck-pay-method ${payment==='cod'?'selected':''} ${orderType==='pickup'?'disabled':''}`}>
          <div className="ck-pay-left">
            <div className="ck-pay-title">Cash on Delivery</div>
            <div className="ck-pay-desc">{orderType==='pickup' ? 'Not available for pickup orders.' : 'Pay with cash upon receiving your order.'}</div>
          </div>
          <div className="ck-pay-right">{payment==='cod' && <span className="ck-check"><i className="bi bi-check-lg"></i></span>}</div>
        </button>
        <button onClick={()=>{ setPayment('gcash'); loadPublic(); setShowQr(true) }} className={`ck-pay-method ${payment==='gcash'?'selected':''}`}>
          <div className="ck-pay-left">
            <div className="ck-pay-title">GCash</div>
            <div className="ck-pay-desc">Scan QR to pay digitally.</div>
          </div>
          
            <div className="ck-pay-right">{payment==='gcash' && <span className="ck-check"><i className="bi bi-check-lg"></i></span>}</div>
        </button>
        {payment && (
        <div className="ck-pay-summary">Payment method: <strong>{payment==='gcash' ? 'GCash' : 'Cash on Delivery'}</strong></div>
      )}
      {payment==='gcash' && (
        <div className="ck-gcash-proof-block" style={{marginTop:12, display:'grid', gap:10}}>
          <div className="ck-section-label" style={{marginBottom:0}}>GCash Payment Verification (Required)</div>
          <div className="small text-muted">Upload a screenshot of your GCash payment and enter the 13-digit reference number.</div>
          <div className="d-flex flex-column gap-2">
            <div>
              <label className="form-label" style={{fontSize:13, fontWeight:600}}>GCash Reference Number</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={13}
                className="form-control form-control-sm"
                value={gcashRef}
                onChange={e=> setGcashRef(e.target.value.replace(/\D/g,'').slice(0,13))}
                placeholder="Enter 13-digit reference"
              />
            </div>
            <div>
              <label className="form-label" style={{fontSize:13, fontWeight:600}}>Payment Screenshot</label>
              {!gcashProofUrl && (
                <input
                  type="file"
                  accept="image/*"
                  className="form-control form-control-sm"
                  disabled={uploading}
                  onChange={async e=>{
                    const file = e.target.files?.[0]
                    if(!file) return
                    setGcashProof(file)
                    setUploading(true)
                    try{
                      const fd = new FormData()
                      fd.append('file', file)
                      const resp = await api('/upload', { method:'POST', auth:true, body: fd })
                      if(resp?.url){ setGcashProofUrl(resp.url); window.__APP_TOAST?.({ title:'Uploaded', body:'Payment screenshot saved.', type:'success' }) }
                    }catch(err){ window.__APP_TOAST?.({ title:'Upload failed', body: err.message||'Could not upload image', type:'danger' }) }
                    finally{ setUploading(false) }
                  }}
                />
              )}
              {gcashProofUrl && (
                <div className="ck-proof-preview" style={{display:'flex', flexDirection:'column', gap:6}}>
                  <img src={assetUrl(gcashProofUrl)} alt="Payment Proof" style={{maxWidth:180, borderRadius:8, border:'1px solid #ddd'}} />
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={()=>{ setGcashProofUrl(''); setGcashProof(null); }}>Replace</button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={()=>{ setGcashProofUrl(''); setGcashProof(null); }}>Remove</button>
                  </div>
                </div>
              )}
            </div>
            {(!/^\d{13}$/.test(gcashRef.trim()) || !gcashProofUrl) && (
              <div className="small" style={{fontWeight:600,color: '#b91c1c'}}>
                GCash reference & screenshot required before ordering.
              </div>
            )}
          </div>
        </div>
      )}
      </div>
      
      {/* Totals moved to action bar */}
      <div className={`ck-action-bar ${showTotals?'show-panel':''}`}>
        <div className="ck-total-chip" onClick={()=>setShowTotals(v=>!v)} role="button" aria-expanded={showTotals}>
          <div className="ck-total-chip-main">
            <span className="ck-total-label">Total</span>
            <span className="ck-total-amount">₱{total.toFixed(2)}</span>
          </div>
          <span className="ck-total-caret"><i className="bi bi-chevron-up"></i></span>
        </div>
        <button
          disabled={!cart.length||placing || (payment==='gcash' && (!/^\d{13}$/.test(gcashRef.trim()) || !gcashProofUrl))}
          onClick={placeOrder}
          className="ck-order-btn"
          title={payment==='gcash' && (!/^\d{13}$/.test(gcashRef.trim()) || !gcashProofUrl) ? 'Provide GCash reference & screenshot first' : 'Place order'}
        >{placing? 'Placing...' : 'Order Now'}</button>
        <div className="ck-totals-slide" aria-hidden={!showTotals}>
          <div className="ck-totals-slide-inner">
            <div className="ck-tline"><span>Subtotal</span><span>₱{subtotal.toFixed(2)}</span></div>
            <div className="ck-tline"><span>Delivery Fee</span><span>{orderType==='delivery' ? (feeLoading? '…' : `₱${deliveryFee.toFixed(2)}`) : '₱0.00'}</span></div>
            {orderType==='delivery' && distanceKm!=null && !feeLoading && <div className="ck-tline small"><span>Distance</span><span>{distanceKm} km</span></div>}
            <div className="ck-divider"></div>
            {!!orderNote && <div className="ck-tline small"><span>Order Note</span><span style={{maxWidth:'60%', textAlign:'right'}}>{orderNote}</span></div>}
            <div className="ck-tline total"><span>Total</span><span>₱{total.toFixed(2)}</span></div>
          </div>
        </div>
      </div>
      {showQr && payment==='gcash' && (
        <div className="ck-modal">
          <div className="ck-modal-backdrop" onClick={()=>setShowQr(false)} />
          <div className="ck-modal-dialog">
            <h3>Scan GCash QR</h3>
            {settings.gcashQrUrl ? (
              <img src={assetUrl(settings.gcashQrUrl) + '?v=' + encodeURIComponent(settings.gcashNumber || '')} alt="GCash QR" className="ck-qr-img" />
            ) : <div className="ck-empty-qr">No QR uploaded by admin.</div>}
            {settings.gcashNumber && <div className="ck-gcash-num">GCash: {settings.gcashNumber}</div>}
            <button onClick={()=>setShowQr(false)} className="ck-close-modal">Close</button>
          </div>
        </div>
      )}
          <ConfirmDialog
            open={!!confirmState.open}
            title={confirmState.title}
            message={confirmState.message}
            confirmText="Clear"
            type="danger"
            onConfirm={confirmState.onConfirm}
            onCancel={confirmState.onCancel}
          />
        </div>
    </div>
  )
}
