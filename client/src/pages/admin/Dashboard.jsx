import { useEffect, useMemo, useState, useRef } from 'react'
import { ResponsiveLine } from '@nivo/line'
import { ResponsiveBar } from '@nivo/bar'
import { ResponsivePie } from '@nivo/pie'
import { api, Auth, assetUrl } from '../../lib/api'
import { getOrderCode } from '../../lib/orderHelpers'
import { SparkLineChart } from '@mui/x-charts/SparkLineChart'
import { getSocket, joinAdminRoom } from '../../lib/socket'
import OrderStatusStepper from '../../components/OrderStatusStepper'
import { DateRange } from 'react-date-range'
import 'react-date-range/dist/styles.css'
import 'react-date-range/dist/theme/default.css'
import '../../admin-feedback-daterange.css'


const periods = ['Daily','Weekly','Monthly','Yearly']

function useFilters() {
  const [range, setRange] = useState('Daily');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const toQuery = () => {
    if (range === 'Custom' && customStart && customEnd) {
      return `range=custom&start=${encodeURIComponent(customStart)}&end=${encodeURIComponent(customEnd)}`
    }
    return `range=${range.toLowerCase()}`
  }
  return { range, setRange, customStart, setCustomStart, customEnd, setCustomEnd, toQuery }
}

function useAnalytics(filters) {
  const [period, setPeriod] = useState('Daily')
  const [catPeriod, setCatPeriod] = useState('Daily')
  const [sales, setSales] = useState({ labels: [], data: [] })
  // Series for KPI sparklines
  const [ordersSeries, setOrdersSeries] = useState([]) // all-time orders trend
  const [currentOrdersSeries, setCurrentOrdersSeries] = useState([]) // today (by hour)
  const [customersSeries, setCustomersSeries] = useState([]) // all-time customers trend
  const [categories, setCategories] = useState({ labels: [], data: [], total: 0, best: '-', growth: null })

  useEffect(()=>{
    (async()=>{
      const q = filters?.toQuery ? filters.toQuery() : `range=${period.toLowerCase()}`
      const res = await api(`/analytics/sales?${q}`, { auth: true })
      const labels = (()=>{
        if (res.period==='daily') return Array.from({length:24},(_,h)=> h.toString().padStart(2,'0'))
        if (res.period==='weekly') return ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
        if (res.period==='monthly') return ['Wk1','Wk2','Wk3','Wk4','Wk5']
        if (res.period==='yearly') return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
        return []
      })()
      const mapKey = res.period==='daily' ? 'h' : res.period==='weekly' ? 'd' : res.period==='monthly' ? 'w' : res.period==='yearly' ? 'm' : null
      const vector = new Array(labels.length).fill(0)
      if (mapKey) {
        res.data.forEach(({_id,total})=>{
          let idx = Number(_id[mapKey] ?? 0)
          if (res.period==='daily') {
            // Support both 0–23 and 1–24 hour buckets
            if (idx>=1 && idx<=24) idx = idx - 1
            if (idx<0) idx = 0
          } else {
            // Other periods are typically 1-based
            idx = idx - 1
          }
          if (idx>=0 && idx<vector.length) vector[idx] = total
        })
        setSales({ labels, data: vector })
      } else {
        // custom: group by day
        const points = res.data.map(r=> ({ y:r._id.y, m:r._id.m, d:r._id.d, total:r.total }))
        // Sort points by date to ensure chronological order
        points.sort((a, b) => {
          if (a.y !== b.y) return a.y - b.y
          if (a.m !== b.m) return a.m - b.m
          return a.d - b.d
        })
        // Format labels with month name and date
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        const fmt = (y, m, d) => {
          const monthName = monthNames[m - 1] || String(m).padStart(2, '0')
          // If the range spans multiple years, include year; otherwise just month and day
          const includeYear = filters?.customStart && filters?.customEnd && 
            new Date(filters.customStart).getFullYear() !== new Date(filters.customEnd).getFullYear()
          return includeYear ? `${monthName} ${d}, ${y}` : `${monthName} ${d}`
        }
        setSales({ labels: points.map(p=> fmt(p.y,p.m,p.d)), data: points.map(p=> p.total) })
      }
    })()
  },[filters?.range, filters?.customStart, filters?.customEnd, period])

  // Load KPI sparkline series
  useEffect(()=>{
    (async()=>{
      try {
        // All-time orders and customers
        const [ordersOT, customersOT] = await Promise.all([
          api(`/analytics/orders?range=all`, { auth: true }),
          api(`/analytics/customers?range=all`, { auth: true })
        ])
        const ordersVec = Array.isArray(ordersOT?.data) ? ordersOT.data.map(r=> Number(r.total||0)) : []
        const customersVec = Array.isArray(customersOT?.data) ? customersOT.data.map(r=> Number(r.total||0)) : []
        setOrdersSeries(ordersVec)
        setCustomersSeries(customersVec)
      } catch { setOrdersSeries([]); setCustomersSeries([]) }
    })()
  },[])

  useEffect(()=>{
    (async()=>{
      try {
        // Current orders today by hour (approximation)
        const today = await api(`/analytics/orders?range=daily`, { auth: true })
        const vec = Array.isArray(today?.data) ? today.data.map(r=> Number(r.total||0)) : []
        setCurrentOrdersSeries(vec)
      } catch { setCurrentOrdersSeries([]) }
    })()
  },[filters?.range])

  useEffect(()=>{
    (async()=>{
      const q = filters?.toQuery ? filters.toQuery() : `range=${catPeriod.toLowerCase()}`
      const res = await api(`/analytics/categories?${q}`, { auth: true })
      const normalize = (s)=>{
        const v = (s==null ? '' : String(s)).trim()
        if (!v) return 'Bilao'
        return (/^uncategorized$/i.test(v) ? 'Bilao' : v)
      }
      const labels = res.data.map(r=> normalize(r._id))
      const vals = res.data.map(r=> r.total)
      const total = vals.reduce((a,b)=>a+b,0)
      const bestIdx = vals.indexOf(Math.max(0,...vals))
      // Compute growth vs previous period window
      const fmt = (d)=> new Date(d).toISOString().slice(0,10)
      const today = new Date()
      const z = (d)=> new Date(d.getFullYear(), d.getMonth(), d.getDate())
      const addDays = (d,n)=> new Date(d.getFullYear(), d.getMonth(), d.getDate()+n)
      const rangeName = filters?.range || catPeriod
      let prevStartStr = null, prevEndStr = null
      try {
        if (rangeName === 'Custom' && filters?.customStart && filters?.customEnd) {
          const cs = new Date(filters.customStart)
          const ce = new Date(filters.customEnd)
          const csZ = z(cs), ceZ = z(ce)
          const days = Math.max(1, Math.round((ceZ - csZ)/86400000) + 1)
          const prevEnd = addDays(csZ, -1)
          const prevStart = addDays(prevEnd, -(days-1))
          prevStartStr = fmt(prevStart); prevEndStr = fmt(prevEnd)
        } else if (rangeName === 'Daily') {
          const s = z(today)
          prevStartStr = fmt(addDays(s,-1)); prevEndStr = fmt(addDays(s,-1))
        } else if (rangeName === 'Weekly') {
          const d = z(today)
          const wday = (d.getDay()+6)%7 // Mon=0
          const start = addDays(d, -wday)
          const prevStart = addDays(start, -7)
          const prevEnd = addDays(start, -1)
          prevStartStr = fmt(prevStart); prevEndStr = fmt(prevEnd)
        } else if (rangeName === 'Monthly') {
          const d = z(today)
          const start = new Date(d.getFullYear(), d.getMonth(), 1)
          const prevStart = new Date(d.getFullYear(), d.getMonth()-1, 1)
          const prevEnd = new Date(d.getFullYear(), d.getMonth(), 0) // last day prev month
          prevStartStr = fmt(prevStart); prevEndStr = fmt(prevEnd)
        } else if (rangeName === 'Yearly') {
          const y = today.getFullYear()
          prevStartStr = fmt(new Date(y-1,0,1)); prevEndStr = fmt(new Date(y-1,11,31))
        }
      } catch {}
      let growth = null
      try {
        if (prevStartStr && prevEndStr) {
          const prev = await api(`/analytics/categories?range=custom&start=${encodeURIComponent(prevStartStr)}&end=${encodeURIComponent(prevEndStr)}`, { auth: true })
          const prevTotal = (prev?.data || []).reduce((a,r)=> a + Number(r.total||0), 0)
          if (prevTotal > 0) growth = ((total - prevTotal) / prevTotal) * 100
          else growth = null
        }
      } catch {
        growth = null
      }
      setCategories({ labels, data: vals, total, best: labels[bestIdx] || '-', growth })
    })()
  },[filters?.range, filters?.customStart, filters?.customEnd, catPeriod])

  const funnel = useMemo(()=>{
    return [
      { stage:'Pending', value: 48 },
      { stage:'Processing', value: 36 },
      { stage:'Done', value: 22 },
      { stage:'Delivered', value: 18 },
    ]
  },[])

  return { period, setPeriod, catPeriod, setCatPeriod, sales, categories, funnel, ordersSeries, currentOrdersSeries, customersSeries }
}

export default function Dashboard() {
  const filters = useFilters()
  const { range, setRange, customStart, setCustomStart, customEnd, setCustomEnd, toQuery } = filters
  const { period, setPeriod, catPeriod, setCatPeriod, sales, categories, funnel, ordersSeries, currentOrdersSeries, customersSeries } = useAnalytics(filters)
  const [fbAvg, setFbAvg] = useState({ labels: [], values: [], count: 0 })
  const [funnelLive, setFunnelLive] = useState({ period: 'daily', data: [] })
  const [kpis, setKpis] = useState({ totalSales: 0, totalOrders: 0, currentOrders: 0, totalCustomers: 0 })
  const [recentOrders, setRecentOrders] = useState([])
  const [viewOrder, setViewOrder] = useState(null)
  const [proofModal, setProofModal] = useState({ open:false, url:'' })
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelingId, setCancelingId] = useState(null)
  const [cancelReason, setCancelReason] = useState('Invalid GCash payment proof')
  const cancelPresetsGCash = [
    'Invalid GCash payment proof',
    'Incorrect reference number',
    'Screenshot does not match payment',
    'Suspicious duplicate payment proof',
    'Other (specify below)'
  ]
  const cancelPresetsCOD = [
    'Fake order / No intention to pay',
    'Invalid delivery address',
    'Customer unreachable',
    'Duplicate order',
    'Customer requested cancellation',
    'Other (specify below)'
  ]
  // History filters: default to completed-only (Delivered)
  const [histStatus, setHistStatus] = useState('Delivered')
  const [histType, setHistType] = useState('All') // All, Delivery, Pick Up, Take Out, Dine-in
  const [histStart, setHistStart] = useState('')
  const [histEnd, setHistEnd] = useState('')
  
  // Date range picker states for custom analytics range
  const [customDateRangeOpen, setCustomDateRangeOpen] = useState(false)
  const [customDateRange, setCustomDateRange] = useState([
    {
      startDate: customStart ? new Date(customStart) : null,
      endDate: customEnd ? new Date(customEnd) : null,
      key: 'selection'
    }
  ])
  const customDateRangeRef = useRef(null)
  
  // Date range picker states for history filters
  const [histDateRangeOpen, setHistDateRangeOpen] = useState(false)
  const [histDateRange, setHistDateRange] = useState([
    {
      startDate: histStart ? new Date(histStart) : null,
      endDate: histEnd ? new Date(histEnd) : null,
      key: 'selection'
    }
  ])
  const histDateRangeRef = useRef(null)
  const [histPage, setHistPage] = useState(1)
  const [histPages, setHistPages] = useState(1)
  const [histTotal, setHistTotal] = useState(0)

  // Sync custom date range with customStart/customEnd
  useEffect(() => {
    setCustomDateRange([{
      startDate: customStart ? new Date(customStart) : null,
      endDate: customEnd ? new Date(customEnd) : null,
      key: 'selection'
    }])
  }, [customStart, customEnd])

  // Sync history date range with histStart/histEnd
  useEffect(() => {
    setHistDateRange([{
      startDate: histStart ? new Date(histStart) : null,
      endDate: histEnd ? new Date(histEnd) : null,
      key: 'selection'
    }])
  }, [histStart, histEnd])

  // Close date range pickers when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (customDateRangeRef.current && !customDateRangeRef.current.contains(event.target)) {
        setCustomDateRangeOpen(false)
      }
      if (histDateRangeRef.current && !histDateRangeRef.current.contains(event.target)) {
        setHistDateRangeOpen(false)
      }
    }

    if (customDateRangeOpen || histDateRangeOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [customDateRangeOpen, histDateRangeOpen])

  // Handlers for custom date range
  const handleCustomDateRangeChange = (item) => {
    setCustomDateRange([item.selection])
    if (item.selection.startDate && item.selection.endDate) {
      const start = item.selection.startDate.toISOString().slice(0, 10)
      const end = item.selection.endDate.toISOString().slice(0, 10)
      setCustomStart(start)
      setCustomEnd(end)
    }
  }

  const clearCustomDateRange = () => {
    setCustomDateRange([{ startDate: null, endDate: null, key: 'selection' }])
    setCustomStart('')
    setCustomEnd('')
    setCustomDateRangeOpen(false)
  }

  // Handlers for history date range
  const handleHistDateRangeChange = (item) => {
    setHistDateRange([item.selection])
    if (item.selection.startDate && item.selection.endDate) {
      const start = item.selection.startDate.toISOString().slice(0, 10)
      const end = item.selection.endDate.toISOString().slice(0, 10)
      setHistStart(start)
      setHistEnd(end)
      setHistPage(1)
    }
  }

  const clearHistDateRange = () => {
    setHistDateRange([{ startDate: null, endDate: null, key: 'selection' }])
    setHistStart('')
    setHistEnd('')
    setHistDateRangeOpen(false)
    setHistPage(1)
  }

  useEffect(()=>{ (async()=>{
    const q = toQuery()
    const res = await api(`/analytics/funnel?${q}`, { auth: true })
    setFunnelLive(res)
  })() },[range, customStart, customEnd])

  // Load feedback averages for chart
  useEffect(()=>{ (async()=>{
    const q = toQuery()
    try { const res = await api(`/analytics/feedback-averages?${q}`, { auth: true }); setFbAvg(res) } catch { setFbAvg({ labels: [], values: [], count: 0 }) }
  })() },[range, customStart, customEnd])

  useEffect(()=>{ (async()=>{
    const q = toQuery()
    const res = await api(`/analytics/kpis?${q}`, { auth: true })
    setKpis(res)
  })() },[range, customStart, customEnd])

  // Load today's orders for Order History (keep simple & fast)
  useEffect(()=>{ (async()=>{
    try {
      // default load: today, first page
      const r = await api('/orders?today=1&status=Delivered&paged=1&page=1&limit=10', { auth: true })
      setRecentOrders(r.items||[]); setHistPage(r.page||1); setHistPages(r.pages||1); setHistTotal(r.total||0)
    } catch { setRecentOrders([]); setHistPage(1); setHistPages(1); setHistTotal(0) }
  })() },[])

  // Live refresh on sockets and by interval
  useEffect(()=>{
    joinAdminRoom();
    const s = getSocket();
    const refresh = async ()=>{
      const q = toQuery();
      const qs = new URLSearchParams();
      if (histStart && histEnd) { qs.set('start', histStart); qs.set('end', histEnd) } else { qs.set('today','1') }
      if (histStatus && histStatus!=='All') qs.set('status', histStatus)
      qs.set('paged','1'); qs.set('page', String(histPage)); qs.set('limit','10');
      const [kpiRes, funnelRes, todayOrders] = await Promise.all([
        api(`/analytics/kpis?${q}`, { auth: true }),
        api(`/analytics/funnel?${q}`, { auth: true }),
        api(`/orders?${qs.toString()}`, { auth: true })
      ]);
      setKpis(kpiRes); setFunnelLive(funnelRes);
      if (todayOrders && todayOrders.items) {
        setRecentOrders(todayOrders.items); setHistPages(todayOrders.pages||1); setHistTotal(todayOrders.total||0);
      } else {
        setRecentOrders(todayOrders||[]);
      }
    };
    const onOrder = ()=> refresh();
    s.on('orderCreated', onOrder);
    s.on('orderUpdated', onOrder);
    const id = setInterval(refresh, 30000);
    return ()=> { s.off('orderCreated', onOrder); s.off('orderUpdated', onOrder); clearInterval(id); };
  },[range, customStart, customEnd, histStatus, histPage, histStart, histEnd])

  // Display method label mapping (Pickup → Pick Up/Take Out)
  const displayMethod = (o)=> (o?.orderType === 'Pickup' ? (o?.customerId ? 'Pick Up' : 'Take Out') : (o?.orderType || ''))

  // Client-side method filter for history list and export
  const filteredRecent = useMemo(()=>{
    const list = Array.isArray(recentOrders) ? recentOrders : []
    if (histType === 'All') return list
    return list.filter(o => {
      const m = displayMethod(o)
      if (histType === 'Delivery') return o?.orderType === 'Delivery'
      if (histType === 'Dine-in') return o?.orderType === 'Dine-in'
      if (histType === 'Pick Up') return o?.orderType === 'Pickup' && !!o?.customerId
      if (histType === 'Take Out') return o?.orderType === 'Pickup' && !o?.customerId
      return true
    })
  }, [recentOrders, histType])

  // Nivo chart data transforms
  const salesLineData = useMemo(() => ([{
    id: 'Sales',
    color: '#E9C46A',
    data: sales.labels.map((x, i) => ({ x, y: Number(sales.data[i] ?? 0) }))
  }]), [sales])

  const categoriesBarData = useMemo(() => (
    categories.labels.map((label, i) => ({ id: label, value: Number(categories.data[i] ?? 0) }))
  ), [categories])

  const fbBarData = useMemo(() => (
    (fbAvg.labels || []).map((q, i) => ({
      question: q,
      avg: Number((fbAvg.values?.[i] ?? 0).toFixed ? fbAvg.values[i].toFixed(2) : (fbAvg.values?.[i] ?? 0))
    }))
  ), [fbAvg])

  // Shared colors for small UI bits (like funnel segments)
  const colors = ['#6b7280','#f59e0b','#10b981','#3b82f6','#ef4444','#a78bfa','#14b8a6','#f97316']

  // Shared Nivo theme for consistent look
  const nivoTheme = useMemo(() => ({
    textColor: '#334155',
    fontSize: 12,
    axis: {
      domain: { line: { stroke: '#e2e8f0', strokeWidth: 1 } },
      ticks: {
        line: { stroke: '#e2e8f0', strokeWidth: 1 },
        text: { fill: '#64748b' },
      },
      legend: { text: { fontSize: 12, fill: '#475569' } },
    },
    grid: { line: { stroke: '#e2e8f0', strokeWidth: 1 } },
    tooltip: {
      container: {
        background: '#ffffff',
        color: '#111827',
        fontSize: 12,
        padding: '6px 8px',
        border: '1px solid #e5e7eb',
        borderRadius: 4,
        boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
      }
    }
  }), [])

  // Funnel data transform (ordered stages)
  const statusOrder = ['Pending','Preparing','Ready','Out for Delivery','Delivered']
  const funnelData = useMemo(() => {
    const toLabel = (s)=> (s === 'Preparing' ? 'Processing' : (s === 'Delivered' ? 'Done' : (s || 'Unknown')))
    const raw = Array.isArray(funnelLive.data) ? funnelLive.data : []
    const idxOf = (s) => {
      const i = statusOrder.indexOf(s)
      return i >= 0 ? i : statusOrder.length + 1
    }
    const stageOf = (d) => (d?.stage ?? d?.status ?? 'Unknown')
    const sorted = [...raw].sort((a,b)=> idxOf(stageOf(a)) - idxOf(stageOf(b)))
    return sorted.map(d => {
      const s = stageOf(d)
      return {
        id: s,
        label: toLabel(s),
        value: Number.isFinite(Number(d?.count)) ? Math.max(0, Number(d.count)) : 0
      }
    })
  }, [funnelLive])

  return (
    <div className="container-fluid page-in">
      <h2 style={{fontWeight:800, marginBottom:8}}>Dashboard</h2>
      <div className="page-subtext">Live overview of sales, categories, orders, and ratings for the selected period.</div>

      {/* KPI Cards */}
      <div className="kpi-row">
        <div className="kpi-card ripple">
          <div className="kpi-icon" style={{background:'#1e88e5'}}><i className="bi bi-cash-coin"></i></div>
          <div className="kpi-body">
            <div className="kpi-value">₱ {Number(kpis.totalSales).toLocaleString()}</div>
            <div className="kpi-caption">Total Sales</div>
            <div className="kpi-spark" style={{height:32, marginTop:6}}>
              <SparkLineChart
                data={(Array.isArray(sales.data) && sales.data.length>0 ? sales.data : [0]).map(v=> Number(v||0))}
                height={32}
                curve="monotoneX"
                colors={["#3b82f6"]}
                area
                showTooltip
                valueFormatter={(v)=> `₱${Number(v||0).toLocaleString()}`}
                margin={{ left: 0, right: 0, top: 2, bottom: 0 }}
              />
            </div>
          </div>
        </div>
        <div className="kpi-card ripple">
          <div className="kpi-icon" style={{background:'#43a047'}}><i className="bi bi-receipt"></i></div>
          <div className="kpi-body">
            <div className="kpi-value">{kpis.totalOrders}</div>
            <div className="kpi-caption">Total Orders</div>
            <div className="kpi-spark" style={{height:32, marginTop:6}}>
              <SparkLineChart
                data={(Array.isArray(ordersSeries) && ordersSeries.length>0 ? ordersSeries : [0]).map(v=> Number(v||0))}
                height={32}
                curve="monotoneX"
                colors={["#10b981"]}
                area
                showTooltip
                valueFormatter={(v)=> `${Number(v||0).toLocaleString()}`}
                margin={{ left: 0, right: 0, top: 2, bottom: 0 }}
              />
            </div>
          </div>
        </div>
        <div className="kpi-card ripple">
          <div className="kpi-icon" style={{background:'#fb8c00'}}><i className="bi bi-activity"></i></div>
          <div className="kpi-body">
            <div className="kpi-value">{kpis.currentOrders}</div>
            <div className="kpi-caption">Current Orders</div>
            <div className="kpi-spark" style={{height:32, marginTop:6}}>
              <SparkLineChart
                data={(Array.isArray(currentOrdersSeries) && currentOrdersSeries.length>0 ? currentOrdersSeries : [0]).map(v=> Number(v||0))}
                height={32}
                curve="monotoneX"
                colors={["#f59e0b"]}
                area
                showTooltip
                valueFormatter={(v)=> `${Number(v||0).toLocaleString()}`}
                margin={{ left: 0, right: 0, top: 2, bottom: 0 }}
              />
            </div>
          </div>
        </div>
        <div className="kpi-card ripple">
          <div className="kpi-icon" style={{background:'#8e24aa'}}><i className="bi bi-people"></i></div>
          <div className="kpi-body">
            <div className="kpi-value">{kpis.totalCustomers}</div>
            <div className="kpi-caption">Total Customers</div>
            <div className="kpi-spark" style={{height:32, marginTop:6}}>
              <SparkLineChart
                data={(Array.isArray(customersSeries) && customersSeries.length>0 ? customersSeries : [0]).map(v=> Number(v||0))}
                height={32}
                curve="monotoneX"
                colors={["#a78bfa"]}
                area
                showTooltip
                valueFormatter={(v)=> `${Number(v||0).toLocaleString()}`}
                margin={{ left: 0, right: 0, top: 2, bottom: 0 }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3 mb-3" style={{background:'#f8fafc'}}>
        <div className="d-flex flex-wrap align-items-center gap-2">
          {[
            { value: 'Daily', label: 'Today' },
            { value: 'Weekly', label: 'This Week' },
            { value: 'Monthly', label: 'This Month' },
              { value: 'Yearly', label: 'This Year' },
            { value: 'Custom', label: 'Custom' },
          ].map(opt => (
            <button
              key={opt.value}
              className={`btn btn-sm ripple ${range===opt.value ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={()=>setRange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
          {range==='Custom' && (
            <div className="d-flex align-items-center gap-2" style={{ position: 'relative' }} ref={customDateRangeRef}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setCustomDateRangeOpen(!customDateRangeOpen)}
                style={{ minWidth: '200px', textAlign: 'left' }}
              >
                {customStart && customEnd 
                  ? `${new Date(customStart).toLocaleDateString()} - ${new Date(customEnd).toLocaleDateString()}`
                  : 'Select Date Range'
                }
              </button>
              {customDateRangeOpen && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  zIndex: 1000,
                  marginTop: '4px',
                  background: '#fff',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                }}>
                  <DateRange
                    ranges={customDateRange}
                    onChange={handleCustomDateRangeChange}
                    moveRangeOnFirstSelection={false}
                    months={2}
                    direction="horizontal"
                  />
                  <div style={{ padding: '8px', display: 'flex', gap: '8px', justifyContent: 'flex-end', borderTop: '1px solid #e5e7eb' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={clearCustomDateRange}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => setCustomDateRangeOpen(false)}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="bento-grid">
        <div className="card dash-card bento-item bento-sales">
          <div className="dash-card-header">
            <div className="fw-medium">Sales Over Time</div>
          </div>
          <div className="mb-2 small text-muted">Sales trend for the selected period</div>
          <div className="refresh-in" style={{ height: 260 }} key={`sales-${range}-${sales.labels.length}`}>
            <ResponsiveLine
              data={salesLineData}
              margin={{ top: 20, right: 20, bottom: 40, left: 48 }}
              xScale={{ type: 'point' }}
              yScale={{ type: 'linear', min: 0, max: 'auto', stacked: false }}
              axisBottom={{ tickRotation: -45, tickPadding: 8, format: v => (range==='Daily' ? ((Number(v)%12)||12)+ (Number(v)<12? ' AM':' PM') : v) }}
              axisLeft={{ tickSize: 5, tickPadding: 5, tickRotation: 0, legend: 'Sales', legendOffset: -40, legendPosition: 'middle', format: v => `${Number(v).toLocaleString()}` }}
              enablePoints={true}
              pointSize={6}
              pointColor={'#E9C46A'}
              pointBorderWidth={2}
              pointBorderColor={'#ffffff'}
              useMesh={true}
              colors={['#E9C46A']}
              tooltip={({ point }) => (
                <div>
                  <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:2 }}>
                    <span style={{ width:10, height:10, background: point.serieColor, display:'inline-block', borderRadius:2 }} />
                    <strong>{String(point.data.xFormatted ?? point.data.x)}</strong>
                  </div>
                  <div>Sales: {Number(point.data.y).toLocaleString()}</div>
                </div>
              )}
              animate={true}
              motionConfig="gentle"
              theme={nivoTheme}
              lineWidth={3}
              curve="monotoneX"
              areaOpacity={0.2}
              enableArea={true}
            />
          </div>
        </div>
        <div className="card dash-card bento-item bento-cats">
          <div className="dash-card-header">
            <div className="fw-medium">Top-Selling Categories</div>
          </div>
          <div className="mb-3 small text-muted">Best-performing categories.</div>
          {/* floating stats box positioned below header, above chart */}
          <div className="card p-2 cat-stats cat-stats-float" style={{background:'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)', borderRadius: '10px', border: '1px solid #e2e8f0'}}>
            <div className="d-flex justify-content-between align-items-center" style={{fontSize:'12px', marginBottom: '6px'}}>
              <span className="text-muted fw-500">Total Items Sold</span>
              <span className="fw-bold" style={{fontSize:'13px', color: '#1e293b'}}>{Number(categories.total||0).toLocaleString()}</span>
            </div>
            <div style={{height: '1px', background: '#e2e8f0', margin: '6px 0'}}></div>
            <div className="d-flex justify-content-between align-items-center" style={{fontSize:'12px', marginTop: '6px'}}>
              <span className="text-muted fw-500">Best Category</span>
              <span className="fw-bold" style={{fontSize:'13px', color: '#d97706'}}>{categories.best || '-'}</span>
            </div>
          </div>
          <div className="cat-split">
            <div className="cat-chart-wrap">
              <div className="refresh-in" style={{ height: 260, minHeight: 260, marginTop: '16px' }} key={`cats-${range}-${categories.labels.length}`}>
                <ResponsiveBar
                  data={categoriesBarData}
                  keys={['value']}
                  indexBy="id"
                  margin={{ top: 10, right: 20, bottom: 50, left: 50 }}
                  padding={0.5}
                  valueScale={{ type: 'linear' }}
                  indexScale={{ type: 'band', round: true }}
                  colors={({ id, indexValue }) => {
                    const categoryColors = [
                      '#E9C46A', // Gold
                      '#F59E0B', // Amber
                      '#D97706', // Orange
                      '#F87171', // Red
                      '#A78BFA', // Purple
                      '#60A5FA', // Blue
                      '#34D399', // Teal
                      '#FBBF24', // Yellow
                      '#FB923C', // Orange-600
                      '#EC4899', // Pink
                    ]
                    const idx = categoriesBarData.findIndex(cat => cat.id === indexValue)
                    return categoryColors[idx % categoryColors.length]
                  }}
                  borderRadius={6}
                  borderColor="transparent"
                  axisBottom={{ 
                    tickRotation: -35, 
                    tickPadding: 8,
                    tickFontSize: 12,
                    tickTextColor: '#6b7280'
                  }}
                  axisLeft={{ 
                    tickSize: 5, 
                    tickPadding: 8, 
                    tickRotation: 0, 
                    format: v => Number(v).toLocaleString(),
                    tickFontSize: 11,
                    tickTextColor: '#6b7280'
                  }}
                  enableLabel={true}
                  label={d => `${Number(d.value).toLocaleString()}`}
                  labelSkipWidth={12}
                  labelTextColor="#1f2937"
                  labelFontSize={12}
                  labelFontWeight={600}
                  tooltip={({ data, color }) => (
                    <div style={{background: '#fff', padding: '10px 12px', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', fontSize: '13px', fontWeight: 600}}>
                      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                        <span style={{width: 10, height: 10, background: color, borderRadius: '2px'}}></span>
                        <strong>{data.indexValue}</strong>
                      </div>
                      <div style={{marginTop: '6px', color: '#4b5563'}}>Items: <strong style={{color: color}}>{Number(data.value).toLocaleString()}</strong></div>
                    </div>
                  )}
                  animate={true}
                  motionConfig="gentle"
                  theme={nivoTheme}
                />
              </div>
            </div>
          </div>
        </div>
        
        <div className="card dash-card bento-item bento-funnel">
            <div className="dash-card-header"><div className="fw-medium">Order Process Breakdown</div></div>
            <div className="mb-2 small text-muted">Proportion of orders by stage for the selected period</div>
            {(()=>{
          const safeData = Array.isArray(funnelData) ? funnelData.filter(p=> Number.isFinite(p.value) && p.value >= 0) : []
          const total = safeData.reduce((a,b)=> a + Number(b.value||0), 0)
          const hasData = safeData.length > 0 && total > 0
          if (!hasData) {
            return (
              <div className="d-flex align-items-center justify-content-center" style={{ height: 260, minHeight: 260 }}>
                <div className="text-muted">No funnel data for this period.</div>
              </div>
            )
          }
          return (
            <div>
              <div className="refresh-in" style={{ height: 240, minHeight: 240 }} key={`funnel-${range}-${funnelData.length}`}>
                <ResponsivePie
                  data={safeData}
                  margin={{ top: 10, right: 20, bottom: 10, left: 20 }}
                  innerRadius={0.55}
                  padAngle={1}
                  cornerRadius={4}
                  activeOuterRadiusOffset={8}
                  colors={[ '#60a5fa', '#34d399', '#f59e0b', '#fda4af', '#ef4444' ]}
                  borderWidth={1}
                  borderColor={{ from: 'color', modifiers: [['darker', 0.6]] }}
                  arcLabelsSkipAngle={12}
                  arcLabelsTextColor={{ from: 'color', modifiers: [['darker', 3]] }}
                  valueFormat={v => Number(v).toLocaleString()}
                  tooltip={({ datum }) => {
                    const val = Number(datum.value||0)
                    const pct = Math.round((val / (total || 1)) * 100)
                    const displayLabel = datum?.label ?? datum?.id ?? 'Stage'
                    return (
                      <div>
                        <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:2 }}>
                          <span style={{ width:10, height:10, background: datum.color, display:'inline-block', borderRadius:2 }} />
                          <strong>{String(displayLabel)}</strong>
                        </div>
                        <div>{val.toLocaleString()} ({pct}%)</div>
                      </div>
                    )
                  }}
                  theme={nivoTheme}
                  animate={true}
                  motionConfig="gentle"
                />
              </div>
              <div className="d-flex flex-wrap gap-3 mt-2 align-items-center">
                {safeData.map((f)=>{
                  const pct = Math.round(((Number(f.value||0))/(total||1))*100)
                  return (
                    <div key={f.id} className="d-flex align-items-center gap-2">
                      <span className="text-muted small">{f.label}</span>
                      <span className="fw-semibold small">{Number(f.value||0).toLocaleString()}</span>
                      <span className="text-muted small">({pct}%)</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })()}
        </div>
        <div className="card dash-card bento-item bento-fb">
            <div className="dash-card-header"><div className="fw-medium">Average Ratings by Question</div></div>
            <div className="mb-2 small text-muted">Average ratings from customer feedback (0–5)</div>
            <div className="refresh-in" style={{ height: 300 }} key={`fb-${range}-${fbAvg.labels.length}`}>
              <ResponsiveBar
                data={fbBarData}
                keys={['avg']}
                indexBy="question"
                layout="horizontal"
                margin={{ top: 10, right: 28, bottom: 36, left: 140 }}
                padding={0.5}
                valueScale={{ type: 'linear' }}
                indexScale={{ type: 'band', round: true }}
                minValue={0}
                maxValue={5}
                colors="#3b82f6"
                borderRadius={6}
                borderColor={{ from: 'color', modifiers: [['darker', 1.2]] }}
                axisBottom={{ legend: 'Average Rating', legendOffset: 28, legendPosition: 'middle', tickValues: [0,1,2,3,4,5], tickRotation: 0 }}
                axisLeft={{ tickSize: 5, tickPadding: 8, tickRotation: 0 }}
                enableGridY={false}
                enableGridX={true}
                enableLabel={true}
                valueFormat={v => Number(v).toFixed(2)}
                label={d => Number(d.value).toFixed(2)}
                labelSkipWidth={24}
                labelTextColor="#ffffff"
                tooltip={({ color, indexValue, value }) => (
                  <div>
                    <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:2 }}>
                      <span style={{ width:10, height:10, background: color, display:'inline-block', borderRadius:2 }} />
                      <strong>{String(indexValue)}</strong>
                    </div>
                    <div>{'Average: ' + Number(value).toFixed(2)} {'\u2605'}</div>
                  </div>
                )}
                animate={true}
                motionConfig="gentle"
                theme={nivoTheme}
              />
            </div>
        </div>
      </div>

      {/* Order History (Today) */}
      <div className="card dash-card mt-3">
        <div className="dash-card-header d-flex justify-content-between align-items-center">
          <div className="fw-medium">Order History</div>
          <div className="d-flex align-items-center gap-2">
            <select className="form-select form-select-sm" style={{width: 'auto'}} value={histType} onChange={(e)=>{ setHistType(e.target.value) }}>
              {['All','Delivery','Pick Up','Take Out','Dine-in'].map(x=> (<option key={x} value={x}>{x}</option>))}
            </select>
            <div style={{ position: 'relative' }} ref={histDateRangeRef}>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={() => setHistDateRangeOpen(!histDateRangeOpen)}
                style={{ minWidth: '200px', textAlign: 'left' }}
              >
                {histStart && histEnd 
                  ? `${new Date(histStart).toLocaleDateString()} - ${new Date(histEnd).toLocaleDateString()}`
                  : 'Select Date Range'
                }
              </button>
              {histDateRangeOpen && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  zIndex: 1000,
                  marginTop: '4px',
                  background: '#fff',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                }}>
                  <DateRange
                    ranges={histDateRange}
                    onChange={handleHistDateRangeChange}
                    moveRangeOnFirstSelection={false}
                    months={2}
                    direction="horizontal"
                  />
                  <div style={{ padding: '8px', display: 'flex', gap: '8px', justifyContent: 'flex-end', borderTop: '1px solid #e5e7eb' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={clearHistDateRange}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => setHistDateRangeOpen(false)}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button className="btn btn-sm btn-outline-secondary" onClick={async()=>{
              const qs = new URLSearchParams();
              if (histStart && histEnd) { qs.set('start', histStart); qs.set('end', histEnd) } else { qs.set('today','1') }
              if (histStatus && histStatus!=='All') qs.set('status', histStatus)
              qs.set('paged','1'); qs.set('page', String(histPage)); qs.set('limit','10');
              const r = await api(`/orders?${qs.toString()}`, { auth: true });
              setRecentOrders(Array.isArray(r.items) ? r.items : (Array.isArray(r) ? r : []));
              if (r && r.items) { setHistPages(r.pages||1); setHistTotal(r.total||0) }
            }}>Apply</button>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead>
              <tr className="text-muted">
                <th style={{whiteSpace:'nowrap'}}>Order</th>
                <th>Customer</th>
                <th>Method</th>
                <th>Payment</th>
                <th>GCash Ref</th>
                <th style={{whiteSpace:'nowrap'}}>Created</th>
                <th className="text-end">Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
                  {(filteredRecent||[]).map(o=> (
                <tr key={String(o._id)}>
                  <td style={{whiteSpace:'nowrap'}}>{getOrderCode(o)}</td>
                  <td>{o.customerName || o.customerId?.name || '—'}</td>
                  <td>{displayMethod(o)}</td>
                  <td>{o.paymentMethod==='gcash' ? 'GCash' : (o.orderType==='Delivery' ? 'Cash on Delivery' : 'Cash')}</td>
                  <td>{o.paymentMethod==='gcash' ? (o.gcashRef || '—') : '—'}</td>
                  <td style={{whiteSpace:'nowrap'}}>{new Date(o.createdAt).toLocaleString()}</td>
                  <td className="text-end">₱{Number(o.totalPrice||0).toFixed(2)}</td>
                  <td className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={()=> setViewOrder(o)}>View</button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      title="Copy link"
                      onClick={async()=>{
                        const link = `${window.location.origin}/admin/orders?focus=${encodeURIComponent(o._id)}`;
                        try { await navigator.clipboard.writeText(link); if (window.__APP_TOAST) window.__APP_TOAST({ title:'Copied', body:'Link copied to clipboard', type:'success' }) } catch { if (window.__APP_TOAST) window.__APP_TOAST({ title:'Copied', body: link, type:'success' }) }
                      }}
                    >
                      <i className="bi bi-clipboard" aria-hidden="true"></i>
                    </button>
                  </td>
                </tr>
              ))}
              {(!filteredRecent || filteredRecent.length===0) && (
                <tr><td colSpan={7} className="text-center text-muted py-3">No orders found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="d-flex justify-content-between align-items-center p-2">
          <div className="d-flex align-items-center gap-2">
            <div className="small text-muted">Total: {histTotal}</div>
            <button className="btn btn-sm btn-outline-success" onClick={async()=>{
              const qs = new URLSearchParams();
              if (histStart && histEnd) { qs.set('start', histStart); qs.set('end', histEnd) } else { qs.set('today','1') }
              if (histStatus && histStatus!=='All') qs.set('status', histStatus)
              // fetch full set for CSV (no paged)
              const data = await api(`/orders?${qs.toString()}`, { auth: true });
              let rows = Array.isArray(data) ? data : (Array.isArray(data.items) ? data.items : []);
              // Apply client-side method filter consistently for export
              if (histType !== 'All') {
                rows = rows.filter(o => {
                  const m = displayMethod(o)
                  if (histType === 'Delivery') return o?.orderType === 'Delivery'
                  if (histType === 'Dine-in') return o?.orderType === 'Dine-in'
                  if (histType === 'Pick Up') return o?.orderType === 'Pickup' && !!o?.customerId
                  if (histType === 'Take Out') return o?.orderType === 'Pickup' && !o?.customerId
                  return true
                })
              }
              const esc = (v)=> {
                if (v==null) return '';
                const s = String(v);
                return /[,"]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
              };
              const header = ['OrderId','Customer','Method','Payment','GCashRef','CreatedAt','Total','ItemsCount','Address'];
              const lines = [header.join(',')].concat(rows.map(o=> [
                o._id,
                o.customerName || o.customerId?.name || '',
                displayMethod(o),
                (o.paymentMethod==='gcash' ? 'GCash' : (o.orderType==='Delivery' ? 'Cash on Delivery' : 'Cash')),
                (o.paymentMethod==='gcash' ? (o.gcashRef || '') : ''),
                new Date(o.createdAt).toISOString(),
                Number(o.totalPrice||0).toFixed(2),
                Array.isArray(o.items) ? o.items.length : 0,
                o.address || ''
              ].map(esc).join(',')));
              const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url; a.download = 'orders.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
            }}>Export CSV</button>
          </div>
          <div className="btn-group">
            <button className="btn btn-sm btn-outline-secondary" disabled={histPage<=1} onClick={async()=>{
              const next = Math.max(1, histPage-1); setHistPage(next);
              const qs = new URLSearchParams();
              if (histStart && histEnd) { qs.set('start', histStart); qs.set('end', histEnd) } else { qs.set('today','1') }
              if (histStatus && histStatus!=='All') qs.set('status', histStatus)
              qs.set('paged','1'); qs.set('page', String(next)); qs.set('limit','10');
              const r = await api(`/orders?${qs.toString()}`, { auth: true });
              setRecentOrders(Array.isArray(r.items) ? r.items : (Array.isArray(r) ? r : []));
              if (r && r.items) { setHistPages(r.pages||1); setHistTotal(r.total||0) }
            }}>Prev</button>
            <button className="btn btn-sm btn-outline-secondary" disabled={histPage>=histPages} onClick={async()=>{
              const next = Math.min(histPages, histPage+1); setHistPage(next);
              const qs = new URLSearchParams();
              if (histStart && histEnd) { qs.set('start', histStart); qs.set('end', histEnd) } else { qs.set('today','1') }
              if (histStatus && histStatus!=='All') qs.set('status', histStatus)
              qs.set('paged','1'); qs.set('page', String(next)); qs.set('limit','10');
              const r = await api(`/orders?${qs.toString()}`, { auth: true });
              setRecentOrders(Array.isArray(r.items) ? r.items : (Array.isArray(r) ? r : []));
              if (r && r.items) { setHistPages(r.pages||1); setHistTotal(r.total||0) }
            }}>Next</button>
          </div>
          <div className="small text-muted">Page {histPage} of {histPages}</div>
        </div>
      </div>

      {/* Order detail modal (same style as Orders page) */}
      {viewOrder && (
        <div className="modal-overlay" onClick={()=>setViewOrder(null)}>
          <div className="modal modal-lg modal-centered modal-brand" onClick={(e)=>e.stopPropagation()}>
            <div className="modal-header brand">
              <div className="modal-title">{getOrderCode(viewOrder) ? `Order ${getOrderCode(viewOrder)}` : 'Order'}</div>
              <button className="modal-close" onClick={()=>setViewOrder(null)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="om-meta">
                <div className="om-box">
                  <div className="om-label">Customer</div>
                  <div className="om-value fw-bold">{viewOrder.customerName || viewOrder.customerId?.name || '—'}</div>
                  <div className="text-muted small">{viewOrder.customerId?.email || '—'}{viewOrder.customerId?.phoneNumber ? ` • ${viewOrder.customerId.phoneNumber}` : ''}</div>
                </div>
                <div className="om-box">
                  <div className="om-label">Created</div>
                  <div className="om-value">{new Date(viewOrder.createdAt).toLocaleString()}</div>
                </div>
                <div className="om-box">
                  <div className="om-label">Method</div>
                  <div className="om-value">{viewOrder.orderType === 'Pickup' ? (viewOrder.customerId ? 'Pick Up' : 'Take Out') : viewOrder.orderType}</div>
                </div>
                <div className="om-box">
                  <div className="om-label">Payment</div>
                  <div className="om-value">{viewOrder.paymentMethod==='gcash' ? 'GCash' : (viewOrder.orderType==='Delivery' ? 'Cash on Delivery' : 'Cash')}</div>
                  {viewOrder.paymentMethod==='gcash' && (
                    <div className="small text-muted" style={{marginTop:4}}>Ref: <span className="fw-semibold">{viewOrder.gcashRef || '—'}</span></div>
                  )}
                  {viewOrder.paymentMethod==='gcash' && viewOrder.gcashProofUrl && (
                    <div style={{marginTop:6}}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={()=> setProofModal({ open:true, url: assetUrl(viewOrder.gcashProofUrl) })}
                      >View Proof</button>
                    </div>
                  )}
                </div>
              </div>
              {viewOrder.orderType==='Delivery' && viewOrder.address && (
                <div className="om-box om-address"><span className="om-label">Address</span><div className="om-value">{viewOrder.address}</div></div>
              )}
              {viewOrder.note && (
                <div className="om-box om-note"><span className="om-label">Order Note</span><div className="om-value">{viewOrder.note}</div></div>
              )}
              <div className="om-box">
                <div className="om-label">Order Progress</div>
                <OrderStatusStepper status={viewOrder.status} orderType={viewOrder.orderType} />
              </div>
              <div className="oc-table">
                <div className="oc-row oc-head">
                  <div className="oc-cell name">Item</div>
                  <div className="oc-cell price">Price</div>
                  <div className="oc-cell qty">Qty</div>
                </div>
                {(viewOrder.items||[]).map((i,idx)=>{
                  const baseUnit = Number(i.price||0)
                  const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
                  return (
                    <div className="oc-row" key={idx}>
                      <div className="oc-cell name">
                        {isBilao ? `Bilao(${i.bilao?.size||'-'})` : i.name}
                        {isBilao && Array.isArray(i.bilao.items) && i.bilao.items.length>0 && (
                          <ul className="mb-0" style={{paddingLeft:18}}>
                            {i.bilao.items.map((bi,biIdx)=> (<li key={biIdx} className="text-muted">{`${bi.quantity||1}x ${bi.name}`}</li>))}
                          </ul>
                        )}
                        {!isBilao && (() => {
                          // Support both old format (array of strings) and new format (array of objects with quantities)
                          const addons = Array.isArray(i.addons) ? i.addons : []
                          if (addons.length === 0) return null
                          const addonsList = addons.map(ad => {
                            if (typeof ad === 'string') return ad
                            return `${ad.name}${ad.quantity > 1 ? ` ×${ad.quantity}` : ''}`
                          })
                          return (
                            <div className="om-addonline text-muted small">Add-ons: {addonsList.join(', ')}</div>
                          )
                        })()}
                      </div>
                      <div className="oc-cell price">
                        <div className="oc-price-main">₱{baseUnit.toFixed(2)}</div>
                        {Array.isArray(i.addons) && i.addons.length>0 && (
                          <div className="oc-price-sub">+₱{Number(i.unitAddonsTotal||0).toFixed(2)} add-ons</div>
                        )}
                      </div>
                      <div className="oc-cell qty">{i.quantity}</div>
                    </div>
                  )
                })}
              </div>
              {(() => {
                const subtotal = (viewOrder.items||[]).reduce((s,i)=> s + Number(i.lineTotal ?? ((Number(i.price||0)+(Number(i.unitAddonsTotal||0))) * Number(i.quantity||0))), 0)
                const fee = viewOrder.orderType==='Delivery' ? Math.max(0, Number(viewOrder.totalPrice||0) - subtotal) : 0
                return (
                  <div className="om-totals">
                    <div className="row"><span>Subtotal</span><span>₱{subtotal.toFixed(2)}</span></div>
                    {fee>0 && <div className="row"><span>Delivery fee</span><span>₱{fee.toFixed(2)}</span></div>}
                    <div className="divider" />
                    <div className="row total"><span>Total</span><span>₱{Number(viewOrder.totalPrice||0).toFixed(2)}</span></div>
                  </div>
                )
              })()}
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={()=>setViewOrder(null)}>Close</button>
              {viewOrder.status==='Pending' && (viewOrder.paymentMethod==='gcash' || viewOrder.paymentMethod==='cod') && (
                <button
                  className="btn-danger"
                  disabled={String(cancelingId)===String(viewOrder._id)}
                  onClick={()=>{ 
                    setCancelOpen(true); 
                    setCancelReason(viewOrder.paymentMethod==='gcash' ? 'Invalid GCash payment proof' : 'Fake order / No intention to pay'); 
                  }}
                  title={viewOrder.paymentMethod==='gcash' ? 'Cancel order due to invalid/fraudulent GCash payment' : 'Cancel order (fake order or customer issue)'}
                >{String(cancelingId)===String(viewOrder._id) ? 'Canceling…' : 'Cancel Order'}</button>
              )}
            </div>
          </div>
        </div>
      )}
      {cancelOpen && viewOrder && (
        <div className="modal-overlay" onClick={()=>{ if(!cancelingId) setCancelOpen(false) }}>
          <div className="modal modal-centered modal-sm" onClick={(e)=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{getOrderCode(viewOrder) ? `Cancel ${getOrderCode(viewOrder)}` : 'Cancel Order'}</div>
              <button className="modal-close" onClick={()=>{ if(!cancelingId) setCancelOpen(false) }}>×</button>
            </div>
            <div className="modal-body">
              <div className="small mb-2" style={{color:'#374151'}}>
                This will mark the order as Canceled. Provide a clear reason for audit logs.
              </div>
              <div className="mb-2">
                <label className="form-label small fw-semibold">Reason Preset</label>
                <select
                  className="form-select form-select-sm"
                  value={(viewOrder?.paymentMethod==='gcash' ? cancelPresetsGCash : cancelPresetsCOD).includes(cancelReason) ? cancelReason : 'Other (specify below)'}
                  onChange={(e)=>{
                    const val = e.target.value
                    if (val === 'Other (specify below)') return
                    setCancelReason(val)
                  }}
                  disabled={!!cancelingId}
                >
                  {(viewOrder?.paymentMethod==='gcash' ? cancelPresetsGCash : cancelPresetsCOD).map(r => (<option key={r} value={r}>{r}</option>))}
                </select>
              </div>
              <div>
                <label className="form-label small fw-semibold">Detailed Reason (max 300 chars)</label>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  placeholder="Enter additional details or overwrite preset..."
                  value={cancelReason}
                  onChange={(e)=> setCancelReason(e.target.value.slice(0,300))}
                  style={{resize:'vertical'}}
                  disabled={!!cancelingId}
                />
                <div className="small text-muted mt-1">{cancelReason.length}/300</div>
                {!(cancelReason && cancelReason.trim().length>0) && (
                  <div className="text-danger small mt-1">Reason is required.</div>
                )}
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={()=>{ if(!cancelingId) setCancelOpen(false) }}>Keep Order</button>
              <button
                className="btn-danger"
                disabled={!!cancelingId || !(cancelReason && cancelReason.trim().length>0 && cancelReason.trim().length<=300)}
                onClick={async()=>{
                  if(cancelingId) return
                  setCancelingId(String(viewOrder._id))
                  try {
                    const updated = await api(`/orders/${encodeURIComponent(String(viewOrder._id))}/admin-cancel`, {
                      method:'POST', auth:true, body:{ cancelReason }
                    })
                    // Update local recentOrders and viewOrder
                    setRecentOrders(prev => prev.map(x => String(x._id)===String(updated._id) ? updated : x))
                    setViewOrder(updated)
                    try { if(window.__APP_TOAST) window.__APP_TOAST({ title:'Order canceled', body:`${getOrderCode(updated)} marked as Canceled`, type:'success' }) } catch {}
                  } catch(e) {
                    try { if(window.__APP_TOAST) window.__APP_TOAST({ title:'Cancel failed', body:e?.message||'Unable to cancel', type:'danger' }) } catch {}
                  } finally {
                    setCancelingId(null)
                    setCancelOpen(false)
                  }
                }}
              >{cancelingId ? 'Canceling…' : 'Cancel Order'}</button>
            </div>
          </div>
        </div>
      )}
      {proofModal.open && (
        <div className="modal-overlay" onClick={()=> setProofModal({ open:false, url:'' })}>
          <div className="modal modal-centered" style={{maxWidth:480}} onClick={(e)=> e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">GCash Payment Proof</div>
              <button className="modal-close" onClick={()=> setProofModal({ open:false, url:'' })}>×</button>
            </div>
            <div className="modal-body" style={{textAlign:'center'}}>
              <div style={{marginBottom:10, fontSize:12, color:'#6b7280'}}>Reference image provided by customer</div>
              <img
                src={proofModal.url}
                alt="GCash Payment Proof"
                style={{maxWidth:'100%', borderRadius:10, border:'1px solid #e5e7eb', boxShadow:'0 2px 6px rgba(0,0,0,0.12)'}}
              />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={()=> setProofModal({ open:false, url:'' })}>Close</button>
              <a className="btn-primary" href={proofModal.url} target="_blank" rel="noreferrer">Open Original</a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
