import type { CartItem } from '../types';

export function packingLines(items: CartItem[], rates: { id: string; parcel_charge: number; packaging_type: string }[]) {
  const byId = new Map(rates.map(rate => [rate.id, rate]));
  return items.map(({ menuItem, quantity }) => {
    const rate = byId.get(menuItem.id);
    if (!rate || rate.parcel_charge == null || !Number.isFinite(Number(rate.parcel_charge)) || rate.parcel_charge < 0)
      throw new Error('Missing packaging rate');
    const unit = Math.round(Number(rate.parcel_charge) * 100);
    return { id: menuItem.id, name: menuItem.name, type: rate.packaging_type, quantity, unit, amount: unit * quantity };
  });
}
