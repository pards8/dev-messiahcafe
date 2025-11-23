// Deprecated: This file has been superseded by DeliveryRider.jsx.
// It remains only to avoid confusion in imports. The /delivery route now renders DeliveryRider.
export default function Deliveries(){
  if (process.env.NODE_ENV !== 'production') {
    console.warn('[Deliveries.jsx] Deprecated. Use DeliveryRider.jsx via /delivery route.')
  }
  return null
}
