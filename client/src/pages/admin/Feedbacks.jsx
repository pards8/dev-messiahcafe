import { useEffect, useMemo, useState, useRef } from 'react';
import { api, Auth } from '../../lib/api';
import { getOrderCode } from '../../lib/orderHelpers'
import { getSocket, joinAdminRoom } from '../../lib/socket';
import RatingStars from '../../components/RatingStars.jsx';
import { DateRange } from 'react-date-range';
import 'react-date-range/dist/styles.css';
import 'react-date-range/dist/theme/default.css';
import '../../admin-feedback.css';
import '../../admin-feedback-daterange.css';

const SORTS=[
  {label:'Newest First', value:'newest'},
  {label:'Oldest First', value:'oldest'},
  {label:'Rating (High → Low)', value:'ratingDesc'},
  {label:'Rating (Low → High)', value:'ratingAsc'}
];

export default function Feedbacks(){
  const [fbs,setFbs]=useState([]);
  const [sort,setSort]=useState('newest');
  const [loading,setLoading]=useState(false);
  const [aiBusy,setAiBusy]=useState(false);
  const [aiText,setAiText]=useState('');
  const [aiOpen,setAiOpen]=useState(false);
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [dateRange, setDateRange] = useState([
    {
      startDate: null,
      endDate: null,
      key: 'selection'
    }
  ]);
  const dateRangeRef = useRef(null);

  const loadFeedbacks = async () => {
    setLoading(true);
    try {
      const d = await api('/feedbacks', { auth: true });
      setFbs(d);
    } catch (e) {
      console.error('[Feedbacks] Failed to load:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    loadFeedbacks();
    
    // Join admin room and listen for feedback updates
    joinAdminRoom();
    const s = getSocket();
    const onFeedbackUpdated = (newFeedback) => {
      if (mounted) {
        console.log('[Feedbacks] New feedback received:', newFeedback);
        // Reload feedbacks to get the latest list
        loadFeedbacks();
      }
    };
    s.on('feedbackUpdated', onFeedbackUpdated);
    
    return () => {
      mounted = false;
      s.off('feedbackUpdated', onFeedbackUpdated);
    };
  }, []);

  // Close date range picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dateRangeRef.current && !dateRangeRef.current.contains(event.target)) {
        setDateRangeOpen(false);
      }
    };

    if (dateRangeOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dateRangeOpen]);

  // Filter feedbacks by date range
  const filteredFbs = useMemo(() => {
    if (!dateRange[0].startDate || !dateRange[0].endDate) {
      return fbs; // No filter applied
    }
    const start = new Date(dateRange[0].startDate);
    const end = new Date(dateRange[0].endDate);
    // Set time to start/end of day for proper comparison
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    
    return fbs.filter(fb => {
      const fbDate = new Date(fb.createdAt);
      return fbDate >= start && fbDate <= end;
    });
  }, [fbs, dateRange]);

  const stats = useMemo(()=>{
    if(!filteredFbs.length) return { count:0, avg:0 };
    const sum = filteredFbs.reduce((a,b)=> a + (b.stars||0),0);
    return { count: filteredFbs.length, avg: sum / filteredFbs.length };
  },[filteredFbs]);

  const sorted = useMemo(()=>{
    const arr=[...filteredFbs];
    switch(sort){
      case 'oldest': arr.sort((a,b)=> new Date(a.createdAt)-new Date(b.createdAt)); break;
      case 'ratingDesc': arr.sort((a,b)=> b.stars - a.stars || (new Date(b.createdAt)-new Date(a.createdAt))); break;
      case 'ratingAsc': arr.sort((a,b)=> a.stars - b.stars || (new Date(b.createdAt)-new Date(a.createdAt))); break;
      default: arr.sort((a,b)=> new Date(b.createdAt)-new Date(a.createdAt));
    }
    return arr;
  },[filteredFbs,sort]);

  const handleDateRangeChange = (item) => {
    setDateRange([item.selection]);
  };

  const clearDateRange = () => {
    setDateRange([{
      startDate: null,
      endDate: null,
      key: 'selection'
    }]);
    setDateRangeOpen(false);
  };

  const generateInsight = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setAiOpen(true);
    setAiText('Generating insight…');
    try {
      const token = Auth.tokenFor('admin');
      if (!token) {
        setAiText('Admin login required. Please open Admin Login and sign in again.');
        return;
      }
      const res = await fetch('/api/feedbacks/ai-summary?limit=120', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.message || `Failed to generate insight (HTTP ${res.status})`;
        if (res.status === 429) {
          setAiText(`${msg}\n\nRate limit reached. Please wait ~30 seconds before trying again.`);
        } else if (res.status === 401 || res.status === 403) {
          setAiText('Admin session expired or invalid. Please log in again from the Admin Login page.');
        } else {
          const hint = data?.hint ? `\n\nHint: ${data.hint}` : '';
          setAiText(msg + hint);
        }
        return;
      }
      setAiText(data?.summary || 'No insight generated.');
    } catch (e) {
      const msg = e?.message || 'Failed to generate insight.';
      setAiText(msg);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="fb-page">
      <div className="fb-header">
        <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:16, marginBottom:8}}>
          <h1 style={{margin:0}}>Customer Feedback</h1>
          <button
            className="btn btn-primary"
            onClick={generateInsight}
            disabled={aiBusy}
            style={{display:'flex', alignItems:'center', gap:8}}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink:0}}>
              <path 
                fill="none" 
                stroke="#1b1406" 
                strokeLinecap="round" 
                strokeLinejoin="round" 
                strokeMiterlimit="10" 
                strokeWidth="2" 
                d="m9.96 14.863l.886 3.099c.332 1.16 1.976 1.16 2.308 0l.885-3.099a1.2 1.2 0 0 1 .824-.824l3.099-.885c1.16-.332 1.16-1.976 0-2.308l-3.099-.885a1.2 1.2 0 0 1-.824-.824l-.885-3.099c-.332-1.16-1.976-1.16-2.308 0l-.885 3.099a1.2 1.2 0 0 1-.824.824l-3.099.885c-1.16.332-1.16 1.976 0 2.308l3.099.885a1.2 1.2 0 0 1 .824.824M4.43 19.716l.376 1.508c.05.202.338.202.388 0l.377-1.508a.2.2 0 0 1 .145-.145l1.508-.377c.202-.05.202-.337 0-.388l-1.508-.377a.2.2 0 0 1-.145-.145l-.377-1.508c-.05-.202-.338-.202-.388 0l-.377 1.508a.2.2 0 0 1-.145.145l-1.508.377c-.202.05-.202.337 0 .388l1.508.377a.2.2 0 0 1 .145.145m14.001-14l.376 1.508c.05.202.337.202.388 0l.377-1.508a.2.2 0 0 1 .145-.145l1.508-.377c.202-.05.202-.338 0-.388l-1.508-.377a.2.2 0 0 1-.145-.145l-.377-1.508c-.05-.202-.337-.202-.388 0l-.377 1.508a.2.2 0 0 1-.145.145l-1.508.377c-.202.05-.202.338 0 .388l1.508.377a.2.2 0 0 1 .145.145"
              />
            </svg>
            {aiBusy ? 'Generating…' : 'AI Insight'}
          </button>
        </div>
        <div className="fb-sub">Monitor and analyze customer reviews and ratings.</div>
        {aiOpen && (
          <div className="modal-overlay" onClick={()=> setAiOpen(false)}>
            <div className="modal modal-lg modal-centered modal-brand" onClick={e=> e.stopPropagation()}>
              <div className="modal-header brand">
                <div className="modal-title" style={{display:'flex', alignItems:'center', gap:8}}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path 
                      fill="none" 
                      stroke="#E9C46A" 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                      strokeMiterlimit="10" 
                      strokeWidth="2" 
                      d="m9.96 14.863l.886 3.099c.332 1.16 1.976 1.16 2.308 0l.885-3.099a1.2 1.2 0 0 1 .824-.824l3.099-.885c1.16-.332 1.16-1.976 0-2.308l-3.099-.885a1.2 1.2 0 0 1-.824-.824l-.885-3.099c-.332-1.16-1.976-1.16-2.308 0l-.885 3.099a1.2 1.2 0 0 1-.824.824l-3.099.885c-1.16.332-1.16 1.976 0 2.308l3.099.885a1.2 1.2 0 0 1 .824.824M4.43 19.716l.376 1.508c.05.202.338.202.388 0l.377-1.508a.2.2 0 0 1 .145-.145l1.508-.377c.202-.05.202-.337 0-.388l-1.508-.377a.2.2 0 0 1-.145-.145l-.377-1.508c-.05-.202-.338-.202-.388 0l-.377 1.508a.2.2 0 0 1-.145.145l-1.508.377c-.202.05-.202.337 0 .388l1.508.377a.2.2 0 0 1 .145.145m14.001-14l.376 1.508c.05.202.337.202.388 0l.377-1.508a.2.2 0 0 1 .145-.145l1.508-.377c.202-.05.202-.338 0-.388l-1.508-.377a.2.2 0 0 1-.145-.145l-.377-1.508c-.05-.202-.337-.202-.388 0l-.377 1.508a.2.2 0 0 1-.145.145l-1.508.377c-.202.05-.202.338 0 .388l1.508.377a.2.2 0 0 1 .145.145"
                    />
                  </svg>
                  AI Feedback Insight
                </div>
                <button className="modal-close" onClick={()=> setAiOpen(false)}>×</button>
              </div>
              <div className="modal-body" style={{whiteSpace:'pre-wrap'}}>
                {aiText}
              </div>
              <div className="modal-actions">
                <button className="btn-secondary" onClick={()=> setAiOpen(false)}>Close</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div style={{display:'flex',alignItems:'flex-start',gap:20,flexWrap:'wrap'}}>
        <div className="fb-stats-grid" style={{flex:1}}>
          <div className="fb-stat-card">
            <div className="fb-stat-title"><i className="bi bi-chat-dots"></i> Total Reviews</div>
            <div className="fb-stat-value">{stats.count}</div>
            <div className="fb-stat-note">All-time feedback received</div>
          </div>
          <div className="fb-stat-card">
            <div className="fb-stat-title"><i className="bi bi-star"></i> Average Rating</div>
            <div className="fb-stat-value" style={{fontSize:'2rem'}}>{stats.avg.toFixed(1)} <span style={{fontSize:'1.1rem',fontWeight:600}}>/ 5</span></div>
            <div className="fb-stat-note">Based on {stats.count} review{stats.count!==1?'s':''}</div>
          </div>
        </div>
        <div style={{display:'flex', gap:12, alignItems:'center', flexWrap:'wrap', justifyContent:'flex-end'}}>
          <div style={{position:'relative'}} ref={dateRangeRef}>
            <button 
              type="button"
              className="btn btn-primary" 
              onClick={()=> setDateRangeOpen(!dateRangeOpen)}
              style={{
                display:'flex', 
                alignItems:'center', 
                gap:8,
                padding: '10px 18px',
                fontSize: '0.95rem',
                fontWeight: 700,
                boxShadow: '0 2px 8px rgba(233, 196, 106, 0.3)',
                border: '2px solid #d0a95a'
              }}
            >
              <i className="bi bi-calendar-range" style={{fontSize: '1.1rem'}}></i>
              {dateRange[0].startDate && dateRange[0].endDate 
                ? `${dateRange[0].startDate.toLocaleDateString()} - ${dateRange[0].endDate.toLocaleDateString()}`
                : 'Filter by Date Range'}
            </button>
            {dateRangeOpen && (
              <div className="fb-daterange-picker" onClick={(e)=> e.stopPropagation()}>
                <DateRange
                  ranges={dateRange}
                  onChange={handleDateRangeChange}
                  months={2}
                  direction="horizontal"
                  showDateDisplay={false}
                />
                <div style={{display:'flex', gap:8, padding:'12px 16px', borderTop:'1px solid #e5e7eb', justifyContent:'flex-end'}}>
                  <button 
                    type="button"
                    className="btn btn-secondary btn-sm" 
                    onClick={clearDateRange}
                  >
                    Clear
                  </button>
                  <button 
                    type="button"
                    className="btn btn-primary btn-sm" 
                    onClick={()=> setDateRangeOpen(false)}
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {loading && <div style={{padding:30, textAlign:'center', color:'#6b7280'}}>
        <div style={{display:'inline-flex', alignItems:'center', gap:8}}>
          <div className="spinner-border spinner-border-sm" role="status" style={{width:'1rem', height:'1rem', borderWidth:'2px'}}>
            <span className="visually-hidden">Loading...</span>
          </div>
          <span>Loading feedback...</span>
        </div>
      </div>}
      {!loading && !sorted.length && (
        <div style={{padding:30, textAlign:'center', color:'#6b7280'}}>
          {dateRange[0].startDate && dateRange[0].endDate 
            ? 'No reviews found for this date range.'
            : 'No feedback yet.'}
        </div>
      )}
      <div className="fb-list">
        {sorted.map(f=> {
          const date = new Date(f.createdAt);
          const displayDate = date.toLocaleDateString(undefined,{ year:'numeric', month:'long', day:'numeric'});
          const customerName = f?.customerId?.name || null;
          const initials = f.isAnonymous ? 'A' : (customerName ? customerName.charAt(0).toUpperCase() : 'C');
          return (
            <div key={f._id} className="fb-card">
              <div className="fb-rating-pill"><i className="bi bi-star-fill" style={{color:'#f5c518'}}></i> {f.stars}/5</div>
              <div className="fb-card-header">
                <div className="fb-avatar" aria-label="Customer avatar">{initials}</div>
                <div className="fb-meta">
                  <div className="fb-customer">{f.isAnonymous ? 'Anonymous' : (customerName || `Customer #${f.customerId ? String(f.customerId).slice(-4) : '—'}`)}</div>
                  <div className="fb-date"><i className="bi bi-clock"></i> {displayDate}</div>
                </div>
              </div>
              <div className="fb-overall">Overall Rating: <RatingStars value={f.stars} /></div>
              {Boolean(f.comment && String(f.comment).trim()) && (
                <div className="fb-quote">{`"${String(f.comment).trim()}"`}</div>
              )}
              <div className="fb-divider"></div>
              <div className="fb-subratings">
                <div className="fb-subrating-block">
                  <div className="fb-subrating-title">Food Quality</div>
                  <RatingStars value={typeof f.q2 === 'number' ? f.q2 : f.stars} size={14} />
                  <div className="fb-subrating-score">{typeof f.q2 === 'number' ? f.q2 : f.stars}/5</div>
                </div>
                <div className="fb-subrating-block">
                  <div className="fb-subrating-title">Service</div>
                  <RatingStars value={typeof f.q3 === 'number' ? f.q3 : f.stars} size={14} />
                  <div className="fb-subrating-score">{typeof f.q3 === 'number' ? f.q3 : f.stars}/5</div>
                </div>
                <div className="fb-subrating-block">
                  <div className="fb-subrating-title">Speed</div>
                  <RatingStars value={typeof f.q3 === 'number' ? f.q3 : f.stars} size={14} />
                  <div className="fb-subrating-score">{typeof f.q3 === 'number' ? f.q3 : f.stars}/5</div>
                </div>
                <div className="fb-subrating-block">
                  <div className="fb-subrating-title">Ease of Ordering</div>
                  <RatingStars value={typeof f.q4 === 'number' ? f.q4 : f.stars} size={14} />
                  <div className="fb-subrating-score">{typeof f.q4 === 'number' ? f.q4 : f.stars}/5</div>
                </div>
                <div className="fb-subrating-block">
                  <div className="fb-subrating-title">Value for Money</div>
                  <RatingStars value={typeof f.q5 === 'number' ? f.q5 : f.stars} size={14} />
                  <div className="fb-subrating-score">{typeof f.q5 === 'number' ? f.q5 : f.stars}/5</div>
                </div>
              </div>
              <div className="fb-divider"></div>
              <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <span className="fb-order-tag"><i className="bi bi-hash"></i> {f.orderId ? getOrderCode(f.orderId).replace(/^MC-/, '#') : '—'}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  );
}
