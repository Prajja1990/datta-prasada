import type { Order, PermissionKey } from '../../types';

export function kitchenAction(order: Pick<Order, 'paymentStatus' | 'paymentMethod' | 'orderStatus'>, can: (permission: PermissionKey) => boolean) {
  if (order.paymentStatus !== 'PAID') {
    if (order.paymentStatus !== 'PENDING') return { label: 'Check payment at counter' };
    if (order.paymentMethod !== 'CASH') return { label: 'Awaiting online payment' };
    return can('payments.verify') && order.orderStatus === 'PLACED'
      ? { label: 'Collect cash', next: 'PAID' as const }
      : { label: 'Awaiting cash at counter' };
  }
  const awaitingKitchen = order.orderStatus === 'PLACED' && order.paymentMethod === 'CASH';
  switch (awaitingKitchen ? 'ACCEPTED' : order.orderStatus) {
    case 'PLACED': return can('orders.accept') ? { label: 'Accept order', next: 'ACCEPTED' as const } : { label: 'Awaiting acceptance' };
    case 'ACCEPTED': return can('orders.prepare') ? { label: 'Start cooking', next: 'PREPARING' as const } : { label: 'Awaiting kitchen' };
    case 'PREPARING': return can('orders.mark_ready') ? { label: 'Mark ready', next: 'READY' as const } : { label: 'Cooking in progress' };
    case 'READY': return can('orders.complete') ? { label: 'Confirm pickup', next: 'COMPLETED' as const } : { label: 'Awaiting pickup' };
    default: return { label: 'Closed' };
  }
}
