import React from 'react'
import { assetUrl } from '../lib/api'

export default function MenuCard({ item, onToggleAvailability, onEdit, onDelete }) {
  const unavailable = item.availability === false
  const displayCategory = item.category === 'Snack' ? 'Snacks' : (item.category === 'Sandwiches' ? 'Sandwich' : (item.category || 'Unknown Category'))
  return (
    <div className="menu-card">
      {item.imageUrl ? (
        <img src={assetUrl(item.imageUrl)} alt={item.name} className={`thumb ${unavailable ? 'dimmed' : ''}`} />
      ) : (
        <div className={`thumb ${unavailable ? 'dimmed' : ''}`} style={{display:'grid',placeItems:'center',background:'#f3f4f6',color:'#9ca3af'}}>
          <i className="bi bi-image" style={{fontSize:'28px'}}></i>
        </div>
      )}
      <div className="body">
        <div className="meta">
          <span className={`badge ${unavailable ? 'danger' : 'success'}`}>
            <i className={`bi ${unavailable ? 'bi-slash-circle' : 'bi-check-circle'}`}></i>
            {unavailable ? 'Not Available' : 'Available'}
          </span>
          <span className="badge neutral">{displayCategory}</span>
        </div>
        <div className={`title ${unavailable ? 'dimmed' : ''}`}>{item.name}</div>
        {item.description && (
          <div className={`desc ${unavailable ? 'dimmed' : ''}`}>{item.description}</div>
        )}
        <div className="meta">
          <div className={`price ${unavailable ? 'dimmed' : ''}`}>₱{Number(item.price).toFixed(2)}</div>
          <span className="tag">{item.prepTime ? `${item.prepTime} min prep` : '5 min prep'}</span>
        </div>
      </div>
      <div className="actions">
        <button className="icon-btn success" title="Toggle availability" onClick={() => onToggleAvailability?.(item)}>
          <i className="bi bi-eye"></i>
        </button>
        <button className="icon-btn primary" title="Edit" onClick={() => onEdit?.(item)}>
          <i className="bi bi-pencil"></i>
        </button>
        <button className="icon-btn danger" title="Delete" onClick={() => onDelete?.(item)}>
          <i className="bi bi-trash"></i>
        </button>
      </div>
    </div>
  )
}
