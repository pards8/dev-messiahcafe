import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import meslogo from '../../../img/meslogo.png'
// Topbar/drawer intentionally omitted on auth pages for a focused experience

export default function Register(){
  const [form, setForm] = useState({name:'',email:'',phone:'',password:''})
  const [msg,setMsg]=useState('')
  const [loading,setLoading]=useState(false)
  const [justRegisteredEmail, setJustRegisteredEmail] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const [showOTP, setShowOTP] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpLoading, setOtpLoading] = useState(false)
  const [devOtpCode, setDevOtpCode] = useState('')
  const nav = useNavigate()
  const loginWithFacebook = ()=>{
    const apiBase = import.meta.env.VITE_API_BASE || 'http://localhost:5000/api';
    const serverOrigin = apiBase.replace(/\/?api\/?$/, '');
    window.location.href = `${serverOrigin}/auth/facebook`;
  }

  // Cooldown tick
  useEffect(()=>{
    if (cooldown <= 0) return
    const t = setInterval(()=> setCooldown(c => c > 0 ? c - 1 : 0), 1000)
    return ()=> clearInterval(t)
  },[cooldown])

  const resend = async ()=>{
    const email = justRegisteredEmail || form.email
    if(!email){ if (window.__APP_TOAST) window.__APP_TOAST({ title:'Register first', body:'Create an account, then you can resend verification.', type:'warning' }); return }
    if(cooldown > 0) return
    setResending(true)
    try{
      const r = await api('/auth/resend-otp',{ method:'POST', body:{ email } })
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Verification sent', body:r.message || `Email sent to ${email}` , type:'success' })
      if (r.otpCode) setDevOtpCode(r.otpCode)
      setCooldown(60)
    }catch(e){ if (window.__APP_TOAST) window.__APP_TOAST({ title:'Resend failed', body:e.message || 'Could not resend email', type:'danger' }) }
    finally{ setResending(false) }
  }
  
  const verifyOTP = async (e) => {
    e?.preventDefault()
    if (!otpCode || otpCode.length !== 6) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Invalid OTP', body:'Please enter a 6-digit verification code', type:'warning' })
      return
    }
    setOtpLoading(true)
    try {
      const email = justRegisteredEmail || form.email
      await api('/auth/verify-otp', { method:'POST', body:{ email, otpCode } })
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Verified!', body:'Your account has been verified. Redirecting to login...', type:'success' })
      setTimeout(()=> nav('/login'), 1500)
    } catch(err) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title:'Verification failed', body:err.message || 'Invalid or expired OTP code', type:'danger' })
    } finally {
      setOtpLoading(false)
    }
  }
  
  const submit=async(e)=>{
    e.preventDefault()
    setMsg(''); setLoading(true)
    try{
      // Frontend validation: phone digits only and exactly 11
      const phone = (form.phone||'').replace(/\D/g,'')
      if (phone && phone.length !== 11){ throw new Error('Phone must be exactly 11 digits') }
      const result = await api('/auth/register',{method:'POST',body:{...form, phone}})
      setJustRegisteredEmail(form.email || '')
      setShowOTP(true)
      if (result.otpCode) {
        setDevOtpCode(result.otpCode)
        setMsg(`Registered! ${result.message || 'Please check your email for the verification code.'} ${result.emailSent ? '' : `Your code is: ${result.otpCode}`}`)
      } else {
        setMsg(result.message || 'Registered! Please check your email for the verification code.')
      }
      setCooldown(60)
    }catch(err){ setMsg(err.message) } finally{ setLoading(false) }
  }
  if (showOTP) {
    return (
      <section className="login-hero page-in">
        <div className="login-card pop-in auth-card">
          <div className="text-center mb-3">
            <img src={meslogo} alt="Messiah Cafe" className="brand-logo" />
            <div className="brand-title h3">Verify Your Email</div>
          </div>
          <form onSubmit={verifyOTP}>
            <p className="text-center text-muted mb-3">
              We sent a 6-digit verification code to <strong>{justRegisteredEmail || form.email}</strong>
            </p>
            {devOtpCode && (
              <div className="alert alert-warning py-2 mb-3" role="alert">
                <small><strong>Dev Mode:</strong> Your code is <code>{devOtpCode}</code></small>
              </div>
            )}
            <div className="form-floating mb-3 icon-field">
              <input 
                type="text" 
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                className="form-control text-center" 
                id="otp" 
                placeholder="000000" 
                value={otpCode} 
                onChange={e=>{
                  const digits = e.target.value.replace(/\D/g,'').slice(0,6)
                  setOtpCode(digits)
                }}
                style={{fontSize:'1.5rem', letterSpacing:'0.5rem', fontWeight:'600'}}
                autoFocus
              />
              <label htmlFor="otp">Enter Verification Code</label>
              <span className="if-left" aria-hidden="true"><i className="bi bi-shield-check"></i></span>
            </div>
            {msg && <div className="alert alert-info py-2" role="alert">{msg}</div>}
            <div className="d-flex gap-2">
              <button className="btn btn-primary btn-pill btn-raised w-100" type="submit" disabled={otpLoading || otpCode.length !== 6}>
                {otpLoading ? 'Verifying…' : 'Verify'}
              </button>
            </div>
            <div className="text-center mt-3">
              <button 
                type="button" 
                className="btn btn-link btn-sm text-muted text-decoration-none p-0" 
                onClick={resend}
                disabled={cooldown > 0 || resending}
              >
                {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend verification code'}
              </button>
            </div>
            <div className="text-center mt-2">
              <button 
                type="button" 
                className="btn btn-link btn-sm text-muted text-decoration-none p-0" 
                onClick={()=> setShowOTP(false)}
              >
                Back to registration
              </button>
            </div>
          </form>
        </div>
        <div className="auth-footer small text-muted">☕ Enter the code sent to your email</div>
      </section>
    )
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
            <input type="text" className="form-control" id="name" placeholder="Your Name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} />
            <label htmlFor="name">Full Name</label>
            <span className="if-left" aria-hidden="true"><i className="bi bi-person"></i></span>
          </div>
          <div className="form-floating mb-3 icon-field">
            <input type="email" className="form-control" id="email" placeholder="name@example.com" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} />
            <label htmlFor="email">Email</label>
            <span className="if-left" aria-hidden="true"><i className="bi bi-envelope"></i></span>
          </div>
          <div className="form-floating mb-3 icon-field">
            <input
              type="tel"
              inputMode="numeric"
              required
              pattern="^[0-9]{11}$"
              title="Enter exactly 11 digits (e.g. 09xxxxxxxxx)"
              maxLength={11}
              autoComplete="tel"
              className="form-control"
              id="phone"
              placeholder="09xxxxxxxxx"
              value={form.phone}
              onChange={e=>{
                const digits = e.target.value.replace(/\D/g,'').slice(0,11)
                setForm({...form,phone:digits})
              }}
              onInvalid={e=>{
                // Provide a clearer validation message than the browser default
                e.target.setCustomValidity('Phone must be exactly 11 digits (e.g. 09xxxxxxxxx)')
              }}
              onInput={e=>{
                // Clear custom message when user edits
                e.target.setCustomValidity('')
                const digits = e.target.value.replace(/\D/g,'').slice(0,11)
                if (digits !== e.target.value) e.target.value = digits
              }}
            />
            <label htmlFor="phone">Phone</label>
            <span className="if-left" aria-hidden="true"><i className="bi bi-telephone"></i></span>
          </div>
          <div className="form-floating mb-3 icon-field position-relative">
            <input type={showPwd? 'text':'password'} className="form-control" id="password" placeholder="Password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} />
            <label htmlFor="password">Password</label>
            <span className="if-left" aria-hidden="true"><i className="bi bi-lock"></i></span>
            <button type="button" className="pw-eye" aria-label={showPwd? 'Hide password':'Show password'} onClick={()=> setShowPwd(v=>!v)}>
              <i className={`bi ${showPwd? 'bi-eye-slash':'bi-eye'}`}></i>
            </button>
          </div>
          {msg && <div className="alert alert-info py-2" role="alert">{msg}</div>}
          <div className="d-flex gap-2">
            <button className="btn btn-primary btn-pill btn-raised w-100" type="submit" disabled={loading}>{loading? 'Creating…':'Register'}</button>
          </div>
          <div className="text-center mt-3">
            <Link to="/login" className="small text-muted text-decoration-none">Already have an Account</Link>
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
      <div className="auth-footer small text-muted">☕ Create your account and enjoy!</div>
    </section>
  )
}
