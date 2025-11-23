import React, { useEffect, useState } from 'react'
import { api, assetUrl } from '../../lib/api'
import './confirmed-deliveries.css'

export default function ConfirmedDeliveries(){
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState(null)

  useEffect(()=>{ fetchList() }, [])

  const fetchList = async ()=>{
    try{
      setLoading(true)
      const res = await api('/deliveries/history', { auth: true })
      setList(Array.isArray(res) ? res : [])
    }catch(e){
      console.error(e)
      window.__APP_TOAST && window.__APP_TOAST({ title: 'Error', body: e.message || 'Failed to load', type: 'danger' })
    }finally{ setLoading(false) }
  }

  return (
    <div className="admin-page container-fluid py-3 confirmed-deliveries">
      <div className="card shadow-sm">
        <div className="card-body">
          <div className="d-flex align-items-start justify-content-between mb-3">
            <div>
              <h3 className="card-title mb-0">Confirmed Deliveries</h3>
              <div className="text-muted small">Shows deliveries confirmed by riders with proof images.</div>
            </div>
            <div>
              <button className="btn btn-outline-secondary btn-sm" onClick={() => fetchList()} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</button>
            </div>
          </div>

          <div style={{ marginTop: 0 }}>
        {loading && <div className="muted">Loading…</div>}
          {!loading && (!list || list.length === 0) && <div className="text-center py-4 text-muted">No confirmed deliveries yet.</div>}

          {!loading && list && list.length > 0 && (
            <div className="table-responsive">
              <table className="table table-hover table-sm align-middle w-100">
                <thead className="table-light">
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Rider</th>
                    <th>Delivered</th>
                    <th>Proof</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map(item => {
                    // Handle Cloudinary URLs (full URLs) or legacy /uploads/ paths
                    // Ignore backend proofUrl if it contains localhost (won't work on other devices)
                    const backendUrl = item.proofUrl && !item.proofUrl.includes('localhost') ? item.proofUrl : null
                    const proofUrl = item.proofImage 
                      ? (item.proofImage.startsWith('http://') || item.proofImage.startsWith('https://'))
                        ? item.proofImage 
                        : assetUrl(`/uploads/${item.proofImage}`)
                      : backendUrl
                    const status = (item.status || 'Delivered').toLowerCase()
                    const trClass = `status-${status}`
                    return (
                      <tr key={item._id} className={trClass}>
                        <td>
                          <div className="d-flex align-items-center">
                            <span className="badge-order me-3">#{item.orderId}</span>
                            <div>
                              <div className="fw-semibold">Delivery</div>
                              <div className="small text-muted">{item.paymentMethod === 'gcash' ? 'GCash' : 'COD'}</div>
                            </div>
                          </div>
                        </td>
                        <td><div className="fw-semibold">{item.customerName}</div></td>
                        <td><div className="fw-semibold">{item.riderName || item.riderId || 'Unknown'}</div></td>
                        <td><div className="small text-muted">{item.deliveryDate ? new Date(item.deliveryDate).toLocaleString() : ''}</div></td>
                        <td>
                          <div className="d-flex gap-2 align-items-center">
                            {proofUrl ? (
                              <>
                                <button className="btn-view-proof" onClick={()=> setPreview(item)}>View Proof</button>

                              </>
                            ) : (
                              <span className="text-muted small">No proof</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      </div>

      {preview && (
        <div className="modal-overlay" onClick={()=> setPreview(null)}>
          <div className="modal-centered" onClick={e=>e.stopPropagation()} style={{ maxWidth: 600, width: '90%' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Proof — Order {preview.orderId}</h3>
              <button className="btn btn-sm" onClick={()=> setPreview(null)}>×</button>
            </div>
            <div className="modal-body" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <img 
                    src={preview.proofImage 
                      ? (preview.proofImage.startsWith('http://') || preview.proofImage.startsWith('https://'))
                        ? preview.proofImage
                        : assetUrl(`/uploads/${preview.proofImage}`)
                      : (preview.proofUrl && !preview.proofUrl.includes('localhost') ? preview.proofUrl : '')} 
                    alt={`proof-${preview.orderId}`} 
                    style={{ 
                      maxWidth: '100%', 
                      maxHeight: '400px', 
                      width: 'auto',
                      height: 'auto',
                      borderRadius: 8,
                      objectFit: 'contain'
                    }} 
                  />
                </div>
                <div style={{ display: 'grid', gap: 8, fontSize: '0.9rem' }}>
                  <div><strong>Order:</strong> {preview.orderId}</div>
                  <div><strong>Rider:</strong> {preview.riderName || preview.riderId || 'Unknown'}</div>
                  <div><strong>Customer:</strong> {preview.customerName}</div>
                  <div><strong>Address:</strong> <div style={{ fontSize: '0.85rem', marginTop: 2 }}>{preview.address}</div></div>
                  <div><strong>Delivered:</strong> {preview.deliveryDate ? new Date(preview.deliveryDate).toLocaleString() : ''}</div>
                  {preview.notes && <div><strong>Notes:</strong><div style={{ fontSize: '0.85rem', marginTop: 2 }}>{preview.notes}</div></div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
