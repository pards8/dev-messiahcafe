import React from 'react'

// Vertical order status timeline matching the provided style
// Props:
// - status: current status string ('Pending','Preparing','Ready','Out for Delivery','Delivered')
// - orderType: 'Delivery' | 'Pickup' (affects labels for the Ready step)
// - className: optional extra class
export default function OrderStatusTimeline({ status, orderType, className = '' }) {
  const flow = ['Pending','Preparing','Ready','Out for Delivery','Delivered']
  const idx = Math.max(0, flow.indexOf(status))

  const steps = [
    {
      key: 'Pending',
      label: 'Order Placed',
      sub: 'We have received your order.',
      icon: 'bi-receipt'
    },
    {
      key: 'Preparing',
      label: 'Order Processed',
      sub: 'We are preparing your order.',
      icon: 'bi-gear'
    },
    {
      key: 'Ready',
      label: orderType === 'Pickup' ? 'Ready to Pickup' : 'Ready to Deliver',
      sub: orderType === 'Pickup' ? 'Your order is ready for pickup.' : 'Your order is ready to deliver.',
      icon: orderType === 'Pickup' ? 'bi-gift' : 'bi-bag-check'
    },
    {
      key: 'Out for Delivery',
      label: 'For delivery',
      sub: 'Your order is on the way.',
      icon: 'bi-truck'
    },
    {
      key: 'Delivered',
      label: orderType === 'Pickup' ? 'Completed' : 'Delivered',
      sub: orderType === 'Pickup' ? 'Order picked up.' : 'Order delivered.',
      icon: 'bi-check2-circle'
    }
  ]

  return (
    <div className={`order-timeline ${className}`}>
      <div className="ot-line" />
      <div className="ot-steps">
        {steps.map((s, i) => {
          const state = i < idx ? 'done' : (i === idx ? 'active' : 'todo')
          return (
            <div className={`ot-item ${state}`} key={s.key}>
              <div className="ot-dot" />
              <div className="ot-content">
                <div className="ot-title-row">
                  <i className={`bi ${s.icon} ot-icon`} aria-hidden="true"></i>
                  <div className="ot-title">{s.label}</div>
                </div>
                <div className="ot-sub">{s.sub}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
