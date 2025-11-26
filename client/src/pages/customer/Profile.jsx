import { useEffect, useMemo, useState } from 'react'
import { api, Auth } from '../../lib/api'
import { getOrderCode } from '../../lib/orderHelpers'
import MobileNoticeModal from '../../components/MobileNoticeModal.jsx'
import '../../customer-menu.css'
import CustomerTopbarDrawer from '../../components/CustomerTopbarDrawer'
import '../../../customer-profile.css'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'

export default function Profile(){
  const [tab,setTab]=useState(()=>{
    const h = (typeof window!== 'undefined' && window.location && window.location.hash) ? window.location.hash.slice(1) : ''
    return ['orders','account','security'].includes(h) ? h : 'orders'
  })
  const [user,setUser]=useState(()=> Auth.user()||{})
  const [orders,setOrders]=useState([])
  const [loading,setLoading]=useState(false)
  const [drawer,setDrawer] = useState(false) // deprecated local drawer; kept if some UI refers to it
  const [confirmState, setConfirmState] = useState({ open:false })
  const [notice,setNotice] = useState({ open:false, title:'', body:'' })
  const [passwordChangeConfirm, setPasswordChangeConfirm] = useState(null) // { currentPassword, newPassword, confirmPassword }
  const [securityMsg, setSecurityMsg] = useState(null) // { type: 'error' | 'success', text: string }

  useEffect(()=>{
    let alive=true
    const load = async()=>{
      try{
        setLoading(true)
        const data = await api('/orders/me',{auth:true})
        if(alive) setOrders(data||[])
        // Also refresh user profile from server so FB photo/name are up to date
        try {
          const me = await api('/auth/me', { auth:true })
          if (alive && me && me.user) setUser(me.user)
        } catch {}
      } finally { if(alive) setLoading(false) }
    }
    load()
    return ()=>{ alive=false }
  },[])

  // react to URL hash changes to switch tabs
  useEffect(()=>{
    const onHash = ()=>{
      const h = window.location.hash.slice(1)
      if(['orders','account','security'].includes(h)) setTab(h)
    }
    window.addEventListener('hashchange', onHash)
    return ()=> window.removeEventListener('hashchange', onHash)
  },[])

  const totals = (o)=> o.items.reduce((s,i)=> s + (i.lineTotal || i.price * i.quantity), 0)
  const statusChip = (s)=>{
    const raw = String(s||'')
    const t = raw.toLowerCase()
    if (['Out for Delivery','Picked Up'].includes(raw)) return <span className="pf-status out">For delivery</span>
    if (t.includes('deliver')) return <span className="pf-status out">For delivery</span>
    if (t.includes('ready')) return <span className="pf-status ready">Ready</span>
    if (t.includes('process') || t.includes('prepar')) return <span className="pf-status processing">Processing</span>
    if (t.includes('delivered')) return <span className="pf-status delivered">Delivered</span>
    if (t.includes('cancel')) return <span className="pf-status canceled" title="Canceled">Canceled</span>
    return <span className="pf-status pending">Pending</span>
  }

  return (
    <div className="customer-menu-wrapper" style={{paddingTop:90}}>
      <CustomerTopbarDrawer />
      <div className="container profile-wrapper">
        <div className="profile-grid">
        <aside className="card profile-aside" style={{padding:12}}>
          <div style={{display:'flex', alignItems:'center', gap:10, marginBottom:10}}>
            <div className="avatar" style={{width:44,height:44,borderRadius:'50%',overflow:'hidden',display:'grid',placeItems:'center',background:'#f3f4f6'}}>
              {user?.photo ? (
                <img src={user.photo} alt={user?.name||'Profile'} style={{width:'100%',height:'100%',objectFit:'cover'}} />
              ) : (
                <i className="bi bi-person" style={{fontSize:26,color:'#9ca3af'}}></i>
              )}
            </div>
            <div>
              <div style={{fontWeight:800}}>{user?.name || 'Your Name'}</div>
              <div style={{color:'#6b7280',fontSize:12}}>{user?.email || 'you@example.com'}</div>
            </div>
          </div>
          <nav className="cm-cat-bar profile-tabs">
            <button className={`category-pill ${tab==='orders'?'active':''}`} onClick={()=>setTab('orders')}>Orders</button>
            <button className={`category-pill ${tab==='account'?'active':''}`} onClick={()=>setTab('account')}>Account</button>
            <button className={`category-pill ${tab==='security'?'active':''}`} onClick={()=>setTab('security')}>Security</button>
          </nav>
        </aside>
        <main className="profile-main">
          {tab==='orders' && (
            <div className="pf-card">
              <div className="pf-title">My Orders</div>
              {loading && <div className="empty-state">Loading...</div>}
              {!loading && orders.length===0 && <div className="empty-state">No orders yet.</div>}
              <div className="pf-section">
                {orders.map(o=> (
                  <div key={o._id} className="card order-row">
                    <div>
                        <div className="order-id">Order {getOrderCode(o).toUpperCase()}</div>
                      <div className="order-date">{new Date(o.createdAt).toLocaleString()}</div>
                      <div style={{marginTop:6, fontSize:12}}>
                        {o.items.map((i,idx)=> (
                          <div key={idx} style={{display:'flex',justifyContent:'space-between'}}>
                            <span>{i.name} × {i.quantity}</span>
                            <span>₱{Number((i.lineTotal || i.price * i.quantity)).toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="order-total">₱{Number(totals(o)).toFixed(2)}</div>
                      <div className="order-status">{statusChip(o.displayStatus || o.status)}</div>
                      {o.status==='Canceled' && o.cancelReason && (
                        <div className="small" style={{marginTop:4, color:'#991b1b'}}>Reason: {o.cancelReason}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {tab==='account' && (
            <div className="pf-card">
              <div className="pf-title">Account</div>
              <div className="pf-sub">Manage your personal information.</div>
              <div className="pf-form">
                <div className="pf-field">
                  <label className="pf-label">Name</label>
                  <input className="pf-input" defaultValue={user?.name||''} />
                </div>
                <div className="pf-field">
                  <label className="pf-label">Phone</label>
                  <input className="pf-input" defaultValue={user?.phoneNumber||''} inputMode="numeric" maxLength={11}
                    onInput={(e)=>{ e.target.value = (e.target.value||'').replace(/\D/g,'').slice(0,11) }}
                  />
                </div>
                <div className="pf-field">
                  <label className="pf-label">Email</label>
                  <input className="pf-input" defaultValue={user?.email||''} disabled />
                </div>
                <div>
                  <button className="btn-pri" onClick={async()=>{
                    try{
                      const card = document.querySelector('.pf-form');
                      const inputs = card?.querySelectorAll('input.pf-input') || []
                      // Rely on labels instead of nth-of-type for resilience
                      const nameEl = Array.from(inputs).find(i=> i.previousElementSibling?.textContent?.trim()==='Name')
                      const phoneEl = Array.from(inputs).find(i=> i.previousElementSibling?.textContent?.trim()==='Phone')
                      const name = nameEl ? nameEl.value.trim() : ''
                      const phoneRaw = phoneEl ? phoneEl.value : ''
                      const phone = (phoneRaw||'').replace(/\D/g,'')
                      if (!name){ window.__APP_TOAST?.({ title:'Name required', body:'Please enter your name.', type:'warning' }); return }
                      if (phone && phone.length !== 11){ window.__APP_TOAST?.({ title:'Invalid phone', body:'Phone must be exactly 11 digits.', type:'warning' }); return }
                      const resp = await api('/customers/profile',{ method:'PUT', auth:true, body:{ name, phoneNumber: phone || undefined } })
                      // Sync local auth user object so new phone reflects immediately across app
                      try {
                        if (resp?.user) {
                          const existing = Auth.user('customer') || Auth.user() || {}
                          const merged = { ...existing, name: resp.user.name, phoneNumber: resp.user.phoneNumber }
                          const token = localStorage.getItem('customer_token') || localStorage.getItem('token')
                          if (token) Auth.save(token, merged)
                          setUser(merged)
                        } else {
                          // Fallback: refetch /auth/me
                          const me = await api('/auth/me', { auth:true })
                          if (me?.user){ setUser(me.user) }
                        }
                      } catch {}
                      setNotice({ open:true, title:'Profile Saved', body:'Your account details were updated.' })
                    }catch(e){ window.__APP_TOAST?.({ title:'Save failed', body:e.message||'Could not save profile', type:'danger' }) }
                  }}>Save</button>
                </div>
              </div>
            </div>
          )}
          {tab==='security' && (
            <div className="pf-card">
              <div className="pf-title">Security</div>
              <div className="pf-sub">Update your password to keep your account secure.</div>
              <div className="pf-form">
                <div className="pf-field">
                  <label className="pf-label">Current Password</label>
                  <input className="pf-input" type="password" id="current-password" />
                </div>
                <div className="pf-field">
                  <label className="pf-label">New Password</label>
                  <input className="pf-input" type="password" id="new-password" />
                </div>
                <div className="pf-field">
                  <label className="pf-label">Confirm New Password</label>
                  <input className="pf-input" type="password" id="confirm-password" />
                </div>
                {securityMsg && (
                  <div
                    style={{
                      marginTop: 4,
                      marginBottom: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      color: securityMsg.type === 'success' ? '#15803d' : '#b91c1c'
                    }}
                  >
                    {securityMsg.text}
                  </div>
                )}
                <div>
          <button className="btn-pri" onClick={()=>{
                    const currentPwdEl = document.getElementById('current-password');
                    const newPwdEl = document.getElementById('new-password');
                    const confirmPwdEl = document.getElementById('confirm-password');
                    
                    const currentPassword = currentPwdEl?.value || '';
                    const newPassword = newPwdEl?.value || '';
                    const confirmPassword = confirmPwdEl?.value || '';
                    setSecurityMsg(null);
                    
                    if (!currentPassword) {
                      setSecurityMsg({ type:'error', text:'Please enter your current password.' });
                      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Current password required', body: 'Please enter your current password.', type: 'warning' });
                      return;
                    }
                    if (!newPassword) {
                      setSecurityMsg({ type:'error', text:'Please enter a new password.' });
                      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'New password required', body: 'Please enter a new password.', type: 'warning' });
                      return;
                    }
                    if (newPassword.length < 6) {
                      setSecurityMsg({ type:'error', text:'New password must be at least 6 characters.' });
                      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Password too short', body: 'New password must be at least 6 characters.', type: 'warning' });
                      return;
                    }
                    if (newPassword !== confirmPassword) {
                      setSecurityMsg({ type:'error', text:'New password and confirmation must match.' });
                      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Passwords do not match', body: 'New password and confirmation must match.', type: 'warning' });
                      return;
                    }
                    
                    // Show confirmation dialog
                    setPasswordChangeConfirm({ currentPassword, newPassword, confirmPassword });
                  }}>Change Password</button>
                </div>
              </div>
            </div>
          )}
        </main>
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
      <ConfirmDialog
        open={!!passwordChangeConfirm}
        title="Change Password?"
        message="Are you sure you want to change your password? A confirmation email will be sent to your registered email address."
        confirmText="YES"
        cancelText="CANCEL"
        type="primary"
        size="sm"
        compact
        onConfirm={async()=>{
          if (!passwordChangeConfirm) return;
          const { currentPassword, newPassword, confirmPassword } = passwordChangeConfirm;
          setPasswordChangeConfirm(null);
          
          try {
            await api('/customers/password', {
              method: 'PUT',
              auth: true,
              body: { currentPassword, newPassword, confirmPassword }
            });
            
            // Clear form
            const currentPwdEl = document.getElementById('current-password');
            const newPwdEl = document.getElementById('new-password');
            const confirmPwdEl = document.getElementById('confirm-password');
            if (currentPwdEl) currentPwdEl.value = '';
            if (newPwdEl) newPwdEl.value = '';
            if (confirmPwdEl) confirmPwdEl.value = '';
            
            setSecurityMsg({ type:'success', text:'Your password has been updated successfully.' });
            if (window.__APP_TOAST) {
              window.__APP_TOAST({
                title: 'Password changed',
                body: 'Your password has been updated successfully. A confirmation email has been sent.',
                type: 'success'
              });
            }
          } catch (e) {
            const msg = e?.message || 'Could not change password. Please try again.';
            let title = 'Password change failed';
            if (msg.includes('Current password is incorrect')) {
              title = 'Incorrect current password';
              setSecurityMsg({ type:'error', text:'The current password you entered is incorrect.' });
            } else if (msg.includes('New password and confirmation do not match')) {
              title = 'Passwords do not match';
              setSecurityMsg({ type:'error', text:'New password and confirmation do not match.' });
            } else if (msg.includes('New password must be at least')) {
              title = 'New password too short';
              setSecurityMsg({ type:'error', text:'New password must be at least 6 characters.' });
            } else if (msg.includes('New password must be different')) {
              title = 'Use a different new password';
              setSecurityMsg({ type:'error', text:'New password must be different from your current password.' });
            } else {
              setSecurityMsg({ type:'error', text: msg });
            }
            if (window.__APP_TOAST) {
              window.__APP_TOAST({
                title,
                body: msg,
                type: 'danger'
              });
            }
          }
        }}
        onCancel={()=> setPasswordChangeConfirm(null)}
      />
      <MobileNoticeModal
        open={notice.open}
        title={notice.title}
        body={notice.body}
        onClose={()=> setNotice(n=> ({...n, open:false}))}
        autoCloseMs={2000}
      />
    </div>
  )
}
