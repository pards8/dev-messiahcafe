import { useEffect, useMemo, useState, useRef } from 'react'
import { api, Auth, assetUrl } from '../../lib/api'
import ConfirmDialog from '../../components/ConfirmDialog'
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet-routing-machine/dist/leaflet-routing-machine.css'
import 'leaflet-routing-machine'
import '../../delivery-address.css'
import '../../styles.css'

// Fix default marker icons (Leaflet issue with bundlers)
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import messiahLocationIcon from '../../../img/messiah-location.png'

const DefaultIcon = L.icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25,41],
  iconAnchor: [12,41],
  popupAnchor: [1,-34],
  tooltipAnchor: [16,-28],
  shadowSize: [41,41]
})
L.Marker.prototype.options.icon = DefaultIcon

// Cafe coordinates
const CAFE_COORDS = { lat: 13.940311389221543, lng: 120.81131008879649 }

// Custom cafe marker icon using messiah-location.png
const CafeIcon = L.icon({
  iconUrl: messiahLocationIcon,
  iconSize: [50, 50],
  iconAnchor: [25, 50],
  popupAnchor: [0, -50],
  tooltipAnchor: [25, -25]
})

// Custom customer marker icon (blue pin)
const CustomerIcon = L.divIcon({
  className: 'customer-marker',
  html: `<div style="
    width: 40px;
    height: 40px;
    background: #2563eb;
    border: 3px solid white;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    position: relative;
  ">
    <div style="
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(45deg);
      width: 20px;
      height: 20px;
      background: white;
      border-radius: 50%;
    "></div>
  </div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40],
  tooltipAnchor: [20, -20]
})

function useRider(){
  const u = Auth.user('admin') || Auth.user()
  // Fallback: synthesize admin id if missing (older logins)
  const id = u?.id || u?._id || (u?.role==='admin' ? `admin:${u?.adminRole || 'admin'}` : '')
  const name = u?.name || (u?.adminRole ? u.adminRole.toUpperCase() : 'RIDER')
  const adminRole = u?.adminRole || 'delivery'
  return { id, name, adminRole }
}

// Component to handle routing in delivery rider map
function DeliveryRouting({ customerLat, customerLng, map }) {
  const routingControlRef = useRef(null)
  const cafeMarkerRef = useRef(null)

  useEffect(() => {
    if (!map || typeof customerLat !== 'number' || typeof customerLng !== 'number') return

    // Always show cafe marker (only create once)
    if (!cafeMarkerRef.current) {
      cafeMarkerRef.current = L.marker([CAFE_COORDS.lat, CAFE_COORDS.lng], { icon: CafeIcon })
        .addTo(map)
        .bindPopup('☕ Messiah Café')
    }

    // Remove existing routing control if any
    if (routingControlRef.current) {
      map.removeControl(routingControlRef.current)
      routingControlRef.current = null
    }

    // Check if customer location is different from cafe
    const isDifferentFromCafe = Math.abs(customerLat - CAFE_COORDS.lat) > 0.0001 || 
                                 Math.abs(customerLng - CAFE_COORDS.lng) > 0.0001

    if (isDifferentFromCafe) {
      // Create routing control with route
      const routingControl = L.Routing.control({
        waypoints: [
          L.latLng(CAFE_COORDS.lat, CAFE_COORDS.lng), // Cafe (start)
          L.latLng(customerLat, customerLng) // Customer (destination)
        ],
        routeWhileDragging: false,
        addWaypoints: false,
        draggableWaypoints: false,
        fitSelectedRoutes: true,
        showAlternatives: false,
        lineOptions: {
          styles: [
            {
              color: '#2563eb', // Blue color
              weight: 5,
              opacity: 0.8
            }
          ]
        },
        createMarker: function(i, waypoint, n) {
          // Skip cafe marker (already shown), only create customer marker
          if (i === 0) {
            return null
          }
          // Custom marker for customer
          const marker = L.marker(waypoint.latLng, { icon: CustomerIcon })
          marker.bindPopup('📍 Delivery Location')
          return marker
        }
      }).addTo(map)

      routingControlRef.current = routingControl

      // Fit map to show both points and route
      routingControl.on('routesfound', function(e) {
        const routes = e.routes
        if (routes && routes.length > 0) {
          const bounds = L.latLngBounds([
            [CAFE_COORDS.lat, CAFE_COORDS.lng],
            [customerLat, customerLng]
          ])
          // Expand bounds slightly for better view
          bounds.extend([CAFE_COORDS.lat - 0.01, CAFE_COORDS.lng - 0.01])
          bounds.extend([customerLat + 0.01, customerLng + 0.01])
          map.fitBounds(bounds, { padding: [50, 50] })
        }
      })
    } else {
      // Customer location same as cafe - just show customer marker
      const customerMarker = L.marker([customerLat, customerLng], { icon: CustomerIcon })
        .addTo(map)
        .bindPopup('📍 Delivery Location')
      
      // Fit to show both markers
      const bounds = L.latLngBounds([
        [CAFE_COORDS.lat, CAFE_COORDS.lng],
        [customerLat, customerLng]
      ])
      map.fitBounds(bounds, { padding: [50, 50] })
    }

    return () => {
      if (routingControlRef.current && map) {
        map.removeControl(routingControlRef.current)
        routingControlRef.current = null
      }
    }
  }, [map, customerLat, customerLng])

  return null
}

// Component to get map instance and add routing
function MapContent({ customerLat, customerLng }) {
  const map = useMap()
  return <DeliveryRouting customerLat={customerLat} customerLng={customerLng} map={map} />
}

function MapEmbed({ lat, lng }){
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  const centerLat = (CAFE_COORDS.lat + lat) / 2
  const centerLng = (CAFE_COORDS.lng + lng) / 2
  return (
    <div className="addr-map-wrapper rider-map-view" style={{height:300, borderRadius:12, overflow:'hidden', border:'1px solid #e5e7eb'}}>
      <MapContainer 
        center={[centerLat, centerLng]} 
        zoom={13} 
        scrollWheelZoom 
        className="addr-map" 
        style={{height:'100%', width:'100%'}}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapContent customerLat={lat} customerLng={lng} />
      </MapContainer>
    </div>
  )
}

export default function DeliveryRider(){
  const rider = useRider()
  const [tab, setTab] = useState('assigned') // assigned | history | account
  const [assigned, setAssigned] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [viewMap, setViewMap] = useState(null) // delivery to map
  const [proofFor, setProofFor] = useState(null) // delivery id
  const [proof, setProof] = useState({ file:null, notes:'' })
  const [showCamera, setShowCamera] = useState(false)
  const [camError, setCamError] = useState('')
  const videoRef = useMemo(()=>({current:null}),[])
  const canvasRef = useMemo(()=>({current:null}),[])
  const streamRef = useMemo(()=>({current:null}),[])
  const [snapUrl, setSnapUrl] = useState('')
  // UX: search, status filter, auto-refresh, online state, location
  const [search, setSearch] = useState('')
  // Status filter (exclude 'Picked Up' as requested)
  const [statusFilter, setStatusFilter] = useState('All') // All | New | On The Way
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [pos, setPos] = useState(null) // {lat,lng}
  const [lastRefreshed, setLastRefreshed] = useState(null)
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const [startDeliveryConfirm, setStartDeliveryConfirm] = useState(null) // delivery id
  const [submitProofConfirm, setSubmitProofConfirm] = useState(false)
  const [proofPreview, setProofPreview] = useState(null) // delivery history item for proof preview

  const fetchAssigned = async()=>{
    setLoading(true)
    try{ const data = await api(`/deliveries/assigned/${encodeURIComponent(rider.id)}`, { auth:true }); setAssigned(data||[]) } finally { setLoading(false) }
  }
  const fetchHistory = async()=>{
    setLoading(true)
    try{ const data = await api(`/deliveries/history/${encodeURIComponent(rider.id)}`, { auth:true }); setHistory(data||[]) } finally { setLoading(false) }
  }
  useEffect(()=>{ if(tab==='assigned') fetchAssigned(); else fetchHistory() }, [tab])
  // Auto-refresh every 60s when on Assigned tab
  useEffect(()=>{
    if (tab !== 'assigned') return
    const id = setInterval(()=>{ fetchAssigned(); setLastRefreshed(Date.now()) }, 60000)
    return ()=> clearInterval(id)
  },[tab])
  // Online/offline banner
  useEffect(()=>{
    const on = ()=> setIsOnline(true)
    const off = ()=> setIsOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return ()=>{ window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  },[])
  // Get current location once for distance hints
  useEffect(()=>{
    let cancelled=false
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition((p)=>{
      if (cancelled) return
      setPos({ lat: p.coords.latitude, lng: p.coords.longitude })
    }, ()=>{}, { enableHighAccuracy:true, maximumAge: 30000, timeout: 10000 })
    return ()=>{ cancelled=true }
  },[])

  const updateStatus = async (deliveryId, status)=>{
    await api(`/deliveries/update-status/${deliveryId}`, { method:'PATCH', body:{ status }, auth:true })
    // refresh current tab
    tab==='assigned' ? fetchAssigned() : fetchHistory()
  }

  const handleStartDelivery = (deliveryId) => {
    setStartDeliveryConfirm(deliveryId)
  }

  const confirmStartDelivery = async () => {
    if (startDeliveryConfirm) {
      await updateStatus(startDeliveryConfirm, 'On The Way')
      setStartDeliveryConfirm(null)
    }
  }

  const cancelStartDelivery = () => {
    setStartDeliveryConfirm(null)
  }

  const submitProof = async (e)=>{
    e.preventDefault()
    if (!proofFor) return
    
    // Check if photo is missing
    if (!proof.file) {
      try { 
        window.__APP_TOAST && window.__APP_TOAST({ 
          title: 'Photo Required', 
          body: 'Please upload a photo before submitting proof of delivery.', 
          type: 'warning' 
        }) 
      } catch {}
      return
    }

    // Show confirmation before marking as delivered
    setSubmitProofConfirm(true)
  }

  const confirmSubmitProof = async () => {
    if (!proofFor) return
    const fd = new FormData()
    if (proof.file) fd.append('photo', proof.file)
    if (proof.notes) fd.append('notes', proof.notes)
    try{
      await api(`/deliveries/proof/${proofFor}`, { method:'POST', body: fd, auth:true, isForm:true })
      // Success message after upload
      try { 
        window.__APP_TOAST && window.__APP_TOAST({ 
          title: 'Photo uploaded successfully!', 
          body: 'Proof uploaded and delivery marked as Delivered.', 
          type: 'success' 
        }) 
      } catch {}
      setProofFor(null); setProof({ file:null, notes:'' })
      setSubmitProofConfirm(false)
      setTab('assigned'); fetchAssigned()
    }catch(e){
      try { window.__APP_TOAST && window.__APP_TOAST({ title: 'Upload failed', body: e.message || 'Failed to submit proof', type: 'danger' }) } catch {}
      setSubmitProofConfirm(false)
    }
  }

  const cancelSubmitProof = () => {
    setSubmitProofConfirm(false)
  }

  const logout = ()=> { try{ localStorage.clear() }catch{} window.location.href='/admin/login' }

  const handleLogoutClick = ()=> setLogoutConfirm(true)
  const confirmLogout = ()=> logout()
  const cancelLogout = ()=> setLogoutConfirm(false)

  const checkCameraPermission = async () => {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const permission = await navigator.permissions.query({ name: 'camera' })
        return permission.state
      }
    } catch (e) {
      // Permissions API not supported, will try getUserMedia directly
    }
    return null
  }

  const requestCameraAccess = async (constraints) => {
    try {
      // First, check if getUserMedia is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API not supported in this browser')
      }

      // Try to get camera stream
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      return { success: true, stream }
    } catch (err) {
      console.error('Camera access error:', err)
      
      // Handle different error types
      let errorMessage = 'Camera unavailable or permission denied.'
      let canRetry = false

      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMessage = 'Camera permission denied. Please allow camera access in your browser settings.'
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errorMessage = 'No camera found on this device.'
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        errorMessage = 'Camera is being used by another application. Please close other apps using the camera.'
        canRetry = true
      } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
        // Try with simpler constraints
        errorMessage = 'Camera constraints not supported. Trying with default settings...'
        canRetry = true
      } else if (err.name === 'NotSupportedError') {
        errorMessage = 'Camera not supported in this browser. Please use a modern browser.'
      } else if (err.name === 'SecurityError') {
        errorMessage = 'Camera access blocked. This site must be served over HTTPS to use the camera.'
      } else {
        errorMessage = `Camera error: ${err.message || 'Unknown error'}`
        canRetry = true
      }

      return { success: false, error: errorMessage, canRetry, originalError: err }
    }
  }

  const openCamera = async (e)=>{
    if (e) e.preventDefault()
    setCamError('')
    setSnapUrl('')
    
    // Check camera permission first
    const permissionState = await checkCameraPermission()
    if (permissionState === 'denied') {
      setCamError('Camera permission was previously denied. Please enable it in your browser settings.')
      setShowCamera(true)
      return
    }

    // Try with back camera first (ideal for delivery proof)
    const constraints = { 
      video: { 
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }, 
      audio: false 
    }

    let result = await requestCameraAccess(constraints)

    // If failed and can retry, try with simpler constraints (any camera)
    if (!result.success && result.canRetry) {
      console.log('Retrying with simpler constraints...')
      const fallbackConstraints = {
        video: { facingMode: 'environment' },
        audio: false
      }
      result = await requestCameraAccess(fallbackConstraints)
    }

    // If still failed, try with any available camera (front or back)
    if (!result.success && result.canRetry) {
      console.log('Retrying with any available camera...')
      const anyCameraConstraints = {
        video: true,
        audio: false
      }
      result = await requestCameraAccess(anyCameraConstraints)
    }

    if (result.success && result.stream) {
      streamRef.current = result.stream
      // Open modal after camera access is granted
      setShowCamera(true)
      // Set video stream after modal is rendered
      setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
          videoRef.current.play().catch(console.error)
        }
      }, 100)
    } else {
      // Show error message
      setCamError(result.error || 'Camera unavailable or permission denied. You can still upload from gallery.')
      // Still show modal with error message
      setShowCamera(true)
    }
  }
  const closeCamera = ()=>{
    try{
      if (videoRef.current) { videoRef.current.pause?.() }
      const s = streamRef.current; streamRef.current = null
      if (s) s.getTracks().forEach(t=> t.stop())
    }catch{}
    setShowCamera(false); setSnapUrl('')
  }
  const capturePhoto = ()=>{
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    const w = video.videoWidth || 640
    const h = video.videoHeight || 480
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, w, h)
    canvas.toBlob((blob)=>{
      if (blob){
        try{ if (snapUrl) URL.revokeObjectURL(snapUrl) }catch{}
        const url = URL.createObjectURL(blob)
        setSnapUrl(url)
      }
    }, 'image/jpeg', 0.9)
  }
  const useCaptured = async ()=>{
    try{
      const canvas = canvasRef.current
      if (!canvas) return
      // Convert canvas to blob -> File for upload
      await new Promise(resolve=>{
        canvas.toBlob((blob)=>{
          if (blob){
            const file = new File([blob], 'proof.jpg', { type: 'image/jpeg' })
            setProof(p=> ({...p, file}))
          }
          resolve()
        }, 'image/jpeg', 0.9)
      })
      closeCamera()
    }catch{}
  }

  return (
    <section className="rider-screen">
      <div className="rider-shell">
        <header className="rider-header">
          <div className="title-row">
            <div className="title-icon">
              <i className={`bi ${tab==='assigned' ? 'bi-truck' : tab==='history' ? 'bi-clock-history' : 'bi-person'}`}></i>
            </div>
            <div className="title">
              {tab==='assigned' ? 'My Deliveries' : tab==='history' ? 'Delivery History' : 'Account'}
              {tab==='assigned' && <span className="count ms-2">{assigned?.length||0}</span>}
            </div>
          </div>
          <div className="rider-name">{rider.name}</div>
        </header>
        {/* top tools */}
        {tab==='assigned' && (
          <div className="rider-tools">
            <div className="rider-filter-bar">
              <div className="rider-search">
                <i className="bi bi-search"></i>
                <input type="text" placeholder="Search name, address, phone" value={search} onChange={e=>setSearch(e.target.value)} />
              </div>
              <div className="rider-select-wrap">
                <select className="rider-select" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
                  {['All','New','On The Way'].map(s=> <option key={s}>{s}</option>)}
                </select>
                <i className="bi bi-chevron-down caret"></i>
              </div>
            </div>
            <button className="rider-refresh-btn" onClick={()=>{ fetchAssigned(); setLastRefreshed(Date.now()) }} title={lastRefreshed? `Refreshed ${new Date(lastRefreshed).toLocaleTimeString()}`: 'Refresh'}>
              <i className="bi bi-arrow-clockwise"></i>
            </button>
          </div>
        )}
        {!isOnline && (
          <div className="alert alert-warning" role="alert" style={{margin:'0 12px 8px'}}>
            You are offline. Some actions will be disabled until connection is restored.
          </div>
        )}

        {tab==='assigned' && (
          <div className="rider-list">
            {assigned.length===0 && (
              <div className="rider-empty">
                <div className="rider-empty-illu"><i className="bi bi-truck"></i></div>
                <div className="msg">No active deliveries yet. Stay tuned for your next task!</div>
              </div>
            )}
            {assigned
              .filter(d => {
                // apply status filter (Picked Up treated as On The Way already)
                if (statusFilter !== 'All'){
                  const badgeTest = d.status === 'Pending' ? 'New' : (d.status === 'Picked Up' ? 'On The Way' : d.status)
                  if (badgeTest !== statusFilter) return false
                }
                if (!search.trim()) return true
                const q = search.trim().toLowerCase()
                return [d.customerName, d.address, d.contact].some(v => String(v||'').toLowerCase().includes(q))
              })
              .map(d=> {
              // Normalize status labels: hide 'Picked Up' (treat as 'On The Way')
              const rawStatus = d.status
              const badge = rawStatus === 'Pending' ? 'New' : (rawStatus === 'Picked Up' ? 'On The Way' : rawStatus)
              const canStart = d.status !== 'On The Way' && d.status !== 'Delivered'
              const phoneHref = d.contact ? `tel:${String(d.contact).replace(/[^0-9]/g,'')}` : null
              // Distance hint if we have coords
              let distanceKm = null
              try{
                if (pos && d.location?.lat && d.location?.lng){
                  const R=6371, toRad=x=> x*Math.PI/180
                  const dLat=toRad(d.location.lat-pos.lat), dLng=toRad(d.location.lng-pos.lng)
                  const a=Math.sin(dLat/2)**2 + Math.cos(toRad(pos.lat))*Math.cos(toRad(d.location.lat))*Math.sin(dLng/2)**2
                  distanceKm = R*2*Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
                }
              }catch{}
              return (
                <div key={d._id} className="rider-card">
                  <div className="rc-top">
                    <div className="rc-order">
                      <div className="rc-label">Order ID</div>
                      <div className="rc-id">{d.orderId}</div>
                    </div>
                    <div style={{display:'flex',alignItems:'center',gap:8}}>
                      {typeof distanceKm==='number' && <span className="badge bg-light text-dark" title="Approx. distance">{distanceKm.toFixed(1)} km</span>}
                      <span className={`rider-badge ${badge==='New'?'new':badge==='On The Way'?'picked':'default'}`}>{badge}</span>
                    </div>
                  </div>
                  <div className="rc-body">
                    {d.customerName && (
                      <div className="rider-addr-line"><i className="bi bi-person"></i><span className="fw-bold">{d.customerName}</span></div>
                    )}
                    <div className="rider-addr-line"><i className="bi bi-geo-alt"></i><span className="line-clamp-1">{d.address}</span></div>
                    {d.contact ? (
                      <div className="rider-addr-line"><i className="bi bi-telephone"></i>{phoneHref ? <a href={phoneHref} className="text-decoration-none">{d.contact}</a> : <span>{d.contact}</span>}</div>
                    ) : null}
                  </div>
                   <div className="rc-actions">
                     <button className="btn btn-light btn-sm" onClick={()=> setViewMap(d)}><i className="bi bi-eye me-1"></i> View</button>
                     <button className="btn btn-primary btn-sm" disabled={!canStart} onClick={()=> handleStartDelivery(d._id)}>
                       <i className="bi bi-play-fill me-1"></i> Begin Delivery
                     </button>
                     {/* Only show Upload Proof button after Begin Delivery is clicked (status is On The Way or Picked Up) */}
                     {(d.status === 'On The Way' || d.status === 'Picked Up') && (
                     <button className="btn btn-secondary btn-sm" onClick={()=> setProofFor(d._id)}>
                       <i className="bi bi-check2-circle me-1"></i> Upload Proof
                     </button>
                     )}
                   </div>
                </div>
              )
            })}
          </div>
        )}

        {tab==='history' && (
          <div className="rider-list">
            {history.length===0 && <div className="rider-empty">No deliveries yet.</div>}
            {history.map(h=> (
              <div 
                key={h._id} 
                className="rider-card rider-card-history" 
                style={{ cursor: h.proofImage ? 'pointer' : 'default' }}
                onClick={()=> {
                  if (h.proofImage) {
                    setProofPreview(h)
                  }
                }}
              >
                <div className="rc-top">
                  <div className="rc-order">
                    <div className="rc-label">Order ID</div>
                    <div className="rc-id">{h.orderId}</div>
                  </div>
                  <span className={`rider-badge ${h.status==='Delivered'?'picked':'failed'}`}>{h.status}</span>
                </div>
                <div className="rc-body">
                  {h.customerName && (
                    <div className="rider-addr-line"><i className="bi bi-person"></i><span className="fw-bold">{h.customerName}</span></div>
                  )}
                  <div className="rider-addr-line"><i className="bi bi-geo-alt"></i><span>{h.address}</span></div>
                  <div className="rider-addr-line small text-muted">{new Date(h.deliveryDate).toLocaleString()}</div>
                  {h.notes && <div className="small text-muted mt-1">{h.notes}</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab==='account' && (
          <div className="rider-list">
            <div className="rider-card">
              <div className="rc-body">
                <div className="fw-bold">{rider.name}</div>
                <div className="text-muted">Role: Delivery</div>
              </div>
              <div className="rc-actions">
                <button className="btn btn-danger" onClick={handleLogoutClick}><i className="bi bi-box-arrow-right me-1"></i> Logout</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom nav */}
      <nav className="rider-bottom-nav">
        <button className={`rbn-item ${tab==='assigned'?'active':''}`} onClick={()=> setTab('assigned')}>
          <i className="bi bi-house-fill"></i>
          <span>Home</span>
        </button>
        <button className={`rbn-item ${tab==='history'?'active':''}`} onClick={()=> setTab('history')}>
          <i className="bi bi-box"></i>
          <span>History</span>
        </button>
        <button className={`rbn-item ${tab==='account'?'active':''}`} onClick={()=> setTab('account')}>
          <i className="bi bi-person"></i>
          <span>Account</span>
        </button>
      </nav>

      {/* Details / Map modal */}
      {viewMap && (
        <div className="modal-overlay" onClick={()=> setViewMap(null)}>
          <div className="modal modal-centered modal-lg" onClick={e=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Delivery Details • Order #{viewMap.orderId}</div>
              <button className="modal-close" onClick={()=> setViewMap(null)}><i className="bi bi-x-lg"></i></button>
            </div>
            <div className="modal-body">
              <div className="om-meta" style={{marginBottom:8}}>
                <div className="om-box"><div className="om-label">Customer</div><div className="om-value">{viewMap.customerName || '-'}</div></div>
                <div className="om-box"><div className="om-label">Address</div><div className="om-value">{viewMap.address}</div></div>
                {viewMap.contact ? (
                  <div className="om-box"><div className="om-label">Contact</div><div className="om-value"><a href={`tel:${String(viewMap.contact).replace(/[^0-9]/g,'')}`} className="text-decoration-none">{viewMap.contact}</a></div></div>
                ) : null}
              </div>
              <div className="card" style={{border:'1px solid #e5e7eb', borderRadius:12, padding:10, marginBottom:8}}>
                <div className="fw-bold mb-1"><i className="bi bi-bag-check me-2"></i>Items</div>
                {Array.isArray(viewMap.items) && viewMap.items.length > 0 ? (
                  <ul className="list-unstyled mb-0 small" style={{display:'grid', gap:6}}>
                    {viewMap.items.map((it, idx) => (
                      <li key={idx} className="d-flex align-items-start justify-content-between" style={{gap:8}}>
                        <div>
                          <div className="fw-semibold">{it.name}</div>
                          <div className="text-muted">
                            {it.addons && it.addons.length ? <span>Addons: {it.addons.join(', ')}</span> : null}
                            {it.note ? <span>{it.addons && it.addons.length ? ' • ' : ''}Note: {it.note}</span> : null}
                          </div>
                        </div>
                        <div className="fw-bold">x{it.quantity}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-muted small">No items available.</div>
                )}
              </div>
              <MapEmbed lat={viewMap.location?.lat} lng={viewMap.location?.lng} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={()=> setViewMap(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Proof modal */}
      {proofFor && (
        <div className="modal-overlay" onClick={()=> setProofFor(null)}>
          <div className={`modal modal-centered ${proof.file ? 'proof-modal-with-image' : 'proof-modal-compact'}`} onClick={e=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Upload Proof of Delivery</div>
              <button className="modal-close" onClick={()=> { setProofFor(null); setProof({ file:null, notes:'' }) }}><i className="bi bi-x-lg"></i></button>
            </div>
            <form onSubmit={submitProof}>
              <div className="modal-body">
                 <div className="form-row">
                   <label className="form-label">Photo</label>
                   <div className="d-flex align-items-center gap-2 flex-wrap">
                     <label className="btn btn-secondary btn-sm" style={{margin:0, cursor:'pointer'}}>
                       <i className="bi bi-camera"></i> Open Camera
                       <input 
                         type="file" 
                         accept="image/*" 
                         capture="environment"
                         style={{display:'none'}}
                         onChange={e=> {
                           const file = e.target.files?.[0] || null
                           setProof(p=> ({...p, file}))
                         }} 
                       />
                     </label>
                     <button type="button" className="btn btn-secondary btn-sm" onClick={(e)=>{ 
                       e.preventDefault()
                       const input = document.createElement('input')
                       input.type = 'file'
                       input.accept = 'image/*'
                       input.onchange = (event) => {
                         const file = event.target.files?.[0] || null
                         if (file) {
                           setProof(p=> ({...p, file}))
                         }
                       }
                       input.click()
                     }}><i className="bi bi-image"></i> Upload Proof Image</button>
                   </div>
                  {proof.file && (
                    <div className="mt-2">
                      <div className="small text-muted mb-2">Selected: {proof.file.name || 'photo'} ({Math.round(proof.file.size/1024)} KB)</div>
                      <div style={{borderRadius:8, overflow:'hidden', border:'1px solid #e5e7eb', maxWidth:'100%'}}>
                        <img 
                          src={proof.file instanceof File ? URL.createObjectURL(proof.file) : proof.file} 
                          alt="Proof preview" 
                          style={{width:'100%', height:'auto', maxHeight:'300px', objectFit:'contain', display:'block'}}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="form-row">
                  <label className="form-label">Notes (optional)</label>
                  <textarea className="form-control" rows={2} value={proof.notes} onChange={e=> setProof(p=> ({...p, notes: e.target.value}))} placeholder="Add any notes about the delivery..."></textarea>
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={()=> { setProofFor(null); setProof({ file:null, notes:'' }) }}>Cancel</button>
                <button type="submit" className="btn btn-primary">Submit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera modal */}
      {showCamera && (
        <div className="modal-overlay" onClick={closeCamera}>
          <div className="modal modal-centered" onClick={e=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Take Photo</div>
              <button className="modal-close" onClick={closeCamera}><i className="bi bi-x-lg"></i></button>
            </div>
            <div className="modal-body" style={{gap:10}}>
              {camError ? (
                <div className="confirm-box">
                  <div className="title">Camera Error</div>
                  <div className="sub">{camError}</div>
                  <div className="mt-2">
                    <button 
                      className="btn btn-secondary btn-sm" 
                      onClick={async (e) => {
                        e.preventDefault()
                        setCamError('')
                        // Retry camera access
                        await openCamera(e)
                      }}
                    >
                      <i className="bi bi-arrow-clockwise"></i> Retry Camera
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {!snapUrl ? (
                    <video 
                      ref={el=> {
                        videoRef.current = el
                        if (el && streamRef.current) {
                          el.srcObject = streamRef.current
                          el.play().catch(console.error)
                        }
                      }} 
                      playsInline 
                      muted 
                      autoPlay
                      style={{width:'100%', borderRadius:12, background:'#000', minHeight:'300px', objectFit:'contain'}} 
                    />
                  ) : (
                    <img alt="snapshot" src={snapUrl} style={{width:'100%', borderRadius:12, maxHeight:'400px', objectFit:'contain'}} />
                  )}
                  <canvas ref={el=> (canvasRef.current = el)} style={{display:'none'}} />
                </>
              )}
            </div>
            <div className="modal-actions">
              {!snapUrl ? (
                <button className="btn btn-primary" onClick={capturePhoto}><i className="bi bi-camera"></i> Capture</button>
              ) : (
                <>
                  <button className="btn btn-light" onClick={()=> setSnapUrl('')}><i className="bi bi-arrow-counterclockwise"></i> Retake</button>
                  <button className="btn btn-primary" onClick={useCaptured}><i className="bi bi-check2"></i> Use this photo</button>
                </>
              )}
              <button className="btn btn-secondary" onClick={closeCamera}>Close</button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={logoutConfirm}
        title="Logout?"
        message="⚠️ You are about to logout. You'll need to log in again to continue."
        confirmText="Yes, Logout"
        cancelText="Cancel"
        type="primary"
        size="sm"
        onConfirm={confirmLogout}
        onCancel={cancelLogout}
      />
      <ConfirmDialog
        open={!!startDeliveryConfirm}
        title="Start Delivery?"
        message="Are you sure you want to start delivery for this order?"
        confirmText="YES"
        cancelText="CANCEL"
        type="primary"
        size="sm"
        onConfirm={confirmStartDelivery}
        onCancel={cancelStartDelivery}
      />
      <ConfirmDialog
        open={submitProofConfirm}
        title="Confirm Delivery Completion"
        message="Confirm delivery completion? This action cannot be undone."
        confirmText="YES"
        cancelText="CANCEL"
        type="primary"
        size="sm"
        onConfirm={confirmSubmitProof}
        onCancel={cancelSubmitProof}
      />
      {/* Proof Preview Modal */}
      {proofPreview && (
        <div className="modal-overlay" onClick={()=> setProofPreview(null)}>
          <div className="modal modal-centered modal-lg" onClick={e=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Proof of Delivery • Order #{proofPreview.orderId}</div>
              <button className="modal-close" onClick={()=> setProofPreview(null)}><i className="bi bi-x-lg"></i></button>
            </div>
            <div className="modal-body">
              <div className="om-meta" style={{marginBottom:12}}>
                {proofPreview.customerName && (
                  <div className="om-box"><div className="om-label">Customer</div><div className="om-value">{proofPreview.customerName}</div></div>
                )}
                <div className="om-box"><div className="om-label">Address</div><div className="om-value">{proofPreview.address}</div></div>
                <div className="om-box"><div className="om-label">Delivered</div><div className="om-value">{new Date(proofPreview.deliveryDate).toLocaleString()}</div></div>
                {proofPreview.notes && (
                  <div className="om-box"><div className="om-label">Notes</div><div className="om-value">{proofPreview.notes}</div></div>
                )}
              </div>
              {proofPreview.proofImage && (
                <div style={{borderRadius:12, overflow:'hidden', border:'1px solid #e5e7eb'}}>
                  <img 
                    src={proofPreview.proofUrl || (proofPreview.proofImage && (proofPreview.proofImage.startsWith('http://') || proofPreview.proofImage.startsWith('https://')) ? proofPreview.proofImage : assetUrl(`/uploads/${proofPreview.proofImage}`))} 
                    alt={`Proof for order ${proofPreview.orderId}`}
                    style={{width:'100%', height:'auto', display:'block'}}
                    onError={(e) => {
                      // Fallback: if proofUrl fails and we have proofImage, try assetUrl (for legacy local files)
                      const currentSrc = e.target.src;
                      const fallbackSrc = proofPreview.proofImage && (proofPreview.proofImage.startsWith('http://') || proofPreview.proofImage.startsWith('https://')) 
                        ? proofPreview.proofImage 
                        : assetUrl(`/uploads/${proofPreview.proofImage}`);
                      if (proofPreview.proofImage && currentSrc !== fallbackSrc) {
                        e.target.src = fallbackSrc;
                      } else {
                        // If all else fails, show placeholder
                        e.target.style.display = 'none';
                        e.target.parentElement.innerHTML = '<div style="padding:40px;text-align:center;color:#6b7280;">Image could not be loaded</div>';
                      }
                    }}
                  />
                </div>
              )}
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={()=> setProofPreview(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
