import type { Order } from '../types';

export function canCollectCash(order: Pick<Order, 'paymentMethod' | 'paymentStatus' | 'orderStatus'>) {
  return order.orderStatus !== 'CANCELLED' && order.paymentMethod === 'CASH' && order.paymentStatus === 'PENDING';
}
