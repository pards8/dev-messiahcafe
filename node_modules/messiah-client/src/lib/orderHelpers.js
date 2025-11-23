export function getOrderCode(orderOrId){
  if (!orderOrId) return '';
  // If a plain string/id is provided, return MC-<last6>
  if (typeof orderOrId === 'string'){
    const id = orderOrId || '';
    try { return `MC-${String(id).slice(-6)}` } catch { return `MC-${String(id).slice(-6)}` }
  }
  // Otherwise expect an order-like object
  const order = orderOrId || {};
  if (typeof order.orderId === 'string' && order.orderId.trim()) return order.orderId;
  const id = order._id || order.id || '';
  try { return `MC-${String(id).slice(-6)}` } catch { return `MC-${String(id).slice(-6)}` }
}
