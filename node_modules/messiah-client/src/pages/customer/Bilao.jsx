import { useEffect, useState } from 'react'
import { api, assetUrl } from '../../lib/api'
import { getSocket } from '../../lib/socket'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'

export default function Bilao(){
  const [sets,setSets]=useState([])
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')

  useEffect(()=>{
    let mounted = true
    const load = async ()=>{
      setLoading(true); setError('')
      try { const data = await api('/bilao-sets/public'); if (mounted) setSets(data||[]) }
      catch(e){ if (mounted) setError(e.message||'Failed to load bilao sets') }
      finally{ if (mounted) setLoading(false) }
    }
    load()
    const s = getSocket()
    const onAny = ()=> load()
    s.on('menuUpdated', onAny)
    s.on('ordersUpdated', onAny)
    s.on('connect', onAny)
    return ()=>{ mounted=false; s.off('menuUpdated', onAny); s.off('ordersUpdated', onAny); s.off('connect', onAny) }
  },[])

  const addToCart = (set)=>{
    const cart = JSON.parse(localStorage.getItem('cart')||'[]')
    cart.push({
      type: 'bilao-set',
      productId: set._id,
      name: `${set.name} (${set.size})`,
      price: Number(set.price||0),
      quantity: 1,
      bilao: {
        size: set.size,
        items: (set.items||[]).map(i=> ({ name: i.name, itemId: i.itemId, quantity: i.quantity }))
      }
    })
    localStorage.setItem('cart', JSON.stringify(cart))
    try {
      if (typeof window !== 'undefined' && window.__APP_TOAST) {
        window.__APP_TOAST({ title: 'Added to cart', body: `${set.name} (${set.size}) added.`, type: 'success' })
      }
    } catch {}
  }

  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container">
      <h2>Bilao Sets</h2>
      {error && <div className="alert alert-danger">{error}</div>}
      {loading ? (
        <div>Loading...</div>
      ) : (
        <div className="row" style={{display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:12}}>
          {sets.map(set => (
            <div className="card" key={set._id} style={{display:'flex',flexDirection:'column'}}>
              {set.imageUrl ? (
                <img src={assetUrl(set.imageUrl)} alt={set.name} style={{width:'100%',height:140,objectFit:'cover',borderRadius:6}} />
              ) : (
                <div style={{height:140,display:'grid',placeItems:'center',background:'#f3f4f6',color:'#9ca3af',borderRadius:6}}>
                  <i className="bi bi-box-seam" style={{fontSize:'28px'}}></i>
                </div>
              )}
              <div style={{padding:10,flex:1}}>
                <div style={{fontWeight:800}}>{set.name}</div>
                <div style={{color:'#6b7280'}}>Size: {set.size}</div>
                <div style={{fontSize:12,color:'#6b7280',marginTop:6}}>
                  {(set.items||[]).map((i,idx)=> <span key={idx}>{i.name} x{i.quantity}{idx < (set.items?.length||0)-1 ? ', ' : ''} </span>)}
                </div>
                <div style={{marginTop:8,fontWeight:700}}>₱{Number(set.price||0).toFixed(0)}</div>
              </div>
              <div style={{display:'flex',gap:8,padding:'10px'}}>
                <button className="btn btn-primary" onClick={()=> addToCart(set)} style={{width:'100%'}}>Add to Cart</button>
              </div>
            </div>
          ))}
          {sets.length===0 && <div style={{color:'#6b7280'}}>No bilao sets available.</div>}
        </div>
      )}
      </div>
    </div>
  )
}
