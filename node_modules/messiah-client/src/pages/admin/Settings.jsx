import { useEffect, useState, useMemo, useRef } from 'react';
import { api, assetUrl } from '../../lib/api';
import ConfirmDialog from '../../components/ConfirmDialog';
import '../../admin-settings.css';

export default function Settings(){
  const [form,setForm]=useState({adminUsername:'',gcashNumber:'',gcashQrUrl:'',defaultDeliveryMinutes:45,deliveryFee:20});
  const [initial,setInitial]=useState(null);
  const [pwd,setPwd]=useState('');
  const [saving,setSaving]=useState(false);
  const [msg,setMsg]=useState('');
  const [err,setErr]=useState('');
  const [touched,setTouched]=useState({});
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [saveAlertOpen, setSaveAlertOpen] = useState(false);
  const [saveAlertLines, setSaveAlertLines] = useState([]);
  // Delivery riders management
  const [riders, setRiders] = useState([]);
  const [riderForm, setRiderForm] = useState({ name: '', username: '', password: '' });
  const [editingRider, setEditingRider] = useState(null);
  const [showRiderModal, setShowRiderModal] = useState(false);
  const [deletingRider, setDeletingRider] = useState(null);
  const [riderSaving, setRiderSaving] = useState(false);
  const [riderErr, setRiderErr] = useState('');

  useEffect(()=>{ let mounted=true; (async()=>{ try{ const data = await api('/settings',{auth:true}); if(mounted){
      setForm({
        adminUsername:data.adminUsername||'',
        cashierUsername:data.cashierUsername||'cashier',
        deliveryUsername:data.deliveryUsername||'delivery',
        gcashNumber:data.gcashNumber||'',
        gcashQrUrl:data.gcashQrUrl||'',
        defaultDeliveryMinutes:data.defaultDeliveryMinutes||45,
        deliveryFee:data.deliveryFee||20
      });
      setInitial({
        adminUsername:data.adminUsername||'',
        cashierUsername:data.cashierUsername||'cashier',
        deliveryUsername:data.deliveryUsername||'delivery',
        gcashNumber:data.gcashNumber||'',
        gcashQrUrl:data.gcashQrUrl||'',
        defaultDeliveryMinutes:data.defaultDeliveryMinutes||45,
        deliveryFee:data.deliveryFee||20
      });
    }} catch(e){ setErr(e.message||'Load failed'); } })(); return ()=>{mounted=false}; },[]);

  // Load riders
  useEffect(()=>{ let mounted=true; (async()=>{ try{ const data = await api('/delivery-riders',{auth:true}); if(mounted) setRiders(data||[]); } catch(e){ console.error('Failed to load riders',e); } })(); return ()=>{mounted=false}; },[]);

  const changed = useMemo(()=>{
    if(!initial) return false;
  const baseDiff = Object.keys(initial).some(k=> initial[k] !== form[k]);
    // Also consider when any of the password fields are set
    const pwTouched = !!pwd || !!form.cashierPassword || !!form.deliveryPassword;
    return baseDiff || pwTouched;
  },[initial,form,pwd]);

  const onChange=(key,val)=>{ setForm(f=>({...f,[key]:val})); setTouched(t=>({...t,[key]:true})); setMsg(''); setErr(''); };

  const validation = useMemo(()=>{
    const v={};
    if(form.adminUsername.trim().length<3) v.adminUsername='At least 3 characters';
    if((form.cashierUsername||'').trim().length<3) v.cashierUsername='At least 3 characters';
    if((form.deliveryUsername||'').trim().length<3) v.deliveryUsername='At least 3 characters';
  if(form.defaultDeliveryMinutes < 1) v.defaultDeliveryMinutes='Must be >= 1';
  if(form.deliveryFee < 0) v.deliveryFee='Cannot be negative';
  // No manual URL entry now; value only comes from upload
    return v;
  },[form]);

  const save=async()=>{
    if(Object.keys(validation).length){ setErr('Fix validation errors'); return; }
    setSaving(true); setErr(''); setMsg('');
    try{
      // Build a small summary of what changed
      const changes = [];
      if (initial) {
        if (form.adminUsername !== initial.adminUsername) changes.push('Admin username updated');
        if (form.cashierUsername !== initial.cashierUsername) changes.push('Cashier username updated');
        if (form.deliveryUsername !== initial.deliveryUsername) changes.push('Delivery username updated');
        if (form.gcashNumber !== initial.gcashNumber) changes.push('GCash number updated');
        if (form.gcashQrUrl !== initial.gcashQrUrl) changes.push('GCash QR updated');
        if (form.defaultDeliveryMinutes !== initial.defaultDeliveryMinutes) changes.push('Default delivery time updated');
        if (form.deliveryFee !== initial.deliveryFee) changes.push('Delivery fee updated');
      }
      if (pwd) changes.push('Admin password changed');
      if (form.cashierPassword) changes.push('Cashier password changed');
      if (form.deliveryPassword) changes.push('Delivery password changed');

      const payload={
        adminUsername: form.adminUsername,
        cashierUsername: form.cashierUsername,
        deliveryUsername: form.deliveryUsername,
        gcashNumber: form.gcashNumber,
        gcashQrUrl: form.gcashQrUrl,
        defaultDeliveryMinutes: form.defaultDeliveryMinutes,
        deliveryFee: form.deliveryFee,
      };
      if(pwd) payload.adminPassword = pwd;
      if(form.cashierPassword) payload.cashierPassword = form.cashierPassword;
      if(form.deliveryPassword) payload.deliveryPassword = form.deliveryPassword;
      await api('/settings',{method:'PUT',auth:true,body:payload});
      setMsg('Saved'); setPwd(''); setInitial(form);
      setSaveAlertLines(changes.length ? changes : ['Settings updated successfully.']);
      setSaveAlertOpen(true);
    }catch(e){ setErr(e.message||'Save failed'); }
    finally{ setSaving(false); }
  };

  // Auto hide success toast
  useEffect(()=>{ if(!msg) return; const t=setTimeout(()=> setMsg(''),2500); return ()=>clearTimeout(t); },[msg]);

  const saveRider = async () => {
    if (!riderForm.name.trim() || !riderForm.username.trim()) {
      setRiderErr('Name and username are required');
      return;
    }
    if (riderForm.username.trim().length < 3) {
      setRiderErr('Username must be at least 3 characters');
      return;
    }
    if (!editingRider && !riderForm.password) {
      setRiderErr('Password is required for new riders');
      return;
    }
    if (riderForm.password && riderForm.password.length < 6) {
      setRiderErr('Password must be at least 6 characters');
      return;
    }
    setRiderSaving(true);
    setRiderErr('');
    try {
      if (editingRider) {
        const payload = {
          name: riderForm.name.trim(),
          username: riderForm.username.trim()
        };
        if (riderForm.password) payload.password = riderForm.password;
        const updated = await api(`/delivery-riders/${editingRider._id}`, { method: 'PUT', auth: true, body: payload });
        setRiders(prev => prev.map(r => r._id === updated._id ? updated : r));
      } else {
        const newRider = await api('/delivery-riders', { method: 'POST', auth: true, body: {
          name: riderForm.name.trim(),
          username: riderForm.username.trim(),
          password: riderForm.password
        }});
        setRiders(prev => [...prev, newRider]);
      }
      setShowRiderModal(false);
      setRiderForm({ name: '', username: '', password: '' });
      setEditingRider(null);
      setMsg('Rider saved successfully');
    } catch (e) {
      setRiderErr(e.message || 'Failed to save rider');
    } finally {
      setRiderSaving(false);
    }
  };

  const deleteRider = async () => {
    if (!deletingRider) return;
    setRiderSaving(true);
    try {
      await api(`/delivery-riders/${deletingRider._id}`, { method: 'DELETE', auth: true });
      setRiders(prev => prev.filter(r => r._id !== deletingRider._id));
      setDeletingRider(null);
      setMsg('Rider deleted successfully');
    } catch (e) {
      setRiderErr(e.message || 'Failed to delete rider');
    } finally {
      setRiderSaving(false);
    }
  };

  const handleQrUpload = async (file) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setErr('Image too large. Max 2MB.'); return; }
    setUploading(true); setErr(''); setMsg('');
    const fd = new FormData(); fd.append('qr', file);
    try{
      const resp = await api('/settings/qr?save=1', { method:'POST', auth:true, body: fd });
      onChange('gcashQrUrl', resp.url);
      setMsg('QR Saved');
    } catch(e){
      setErr(e.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="settings-wrap">
      <h1 className="settings-title"><i className="bi bi-gear-fill"></i> Settings</h1>
      <div className="page-subtext">Manage admin account details, payment setup, and default order settings.</div>
      <div className="settings-card">
        <div className="settings-section">
          <div className="set-inline-row">
            <div className="set-field set-small" style={{flex:1}}>
              <label className="set-label">Admin Username</label>
              <div className="set-icon-wrap">
                <span className="set-icon"><i className="bi bi-person-circle"></i></span>
                <input
                  className={`set-input ${touched.adminUsername && validation.adminUsername ? 'has-error' : ''}`}
                  placeholder="e.g. cafeadmin"
                  value={form.adminUsername}
                  onChange={e=>onChange('adminUsername',e.target.value)}
                />
              </div>
              {touched.adminUsername && validation.adminUsername && (
                <span className="set-help" style={{color:'#b91c1c'}}>{validation.adminUsername}</span>
              )}
            </div>
            <div className="set-field set-small" style={{flex:1}}>
              <label className="set-label">New Password</label>
              <div className="set-icon-wrap">
                <span className="set-icon"><i className="bi bi-shield-lock"></i></span>
                <input
                  className="set-input"
                  type="password"
                  placeholder="Leave blank to keep"
                  value={pwd}
                  onChange={e=>{setPwd(e.target.value); setMsg(''); setErr('');}}
                />
              </div>
              <span className="set-help">8+ chars recommended</span>
            </div>
          </div>
          <hr className="set-divider" />
          <div className="settings-subcard">
            <div className="settings-subcard-title"><i className="bi bi-cash-coin"></i> Cashier (POS) Login</div>
            <div className="set-inline-row">
              <div className="set-field set-small" style={{flex:1}}>
                <label className="set-label">Cashier Username</label>
                <div className="set-icon-wrap">
                  <span className="set-icon"><i className="bi bi-person-badge"></i></span>
                  <input className={`set-input ${touched.cashierUsername && validation.cashierUsername?'has-error':''}`} placeholder="e.g. cashier" value={form.cashierUsername} onChange={e=>onChange('cashierUsername', e.target.value)} />
                </div>
                {touched.cashierUsername && validation.cashierUsername && <span className="set-help" style={{color:'#b91c1c'}}>{validation.cashierUsername}</span>}
              </div>
              <div className="set-field set-small" style={{flex:1}}>
                <label className="set-label">Set New Password</label>
                <div className="set-icon-wrap">
                  <span className="set-icon"><i className="bi bi-key"></i></span>
                  <input className="set-input" type="password" placeholder="Leave blank to keep" onChange={e=> onChange('cashierPassword', e.target.value)} />
                </div>
              </div>
            </div>
          </div>
          <div className="settings-subcard">
            <div className="settings-subcard-title" style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <span><i className="bi bi-people"></i> Delivery Riders</span>
              <button type="button" className="btn btn-sm btn-primary" onClick={()=>{ setEditingRider(null); setRiderForm({ name: '', username: '', password: '' }); setShowRiderModal(true); setRiderErr(''); }}>
                <i className="bi bi-plus-circle"></i> Add Rider
              </button>
            </div>
            <div style={{marginTop:12}}>
              {riders.length === 0 ? (
                <div className="text-muted" style={{padding:'16px', textAlign:'center'}}>No riders added yet. Click "Add Rider" to create one.</div>
              ) : (
                <div style={{display:'flex', flexDirection:'column', gap:8}}>
                  {riders.map(rider => (
                    <div key={rider._id} style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px', background:'#f9fafb', borderRadius:8, border:'1px solid #e5e7eb'}}>
                      <div style={{flex:1}}>
                        <div style={{fontWeight:600, marginBottom:4}}>{rider.name}</div>
                        <div style={{fontSize:13, color:'#6b7280'}}>
                          <span>Username: <strong>{rider.username}</strong></span>
                          {rider.phoneNumber && <span style={{marginLeft:12}}>Phone: {rider.phoneNumber}</span>}
                          {rider.email && <span style={{marginLeft:12}}>Email: {rider.email}</span>}
                        </div>
                        {rider.notes && <div style={{fontSize:12, color:'#9ca3af', marginTop:4}}>{rider.notes}</div>}
                      </div>
                      <div style={{display:'flex', gap:8, alignItems:'center'}}>
                        <button 
                          type="button" 
                          className="btn btn-sm btn-outline-secondary"
                          style={rider.isActive ? {
                            borderColor: '#10b981', 
                            color: '#10b981'
                          } : {
                            borderColor: '#E0B565',
                            color: '#6b4e16'
                          }}
                          onMouseEnter={(e) => {
                            if (rider.isActive) {
                              e.target.style.backgroundColor = '#10b981';
                              e.target.style.color = '#fff';
                            } else {
                              e.target.style.backgroundColor = '#E0B565';
                              e.target.style.color = '#3d281f';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (rider.isActive) {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.color = '#10b981';
                            } else {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.color = '#6b4e16';
                            }
                          }}
                          onClick={async ()=>{
                            try {
                              const updated = await api(`/delivery-riders/${rider._id}`, { 
                                method: 'PUT', 
                                auth: true, 
                                body: { isActive: !rider.isActive } 
                              });
                              setRiders(prev => prev.map(r => r._id === updated._id ? updated : r));
                              try {
                                if (window.__APP_TOAST) {
                                  window.__APP_TOAST({
                                    title: 'Rider updated',
                                    body: `${updated.name} is now ${updated.isActive ? 'active' : 'inactive'}`,
                                    type: 'success'
                                  });
                                }
                              } catch {}
                            } catch (e) {
                              try {
                                if (window.__APP_TOAST) {
                                  window.__APP_TOAST({
                                    title: 'Update failed',
                                    body: e?.message || 'Unable to update rider status',
                                    type: 'danger'
                                  });
                                }
                              } catch {}
                            }
                          }}
                          title={rider.isActive ? 'Deactivate rider' : 'Activate rider'}
                        >
                          <i className={`bi ${rider.isActive ? 'bi-check-circle' : 'bi-x-circle'}`}></i> {rider.isActive ? 'Active' : 'Inactive'}
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={()=>{ setEditingRider(rider); setRiderForm({ name: rider.name, username: rider.username, password: '', isActive: rider.isActive }); setShowRiderModal(true); setRiderErr(''); }}>
                          <i className="bi bi-pencil"></i> Edit
                        </button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={()=>setDeletingRider(rider)}>
                          <i className="bi bi-trash"></i> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <hr className="set-divider" />
          <div className="settings-subcard">
            <div className="settings-subcard-title"><i className="bi bi-credit-card-2-front"></i> Payment (GCash)</div>
            <div className="set-inline-row">
              <div className="set-field set-small">
                <label className="set-label">GCash Number</label>
                <div className="set-icon-wrap">
                  <span className="set-icon"><i className="bi bi-telephone"></i></span>
                  <input className="set-input" placeholder="09xxxxxxxxx" value={form.gcashNumber} onChange={e=>onChange('gcashNumber',e.target.value)} />
                </div>
              </div>
              <div className="set-field set-small" style={{flex:1}}>
                <label className="set-label">Delivery Fee (₱)</label>
                <div className="set-icon-wrap">
                  <span className="set-icon"><i className="bi bi-truck"></i></span>
                  <input type="number" className={`set-input ${touched.deliveryFee && validation.deliveryFee?'has-error':''}`} value={form.deliveryFee} onChange={e=>onChange('deliveryFee', Number(e.target.value))} />
                </div>
                {touched.deliveryFee && validation.deliveryFee && <span className="set-help" style={{color:'#b91c1c'}}>{validation.deliveryFee}</span>}
              </div>
             
            </div>
            <div className="qr-picker-row">
              <div
                className={`upload-dropzone square ${form.gcashQrUrl ? 'has-image' : ''}`}
                onDragOver={(e)=>{ e.preventDefault(); e.currentTarget.classList.add('dragover') }}
                onDragLeave={(e)=>{ e.preventDefault(); e.currentTarget.classList.remove('dragover') }}
                onDrop={async (e)=>{
                  e.preventDefault(); e.currentTarget.classList.remove('dragover')
                  const f = e.dataTransfer?.files?.[0]; if(!f) return;
                  await handleQrUpload(f)
                }}
                onClick={()=>fileRef.current?.click()}
                role="button"
                title="Click or drag a QR image here"
              >
                {form.gcashQrUrl ? (
                  <>
                    <img src={assetUrl(form.gcashQrUrl)} alt="QR" />
                    <div className="overlay-change"><button type="button" className="btn-change">{uploading ? 'Uploading…' : 'Change image'}</button></div>
                  </>
                ) : (
                  <div className="dz-hint">
                    <span className="icon">📷</span>
                    Click to choose or drag QR here
                  </div>
                )}
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:10}}>
                <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
                  <button type="button" className="qr-upload-btn" onClick={()=>fileRef.current?.click()} disabled={uploading}><i className="bi bi-upload"></i> {uploading ? 'Uploading…' : 'Upload QR'}</button>
                  {form.gcashQrUrl && <button type="button" className="qr-remove-btn" onClick={()=>{onChange('gcashQrUrl','')}}><i className="bi bi-x"></i> Remove</button>}
                </div>
                <span className="qr-hint">PNG / JPG up to 2MB. Uploaded file returns a hosted URL.</span>
              </div>
              <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={async e=>{
                const file = e.target.files?.[0]; if(!file) return; await handleQrUpload(file); e.target.value=''; }} />
            </div>
          </div>
        </div>
        <div className="settings-actions">
          <button className="settings-save-btn" disabled={!changed||saving} onClick={save}>{saving?'Saving...':'Save Changes'}</button>
          {err && <div className="settings-toast err">{err}</div>}
          {!err && msg && <div className="settings-toast ok">{msg}</div>}
        </div>
      </div>

      {/* Small alert modal for saved changes */}
      {saveAlertOpen && (
        <div className="modal-overlay" onClick={()=> setSaveAlertOpen(false)}>
          <div
            className="modal modal-centered modal-sm modal-square modal-compact"
            onClick={(e)=> e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-saved-title"
          >
            <div className="modal-header">
              <div className="modal-title" id="settings-saved-title">Changes saved</div>
              <button className="modal-close" onClick={()=> setSaveAlertOpen(false)} aria-label="Close">×</button>
            </div>
            <div className="modal-body">
              <div style={{fontSize:13, color:'#374151', marginBottom:6}}>
                Your admin settings have been updated.
              </div>
              {Array.isArray(saveAlertLines) && saveAlertLines.length > 0 && (
                <ul style={{margin:0, paddingLeft:'1.1rem', fontSize:12, color:'#6b7280'}}>
                  {saveAlertLines.map((line, idx)=>(
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="modal-actions" style={{justifyContent:'flex-end'}}>
              <button className="btn btn-primary btn-sm" type="button" onClick={()=> setSaveAlertOpen(false)}>
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rider Modal */}
      {showRiderModal && (
        <div className="modal-overlay rider-modal-overlay" onClick={()=>{ if(!riderSaving) { setShowRiderModal(false); setRiderErr(''); } }}>
          <div className="modal modal-sm modal-centered rider-modal" onClick={(e)=>e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editingRider ? 'Edit Rider' : 'Add New Rider'}</div>
              <button className="modal-close" onClick={()=>{ if(!riderSaving) { setShowRiderModal(false); setRiderErr(''); } }}>&times;</button>
            </div>
            <div className="modal-body rider-modal-body">
              {riderErr && (
                <div className="rider-error-alert">
                  <i className="bi bi-exclamation-circle me-2"></i>
                  {riderErr}
                </div>
              )}
              <div className="rider-form-field">
                <label className="rider-form-label">
                  Name <span className="rider-required">*</span>
                </label>
                <input 
                  type="text" 
                  className="rider-form-input" 
                  value={riderForm.name} 
                  onChange={e=>setRiderForm({...riderForm, name: e.target.value})} 
                  placeholder="e.g. Juan Dela Cruz" 
                />
              </div>
              <div className="rider-form-field">
                <label className="rider-form-label">
                  Username <span className="rider-required">*</span>
                </label>
                <input 
                  type="text" 
                  className="rider-form-input" 
                  value={riderForm.username} 
                  onChange={e=>setRiderForm({...riderForm, username: e.target.value})} 
                  placeholder="e.g. juan_delacruz" 
                />
                <small className="rider-form-help">At least 3 characters. Used for login.</small>
              </div>
              <div className="rider-form-field">
                <label className="rider-form-label">
                  {editingRider ? 'New Password (leave blank to keep current)' : 'Password'} 
                  <span className="rider-required">{editingRider ? '' : '*'}</span>
                </label>
                <input 
                  type="password" 
                  className="rider-form-input" 
                  value={riderForm.password} 
                  onChange={e=>setRiderForm({...riderForm, password: e.target.value})} 
                  placeholder={editingRider ? 'Leave blank to keep current' : 'At least 6 characters'} 
                />
                <small className="rider-form-help">At least 6 characters</small>
              </div>
            </div>
            <div className="modal-actions rider-modal-actions">
              <button 
                className="rider-btn-secondary" 
                onClick={()=>{ if(!riderSaving) { setShowRiderModal(false); setRiderErr(''); } }} 
                disabled={riderSaving}
              >
                Cancel
              </button>
              <button 
                className="rider-btn-primary" 
                onClick={saveRider} 
                disabled={riderSaving}
              >
                {riderSaving ? (
                  <>
                    <span className="rider-spinner"></span>
                    Saving...
                  </>
                ) : (
                  editingRider ? 'Update Rider' : 'Create Rider'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={!!deletingRider}
        title="Delete Rider?"
        message={`Are you sure you want to delete "${deletingRider?.name}"? This action cannot be undone.`}
        confirmText={riderSaving ? 'Deleting...' : 'Delete'}
        cancelText="Cancel"
        type="danger"
        size="sm"
        disabled={riderSaving}
        onConfirm={deleteRider}
        onCancel={()=>setDeletingRider(null)}
      />
    </div>
  );
}
