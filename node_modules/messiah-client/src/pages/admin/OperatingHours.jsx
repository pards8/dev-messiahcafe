import { useEffect, useState, useMemo } from 'react';
import { api } from '../../lib/api';
import '../../admin-operating-hours.css';

const DAYS = [
  { key:'mon', label:'Monday' },
  { key:'tue', label:'Tuesday' },
  { key:'wed', label:'Wednesday' },
  { key:'thu', label:'Thursday' },
  { key:'fri', label:'Friday' },
  { key:'sat', label:'Saturday' },
  { key:'sun', label:'Sunday' },
];

// Step (in minutes) for native time input (30m = 1800s). Adjust to 900 for 15m etc.
const TIME_STEP_SECONDS = 1800; // 30 minutes

// Utility: compare two HH:MM 24h strings; returns minutes from midnight
function toMinutes(t){ if(!t) return null; const [h,m]=t.split(':').map(Number); return h*60+m; }

export default function OperatingHours(){
  const [hours,setHours]=useState({}); // state holds 24h strings directly
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [error,setError]=useState('');
  const [msg,setMsg]=useState('');
  const [validation,setValidation]=useState({}); // { mon: 'Close must be after open' }
  // No custom popover now; using native time inputs

  useEffect(()=>{ let mounted=true; (async()=>{ setLoading(true); try { const data=await api('/settings/hours',{auth:true}); if(mounted){ setHours(data); } } catch(e){ setError(e.message);} finally { setLoading(false);} })(); return ()=>{mounted=false}; },[]);

  const change=(day, field, val)=> {
    setHours(prev=> ({...prev, [day]: {...prev[day], [field]: val}}));
    setDirty(true); setMsg(''); setError('');
  };

  // Validate all enabled days: open < close
  useEffect(()=>{
    const v={};
    for(const d of DAYS){
      const ent = hours[d.key];
      if(ent && ent.enabled){
        const o = toMinutes(ent.open); const c = toMinutes(ent.close);
        if(o==null || c==null) {
          v[d.key] = 'Double Check The Time!';
        } else if(c <= o){
          v[d.key] = 'Close must be later than open';
        }
      }
    }
    setValidation(v);
  },[hours]);

  const save= async ()=>{
    setSaving(true); setError(''); setMsg('');
    try {
      // Block save if validation errors exist
      if(Object.keys(validation).length){
        setError('Fix validation errors before saving');
        setSaving(false); return;
      }
      const payload={};
      for(const d of DAYS){
        const ent = hours[d.key]||{};
        payload[d.key]={
          enabled: !!ent.enabled,
          open: ent.enabled? (ent.open||'') : '',
          close: ent.enabled? (ent.close||'') : ''
        };
      }
      await api('/settings/hours',{method:'PUT',auth:true,body:payload});
      setDirty(false); setMsg('Saved');
      setHours(payload); // already 24h
    } catch(e){ setError(e.message||'Save failed'); }
    finally { setSaving(false); }
  };

  // Auto-hide success message after short delay
  useEffect(()=>{
    if(!msg) return; const t=setTimeout(()=> setMsg(''), 2600); return ()=>clearTimeout(t);
  },[msg]);

  const readyHours = useMemo(()=>{
    const out={};
    for(const d of DAYS){
      const ent = hours[d.key] || { enabled:true, open:'07:00', close:'22:00'};
      out[d.key]={ enabled: ent.enabled!==false, open: ent.open||'07:00', close: ent.close||'22:00' };
    }
    return out;
  },[hours]);

  return (
    <div className="op-wrap">
      <h1 className="op-title"><i className="bi bi-clock-history"></i> Operating Hours</h1>
      <div className="page-subtext">Set opening and closing times for each day of the week.</div>
      {loading && <div style={{padding:30}}>Loading...</div>}
      {!loading && (
        <div className="op-card">
          {/* Header row for columns */}
          <div className="op-head">
            <div className="op-day">Day</div>
            <div className="op-switch-spacer">Status</div>
            <div className="op-times-head">
              <span className="op-col-title">Opening</span>
              <span className="op-times-spacer" aria-hidden="true"></span>
              <span className="op-col-title">Closing</span>
            </div>
          </div>
          {DAYS.map(d=>{
            const ent=readyHours[d.key];
            return (
              <div key={d.key} className="op-row">
                <div className="op-day">{d.label}</div>
                <div className="op-switch-wrap">
                  <label className="op-switch" title={ent.enabled ? 'Open' : 'Closed'}>
                    <input type="checkbox" checked={ent.enabled} onChange={e=>change(d.key,'enabled',e.target.checked)} />
                    <span className="op-slider"></span>
                  </label>
                  <span className={`op-switch-text ${ent.enabled? 'on':'off'}`}>{ent.enabled ? 'Open' : 'Closed'}</span>
                </div>
                <div className={`op-time-group ${!ent.enabled?'disabled':''}`}>
                  <input
                    type="time"
                    step={TIME_STEP_SECONDS}
                    className={`op-native-time ${validation[d.key]? 'has-error':''}`}
                    value={ent.open}
                    disabled={!ent.enabled}
                    onChange={e=>change(d.key,'open', e.target.value)}
                  />
                  <span className="op-to">to</span>
                  <input
                    type="time"
                    step={TIME_STEP_SECONDS}
                    className={`op-native-time ${validation[d.key]? 'has-error':''}`}
                    value={ent.close}
                    disabled={!ent.enabled}
                    onChange={e=>change(d.key,'close', e.target.value)}
                  />
                  {validation[d.key] && <span className="op-val-err">{validation[d.key]}</span>}
                </div>
              </div>
            );
          })}
          <div className="op-actions op-actions-inline">
            <div className="op-save-wrap">
              <button className="op-save-btn" disabled={!dirty||saving} onClick={save}>{saving?'Saving...':'Save Changes'}</button>
              {error && <div className="op-mini-status error">{error}</div>}
              {(!error && msg) && <div className="op-mini-status ok">{msg}</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
