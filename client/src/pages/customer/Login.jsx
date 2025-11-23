import { useEffect, useState } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { api, Auth } from '../../lib/api'
import { joinUserRoom } from '../../lib/socket'
import meslogo from '../../../img/meslogo.png'
// Topbar/drawer intentionally omitted on auth pages for a focused experience

export default function Login(){
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [msg,setMsg]=useState(''); const [loading,setLoading]=useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const [emailError, setEmailError] = useState(false)
  const [passwordError, setPasswordError] = useState(false)
  const nav=useNavigate()
  const location = useLocation()
  const loginWithFacebook = ()=>{
    const apiBase = import.meta.env.VITE_API_BASE || 'http://localhost:5000/api';
    const serverOrigin = apiBase.replace(/\/?api\/?$/, '');
    window.location.href = `${serverOrigin}/auth/facebook`;
  }
  // Handle fbToken roundtrip from server OAuth callback
  useEffect(()=>{
    const qs = new URLSearchParams(location.search)
    const fbToken = qs.get('fbToken')
    if (!fbToken) return
    ;(async()=>{
      try{
        // Optimistically store the token and fetch /auth/me to get user profile
        Auth.save(fbToken, { id:'', name:'', email:'', role:'customer' })
        const me = await api('/auth/me', { auth:true })
        if (me && me.user){
          Auth.save(fbToken, { id: me.user.id || me.user._id, name: me.user.name, email: me.user.email, role: me.user.role || 'customer', photo: me.user.photo || null })
          joinUserRoom(me.user.id || me.user._id)
          window.history.replaceState({}, '', '/login')
          return nav('/menu')
        }
      } catch (e) {
        Auth.clear()
        if (window.__APP_TOAST) window.__APP_TOAST({ title:'Facebook login failed', body:e.message || 'Try again.', type:'danger' })
      }
    })()
  }, [location.search])
    const submit=async(e)=>{
      e.preventDefault()
      setLoading(true); setMsg('')
      setEmailError(false)
      setPasswordError(false)
      
      // Validate email format first
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || !emailRegex.test(email)) {
        setMsg('Please enter a valid email address')
        setEmailError(true)
        setLoading(false)
        return
      }
      
      try{
        // Make direct fetch call to avoid api.js redirect logic on 401
        const API_BASE = import.meta.env.VITE_API_BASE || '/api';
        
        // First check if email exists (for better UX to determine which field is wrong)
        // We'll check by attempting to verify OTP or check user existence
        // Since we can't directly check, we'll use a workaround:
        // Try login and if 401, check if it's email or password issue
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok) {
          // Determine error type based on status and message
          if (res.status === 403 && data.message?.includes('verify')) {
            setMsg('Please verify your email before logging in')
            setEmailError(true)
          } else if (res.status === 401) {
            // Check if email exists to determine which field is wrong
            try {
              const checkRes = await fetch(`${API_BASE}/auth/check-email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
              });
              const checkData = await checkRes.json();
              if (checkData.exists) {
                // Email exists, so password is wrong
                setMsg('Wrong password')
                setPasswordError(true)
              } else {
                // Email doesn't exist
                setMsg('Email not found')
                setEmailError(true)
              }
            } catch {
              // If check fails, fallback to highlighting password
              // (assuming email format is valid)
              setMsg('Wrong password')
              setPasswordError(true)
            }
          } else {
            setMsg(data.message || 'Login failed. Please try again.')
            setEmailError(true)
            setPasswordError(true)
          }
          return
        }
        const {token, user} = data;
        Auth.save(token, user); 
        joinUserRoom(user.id); 
        nav('/menu')
      }catch(err){ 
        // If there's a network error or other issue
        setMsg('Wrong email or password')
        setEmailError(true)
        setPasswordError(true)
      } finally{ setLoading(false) }
    }
    
    // Clear error states when user starts typing
    const handleEmailChange = (e) => {
      setEmail(e.target.value)
      if (emailError) setEmailError(false)
      if (msg) setMsg('')
    }
    
    const handlePasswordChange = (e) => {
      setPassword(e.target.value)
      if (passwordError) setPasswordError(false)
      if (msg) setMsg('')
    }
    return (
      <section className="login-hero page-in">
        <div className="login-card pop-in auth-card">
          <div className="text-center mb-3">
            <img src={meslogo} alt="Messiah Cafe" className="brand-logo" />
            <div className="brand-title h3">Messiah Cafe</div>
          </div>
          <form onSubmit={submit}>
            <div className="form-floating mb-3 icon-field">
              <input 
                type="email" 
                className={`form-control ${emailError ? 'is-invalid' : ''}`} 
                id="email" 
                placeholder="name@example.com" 
                value={email} 
                onChange={handleEmailChange}
                style={emailError ? { borderColor: '#dc3545', boxShadow: '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' } : {}}
              />
              <label htmlFor="email">Email</label>
              <span className="if-left" aria-hidden="true"><i className="bi bi-envelope"></i></span>
            </div>
            <div className="form-floating mb-3 icon-field position-relative">
              <input 
                type={showPwd? 'text':'password'} 
                className={`form-control ${passwordError ? 'is-invalid' : ''}`} 
                id="password" 
                placeholder="Password" 
                value={password} 
                onChange={handlePasswordChange}
                style={passwordError ? { borderColor: '#dc3545', boxShadow: '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' } : {}}
              />
              <label htmlFor="password">Password</label>
              <span className="if-left" aria-hidden="true"><i className="bi bi-lock"></i></span>
              <button type="button" className="pw-eye" aria-label={showPwd? 'Hide password':'Show password'} onClick={()=> setShowPwd(v=>!v)}>
                <i className={`bi ${showPwd? 'bi-eye-slash':'bi-eye'}`}></i>
              </button>
            </div>
            {msg && <div className="alert alert-danger py-2 mb-3" role="alert">{msg}</div>}
            <div className="d-flex gap-2">
              <button className="btn btn-primary btn-pill btn-raised w-50" disabled={loading} type="submit">{loading? 'Logging in…':'Login'}</button>
              <Link to="/register" className="btn btn-muted btn-pill btn-raised w-50 text-center">Register</Link>
            </div>
          </form>
          <div className="or-divider" role="separator" aria-label="or"></div>
          <div>
            <button
              type="button"
              className="btn btn-facebook btn-pill btn-raised w-100"
              onClick={loginWithFacebook}
              title="Continue with Facebook"
              aria-label="Continue with Facebook"
            >
              <i className="bi bi-facebook" aria-hidden="true"></i>
              <span>Continue with Facebook</span>
            </button>
          </div>
        </div>
        <div className="auth-footer small text-muted">☕ Welcome back to Messiah Cafe!</div>
      </section>
    )
}
