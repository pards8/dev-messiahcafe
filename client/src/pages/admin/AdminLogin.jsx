import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, Auth } from '../../lib/api'
import { joinAdminRoom } from '../../lib/socket'
import meslogo from '../../../img/meslogo.png'

export default function AdminLogin(){
  const [username,setU]=useState('admin')
  const [password,setP]=useState('')
  const [role,setRole]=useState('admin') // admin | cashier | delivery
  const [showPwd, setShowPwd] = useState(false)
  const [loading,setLoading]=useState(false)
  const [msg,setMsg]=useState('')
  const nav=useNavigate()

  // If already authenticated as admin, skip login page
  useEffect(()=>{
    try{
      const u = Auth.user('admin');
      if (Auth.tokenFor('admin') && u && u.role === 'admin') {
        nav('/admin/dashboard', { replace: true })
      }
    }catch{}
  },[nav])
  const onRoleChange = (nextRole) => {
    // If the username matches the previous role or is empty, set it to the selected role for convenience
    setU((prev)=>{
      if (!prev || prev === 'admin' || prev === 'cashier' || prev === 'delivery') return nextRole
      return prev
    })
    setP('')
    setRole(nextRole)
  }

  const submit=async(e)=>{
    e.preventDefault(); setMsg(''); setLoading(true)
    try{
  const {token, admin}=await api('/auth/admin/login',{method:'POST',body:{username,password,role}})
  // Persist as admin; include subrole and a stable admin id for downstream APIs (e.g., deliveries)
  const subrole = (admin?.role || role);
  // Use the actual ID from server (MongoDB ID for individual riders, or "admin:delivery" for shared)
  Auth.save(token,{ id: admin?.id || `admin:${subrole}`, role:'admin', adminRole: subrole, name: admin?.name });
      try { console.debug('[AdminLogin] login ok, token saved') } catch {}
      joinAdminRoom();
  // Redirect to role-specific dashboards
  if ((admin?.role||role) === 'cashier') nav('/cashier')
  else if ((admin?.role||role) === 'delivery') nav('/delivery')
      else nav('/admin/dashboard')
    }catch(err){ setMsg(err.message || 'Invalid username or password.') } finally{ setLoading(false) }
  }
  return (
    <section className="login-hero page-in" style={{minHeight:'100vh', display:'grid', placeItems:'center', padding:'24px'}}>
      <div className="login-card pop-in" role="dialog" aria-labelledby="login-title">
        <div className="text-center mb-3">
          <img src={meslogo} alt="Messiah Cafe" style={{width:56, height:56, objectFit:'contain', borderRadius:12, marginBottom:6, filter:'drop-shadow(0 1px 1px rgba(0,0,0,.15))'}} />
          <div id="login-title" className="brand-title h3 admin-login-title" style={{marginBottom:8}}>Messiah Cafe Admin</div>
          <div className="form-floating mb-3 select-fancy">
            <select id="role" className="form-select rounded-12" value={role} onChange={e=>onRoleChange(e.target.value)}>
              <option value="admin">ADMIN</option>
              <option value="cashier">CASHIER</option>
              <option value="delivery">DELIVERY</option>
            </select>
            <label htmlFor="role">Role</label>
            <span className="select-caret" aria-hidden="true"><i className="bi bi-chevron-down"></i></span>
          </div>
        </div>
        <form onSubmit={submit}>
          <div className="form-floating mb-3">
            <input type="text" className="form-control rounded-12" id="username" placeholder={`Username (e.g., ${role})`} value={username} onChange={e=>setU(e.target.value)} autoFocus />
            <label htmlFor="username">Username</label>
          </div>
          <div className="form-floating mb-2 position-relative">
            <input type={showPwd? 'text':'password'} className="form-control rounded-12" id="password" placeholder={`Password (default: ${role})`} value={password} onChange={e=>setP(e.target.value)} onKeyDown={(e)=>{ if(e.key==='Enter'){ submit(e) } }} />
            <label htmlFor="password">Password</label>
            <button type="button" className="pw-eye" aria-label={showPwd? 'Hide password':'Show password'} onClick={()=> setShowPwd(v=>!v)}>
              <i className={`bi ${showPwd? 'bi-eye-slash' : 'bi-eye'}`}></i>
            </button>
          </div>
          {msg && <div className="error-text" role="alert" aria-live="polite">{msg}</div>}
          <div className="d-flex gap-2 mt-3">
            <button className={`btn btn-primary btn-raised w-100 ${loading? 'loading':''}`} disabled={loading} type="submit">
              {loading && <span className="btn-spinner" aria-hidden="true"></span>}
              {loading? 'Logging in…' : 'Login'}
            </button>
          </div>
          <div className="text-center mt-3 small text-muted">For authorized staff only</div>
        </form>
      </div>
      <div className="login-footer small">© 2025 Messiah Cafe System</div>
    </section>
  )
}
