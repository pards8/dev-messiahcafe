import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props){
    super(props)
    this.state = { error: null, info: null }
  }
  static getDerivedStateFromError(error){
    return { error }
  }
  componentDidCatch(error, info){
    this.setState({ error, info })
    // Log to console so devtools shows stack
    try { console.error('[App ErrorBoundary]', error, info) } catch {}
  }
  render(){
    const { error, info } = this.state
    if (!error) return this.props.children
    return (
      <div style={{ padding: 16, fontFamily: 'system-ui, Arial, sans-serif' }}>
        <h2>Something went wrong</h2>
        <p style={{ color: '#b91c1c' }}>{String(error?.message || error)}</p>
        {info?.componentStack && (
          <pre style={{ whiteSpace:'pre-wrap', background:'#f8fafc', padding:12, borderRadius:6, border:'1px solid #e5e7eb' }}>
            {info.componentStack}
          </pre>
        )}
        <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
          <button onClick={()=> window.location.reload()} style={{ padding:'8px 12px' }}>Reload</button>
          <button onClick={()=> { try { localStorage.clear() } catch {}; window.location.reload() }} style={{ padding:'8px 12px' }}>Clear storage & Reload</button>
        </div>
      </div>
    )
  }
}
