import React, { useEffect, useRef, useState } from 'react'
import { assetUrl } from '../lib/api'

export default function AddFixedBilaoModal({ open, onClose, onSave, initialData }) {
  const [form, setForm] = useState({
    name: '',
    sizes: {
      'SMALL': { minPeople: 2, maxPeople: 4, description: '', price: '' },
      'MEDIUM': { minPeople: 4, maxPeople: 6, description: '', price: '' },
      'LARGE': { minPeople: 6, maxPeople: 8, description: '', price: '' },
      'EXTRA LARGE': { minPeople: 8, maxPeople: 10, description: '', price: '' }
    }
  })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [saving, setSaving] = useState(false)
  const [errMsg, setErrMsg] = useState('')
  const fileInputRef = useRef(null)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (open) {
      setErrMsg('')
      if (initialData) {
        const sizesObj = {}
        if (initialData.sizes && Array.isArray(initialData.sizes)) {
          initialData.sizes.forEach(size => {
            sizesObj[size.size] = {
              minPeople: size.minPeople || 2,
              maxPeople: size.maxPeople || 4,
              description: size.description || '',
              price: String(size.price ?? '')
            }
          })
        }
        setForm({
          name: initialData.name || '',
          sizes: {
            'SMALL': sizesObj['SMALL'] || { minPeople: 2, maxPeople: 4, description: '', price: '' },
            'MEDIUM': sizesObj['MEDIUM'] || { minPeople: 4, maxPeople: 6, description: '', price: '' },
            'LARGE': sizesObj['LARGE'] || { minPeople: 6, maxPeople: 8, description: '', price: '' },
            'EXTRA LARGE': sizesObj['EXTRA LARGE'] || { minPeople: 8, maxPeople: 10, description: '', price: '' }
          }
        })
        setFile(null)
        setPreview(initialData.imageUrl ? assetUrl(initialData.imageUrl) : '')
        if (fileInputRef.current) fileInputRef.current.value = ''
      } else {
        setForm({
          name: '',
          sizes: {
            'SMALL': { minPeople: 2, maxPeople: 4, description: '', price: '' },
            'MEDIUM': { minPeople: 4, maxPeople: 6, description: '', price: '' },
            'LARGE': { minPeople: 6, maxPeople: 8, description: '', price: '' },
            'EXTRA LARGE': { minPeople: 8, maxPeople: 10, description: '', price: '' }
          }
        })
        setFile(null)
        setPreview('')
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    }
  }, [open, initialData])

  if (!open) return null

    const updatePeopleCount = (size, field, delta) => {
    setForm(prev => {
      const current = prev.sizes[size]
      const newValue = Math.max(1, current[field] + delta)
      
      // Ensure minPeople <= maxPeople
      if (field === 'minPeople' && newValue > current.maxPeople) {
        return prev // Don't update if it would exceed max
      }
      if (field === 'maxPeople' && newValue < current.minPeople) {
        return prev // Don't update if it would be less than min
      }
      
      return {
        ...prev,
        sizes: {
          ...prev.sizes,
          [size]: {
            ...prev.sizes[size],
            [field]: newValue
          }
        }
      }
    })
  }

  const updateSizeField = (size, field, value) => {
    setForm(prev => ({
      ...prev,
      sizes: {
        ...prev.sizes,
        [size]: {
          ...prev.sizes[size],
          [field]: value
        }
      }
    }))
  }

  const submit = async (e) => {
    e.preventDefault()
    setErrMsg('')
    if (submittingRef.current) return
    
    if (!form.name.trim()) {
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Name required', body: 'Please enter a name.', type: 'warning' })
      return
    }

    // Validate all prices
    const sizeOrder = ['SMALL', 'MEDIUM', 'LARGE', 'EXTRA LARGE']
    for (const size of sizeOrder) {
      const priceNum = Number(form.sizes[size].price)
      if (Number.isNaN(priceNum) || priceNum <= 0) {
        if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Invalid price', body: `${size} price must be greater than 0.`, type: 'warning' })
        return
      }
    }

    if (file && file.size > 2 * 1024 * 1024) {
      setErrMsg('Image is too large. Max 2MB.')
      return
    }

    setSaving(true)
    submittingRef.current = true
    try {
      const fd = new FormData()
      fd.append('name', form.name.trim())
      
      sizeOrder.forEach(size => {
        fd.append(`${size}_minPeople`, form.sizes[size].minPeople)
        fd.append(`${size}_maxPeople`, form.sizes[size].maxPeople)
        fd.append(`${size}_description`, form.sizes[size].description || '')
        fd.append(`${size}_price`, Number(form.sizes[size].price))
      })
      
      if (file) fd.append('image', file)
      
      await onSave(fd, { mode: initialData ? 'edit' : 'create', id: initialData?._id })
        setForm({
          name: '',
          sizes: {
            'SMALL': { minPeople: 2, maxPeople: 4, description: '', price: '' },
            'MEDIUM': { minPeople: 4, maxPeople: 6, description: '', price: '' },
            'LARGE': { minPeople: 6, maxPeople: 8, description: '', price: '' },
            'EXTRA LARGE': { minPeople: 8, maxPeople: 10, description: '', price: '' }
          }
        })
      setFile(null)
      setPreview('')
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (err) {
      const msg = err?.message || 'Failed to save item'
      setErrMsg(msg)
      if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Save failed', body: msg, type: /exists|duplicate/i.test(String(msg)) ? 'warning' : 'danger' })
    } finally {
      setSaving(false)
      submittingRef.current = false
    }
  }

  const sizeOrder = ['SMALL', 'MEDIUM', 'LARGE', 'EXTRA LARGE']

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (!saving && e.target.classList.contains('modal-overlay')) onClose() }}>
      <div className="modal modal-centered modal-lg modal-brand" role="dialog" aria-modal="true">
        <div className="modal-header brand">
          <div className="modal-title">{initialData ? 'Edit Bilao' : 'Add Bilao'}</div>
          <button className="modal-close" onClick={() => !saving && onClose()} aria-label="Close">×</button>
        </div>
        <form className="modal-body" onSubmit={submit}>
          <div className="form-row">
            <label style={{ fontSize: 12, fontWeight: 600 }}>Name:</label>
            <input 
              value={form.name} 
              onChange={e => setForm({ ...form, name: e.target.value })} 
              required 
              placeholder="Enter bilao name"
            />
          </div>

          {sizeOrder.map(size => (
            <div key={size} style={{ marginTop: 20, padding: 16, background: '#f9fafb', borderRadius: 8, border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: '#1f2937' }}>{size}</div>
              
              <div className="form-row" style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Desc: Good for</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {/* Min People */}
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minWidth: 32, height: 32, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => updatePeopleCount(size, 'minPeople', -1)}
                    disabled={form.sizes[size].minPeople <= 1}
                  >
                    <i className="bi bi-dash"></i>
                  </button>
                  <span style={{ minWidth: 40, textAlign: 'center', fontWeight: 600 }}>{form.sizes[size].minPeople}</span>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minWidth: 32, height: 32, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => updatePeopleCount(size, 'minPeople', 1)}
                    disabled={form.sizes[size].minPeople >= form.sizes[size].maxPeople}
                  >
                    <i className="bi bi-plus"></i>
                  </button>
                  <span style={{ marginLeft: 4, marginRight: 4 }}>+ to</span>
                  {/* Max People */}
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minWidth: 32, height: 32, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => updatePeopleCount(size, 'maxPeople', -1)}
                    disabled={form.sizes[size].maxPeople <= form.sizes[size].minPeople}
                  >
                    <i className="bi bi-dash"></i>
                  </button>
                  <span style={{ minWidth: 40, textAlign: 'center', fontWeight: 600 }}>{form.sizes[size].maxPeople}</span>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minWidth: 32, height: 32, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => updatePeopleCount(size, 'maxPeople', 1)}
                  >
                    <i className="bi bi-plus"></i>
                  </button>
                  <span style={{ marginLeft: 8 }}>people</span>
                </div>
              </div>
              <div className="form-row" style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Additional Description:</label>
                <input
                  type="text"
                  value={form.sizes[size].description}
                  onChange={e => updateSizeField(size, 'description', e.target.value)}
                  placeholder="e.g., perfect for small gatherings"
                  style={{ flex: 1 }}
                />
              </div>

              <div className="form-row">
                <label style={{ fontSize: 12, fontWeight: 600 }}>Price:</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.sizes[size].price}
                  onChange={e => updateSizeField(size, 'price', e.target.value)}
                  required
                  placeholder="0.00"
                />
              </div>
            </div>
          ))}

          <div className="form-row" style={{ gap: 6, marginTop: 20 }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Image:</label>
            <div
              className={`upload-dropzone ${preview ? 'has-image' : ''}`}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('dragover') }}
              onDragLeave={(e) => { e.preventDefault(); e.currentTarget.classList.remove('dragover') }}
              onDrop={(e) => {
                e.preventDefault()
                e.currentTarget.classList.remove('dragover')
                const f = e.dataTransfer?.files?.[0]
                if (!f) return
                setFile(f)
                setPreview(URL.createObjectURL(f))
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              title="Click or drag an image here"
            >
              {preview ? (
                <img src={preview} alt="preview" />
              ) : (
                <div className="dz-hint">
                  <span className="icon">📷</span>
                  Click to choose or drag image here
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={e => {
                const f = e.target.files && e.target.files[0]
                setFile(f || null)
                if (f) {
                  const url = URL.createObjectURL(f)
                  setPreview(url)
                } else setPreview('')
              }}
            />
            {preview && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setFile(null)
                    setPreview('')
                    if (fileInputRef.current) fileInputRef.current.value = ''
                  }}
                >
                  Remove
                </button>
              </div>
            )}
            <small style={{ fontSize: 11, color: '#555' }}>Max 2MB. JPG/PNG.</small>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Item'}
            </button>
          </div>
          {errMsg && <div className="error-text" role="alert" style={{ marginTop: -4 }}>{errMsg}</div>}
        </form>
      </div>
    </div>
  )
}

