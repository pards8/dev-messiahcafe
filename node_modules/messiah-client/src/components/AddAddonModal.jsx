import React, { useEffect, useMemo, useRef, useState } from 'react'

export default function AddAddonModal({ open, onClose, onSave, initialData, existingItems = [] }) {
  const [form, setForm] = useState({ name: '', price: '', active: true })
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState({ name: false, price: false })

  const modalRef = useRef(null)
  const nameInputRef = useRef(null)
  const previouslyFocusedEl = useRef(null)

  useEffect(() => {
    if (open) {
      if (initialData) {
        setForm({
          name: initialData.name || '',
          price: initialData.price ?? '',
          active: initialData.active !== false,
        })
      } else {
        setForm({ name: '', price: '', active: true })
      }
    }
  }, [open, initialData])

  const errors = useMemo(() => {
    const errs = {}
    const trimmed = (form.name || '').trim()
    if (!trimmed) errs.name = 'Name is required'
    const priceNum = form.price === '' ? 0 : Number(form.price)
    if (Number.isNaN(priceNum) || priceNum < 0) errs.price = 'Price must be a non-negative number'
    // duplicate check (case-insensitive), excluding current when editing
    const lc = trimmed.toLowerCase()
    const currentName = (initialData?.name || '').trim().toLowerCase()
    if (trimmed && lc !== currentName) {
      const exists = existingItems.some(it => (it?.name || '').trim().toLowerCase() === lc)
      if (exists) errs.name = 'Name already exists in this category'
    }
    return errs
  }, [form.name, form.price, existingItems, initialData])

  // Focus management and trap
  useEffect(() => {
    if (open) {
      previouslyFocusedEl.current = document.activeElement
      setTimeout(() => { nameInputRef.current?.focus() }, 0)
    }
    return () => {
      // restore focus on close
      if (!open && previouslyFocusedEl.current && typeof previouslyFocusedEl.current.focus === 'function') {
        previouslyFocusedEl.current.focus()
      }
    }
  }, [open])

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key === 'Tab') {
      const focusables = modalRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (!focusables || focusables.length === 0) return
      const list = Array.from(focusables).filter(el => !el.hasAttribute('disabled'))
      const first = list[0]
      const last = list[list.length - 1]
      const current = document.activeElement
      if (e.shiftKey) {
        if (current === first || !modalRef.current?.contains(current)) {
          last.focus(); e.preventDefault()
        }
      } else {
        if (current === last) { first.focus(); e.preventDefault() }
      }
    }
  }

  if (!open) return null

  const submit = async (e) => {
    e.preventDefault()
    const name = form.name.trim()
    const priceNum = form.price === '' ? 0 : Number(form.price)
    if (Object.keys(errors).length) {
      setTouched({ name: true, price: true })
      return
    }
    setSaving(true)
    try {
      await onSave({ name, price: priceNum, active: !!form.active })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onMouseDown={(e)=>{ if(e.target.classList.contains('modal-overlay')) onClose() }}>
      <div className="modal modal-centered modal-sm modal-brand addon-modal" role="dialog" aria-modal="true" ref={modalRef} onKeyDown={handleKeyDown} aria-labelledby="addon-modal-title">
        <div className="modal-header brand">
          <div className="modal-title" id="addon-modal-title">{initialData ? 'Edit Add-on' : 'Add Add-on'}</div>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <form className="modal-body addon-body" onSubmit={submit}>
          {/* Name Field */}
          <div className="form-row">
            <label htmlFor="addon-name">Name</label>
            <input
              id="addon-name"
              ref={nameInputRef}
              placeholder="Enter add-on name"
              value={form.name}
              onChange={(e)=>setForm(f=>({...f, name: e.target.value }))}
              onBlur={()=>setTouched(t=>({...t, name:true}))}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'addon-name-error' : undefined}
              className={touched.name && errors.name ? 'input-invalid' : ''}
              required
            />
            {touched.name && errors.name && (
              <small id="addon-name-error" className="error-text">{errors.name}</small>
            )}
          </div>

          {/* Price and Availability Fields */}
          <div className="form-row inline">
            <div className="form-row">
              <label htmlFor="addon-price">Price (₱)</label>
              <input
                id="addon-price"
                type="number"
                min="0"
                step="1"
                placeholder="0.00"
                value={form.price}
                onChange={(e)=>setForm(f=>({...f, price: e.target.value }))}
                onBlur={()=>setTouched(t=>({...t, price:true}))}
                aria-invalid={!!errors.price}
                aria-describedby={errors.price ? 'addon-price-error' : undefined}
                className={touched.price && errors.price ? 'input-invalid' : ''}
              />
              {touched.price && errors.price && (
                <small id="addon-price-error" className="error-text">{errors.price}</small>
              )}
            </div>
            <div className="form-availability">
              <label>Availability</label>
              <label className="checkbox-label">
                <input 
                  type="checkbox" 
                  checked={!!form.active} 
                  onChange={(e)=>setForm(f=>({...f, active: e.target.checked}))} 
                  aria-label="Available"
                />
                <span className="checkbox-text">{form.active ? 'Available' : 'Not Available'}</span>
              </label>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="modal-actions addon-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving || Object.keys(errors).length > 0}>
              {saving ? 'Saving...' : (initialData ? 'Save Changes' : 'Add Add-on')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
