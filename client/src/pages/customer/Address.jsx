import { useEffect, useState } from 'react'
import { api, Auth } from '../../lib/api'
import DeliveryAddressForm from '../../components/DeliveryAddressForm'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../customer-menu.css'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'

export default function Address(){
  const [addrOpen, setAddrOpen] = useState(false)
  const [savedAddress, setSavedAddress] = useState(null)
  const [addresses, setAddresses] = useState([])
  const [loading, setLoading] = useState(false)
  const [confirmState, setConfirmState] = useState({ open:false })

  useEffect(()=>{
    let active = true
    const fetchAddress = async()=>{
      try{
        setLoading(true)
        const [res, list] = await Promise.all([
          api('/customers/address', { auth:true }).catch(()=>({})),
          api('/customers/addresses', { auth:true }).catch(()=>({ addresses: [] }))
        ])
        if(active){
          setSavedAddress(res?.deliveryAddress || null)
          setAddresses(Array.isArray(list?.addresses) ? list.addresses : [])
        }
      } catch {
        if(active){ setSavedAddress(null); setAddresses([]) }
      } finally {
        if(active) setLoading(false)
      }
    }
    fetchAddress()
    return ()=>{ active = false }
  },[])

  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container" style={{paddingTop:20, paddingBottom:40}}>
        <div className="pf-card">
          <div className="pf-title">Delivery Address</div>
          {loading && <div className="empty-state">Loading...</div>}
          {!loading && !addrOpen && (
            <div style={{display:'grid', gap:10}}>
              <div className="card" style={{padding:12, borderRadius:14}}>
                <div style={{fontWeight:800, marginBottom:6, color:'#3d281f'}}>Saved addresses</div>
                {addresses.length === 0 && <div className="empty-state">No address saved yet.</div>}
                <div style={{display:'grid', gap:8}}>
                  {addresses.map((a, idx)=> {
                    const addressParts = [
                      a.houseNumber && a.street ? `${a.houseNumber}, ${a.street}` : (a.houseNumber || a.street),
                      a.barangay,
                      a.city && a.province ? `${a.city}, ${a.province}` : (a.city || a.province),
                      a.country
                    ].filter(Boolean)
                    return (
                      <div key={idx} className="card" style={{padding:12, borderRadius:12, border:'1px solid #e5e7eb', background:'#fff'}}>
                        <div style={{display:'flex', gap:12, alignItems:'flex-start'}}>
                          <input 
                            type="radio" 
                            name="addr-default" 
                            checked={!!a.isDefault} 
                            onChange={async()=>{
                              try{ const r = await api('/customers/addresses/default', { method:'POST', auth:true, body:{ index: idx } }); setAddresses(r.addresses||[]) }catch{}
                            }} 
                            style={{flexShrink:0, marginTop:2}} 
                          />
                          <div style={{flex:1, minWidth:0}}>
                            {a.isDefault && (
                              <div style={{display:'inline-block', fontSize:'0.7rem', fontWeight:700, color:'#d1b464', background:'#fff7e0', padding:'2px 8px', borderRadius:4, marginBottom:6}}>DEFAULT</div>
                            )}
                            <div style={{display:'flex', flexDirection:'column', gap:4}}>
                              {addressParts.map((part, partIdx) => (
                                <div key={partIdx} style={{fontSize:14, color:'#1f2937', lineHeight:1.5}}>{part}</div>
                              ))}
                            </div>
                          </div>
                          <div style={{display:'flex', gap:6, flexShrink:0, flexDirection:'column'}}>
                            <button className="btn-sec" style={{padding:'6px 12px', fontSize:'0.75rem', whiteSpace:'nowrap', minWidth:60}} onClick={()=>{ setSavedAddress(a); setAddrOpen(true) }}>Edit</button>
                            <button className="btn-sec" style={{padding:'6px 12px', fontSize:'0.75rem', whiteSpace:'nowrap', minWidth:60}} onClick={()=>{
                              const label = addressParts.join(', ')
                              setConfirmState({
                                open:true,
                                title:'Delete address',
                                message:'This will permanently remove this address from your saved list. Continue?',
                                highlight: label,
                                onConfirm: async ()=>{
                                  setConfirmState(s=> ({...s, open:false}))
                                  try { 
                                    const r=await api('/customers/addresses',{ method:'DELETE', auth:true, body:{ index: idx } }); 
                                    setAddresses(r.addresses||[]); 
                                    if (window.__APP_TOAST) window.__APP_TOAST({ title:'Deleted', body:'Address removed.', type:'warning' }) 
                                  } catch {}
                                },
                                onCancel: ()=> setConfirmState(s=> ({...s, open:false}))
                              })
                            }}>Delete</button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
              <div>
                <button className="btn-pri" onClick={()=> { setSavedAddress(null); setAddrOpen(true) }}><i className="bi bi-geo-alt"></i> Add Address</button>
              </div>
            </div>
          )}
          {addrOpen && (
            <div>
              <DeliveryAddressForm
                initialValue={savedAddress||undefined}
                onSaved={async (obj)=>{ 
                  setSavedAddress(obj); 
                  try { 
                    const r = await api('/customers/addresses', { auth:true }); 
                    setAddresses(Array.isArray(r?.addresses)? r.addresses : []) 
                  } catch {}
                  setAddrOpen(false);
                  if (window.__APP_TOAST) window.__APP_TOAST({ title:'Address Saved', body:'Delivery address updated.', type:'success' })
                }}
                saveEndpoint="/customers/address"
                height={300}
              />
            </div>
          )}
        </div>
      </div>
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

