import { ShoppingBag, Utensils } from 'lucide-react';
import type { Order } from '../../types';

export function OrderTypeBadge({ order }: { order: Pick<Order, 'orderType' | 'tableNumber'> }) {
  const takeaway = order.orderType === 'TAKEAWAY';
  const table = order.tableNumber?.trim();
  const Icon = takeaway ? ShoppingBag : Utensils;
  const label = takeaway ? 'Takeaway' : table && table.toLowerCase() !== 'self' ? 'Dine-in · Table ' + table : 'Dine-in · Self';
  const color = takeaway ? 'bg-violet-700' : 'bg-teal-800';

  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold text-white ${color}`}>
      <Icon size={16} strokeWidth={2.3} className="shrink-0" aria-hidden="true" />
      <span className="[overflow-wrap:anywhere]">{label}</span>
    </span>
  );
}
