import { MenuItem } from '../../types';
import { useCart } from '../../context/CartContext';

export function OfferCards({ menuItems }: { menuItems: MenuItem[] }) {
  const { items, addToCart } = useCart();
  const combos = menuItems.filter(item => item.offerType === 'COMBO' && item.available);
  const addons = menuItems.filter(item => item.offerType === 'ADDON' && item.available && items.some(line => line.menuItem.id === item.parentItemId));
  if (!combos.length && !addons.length) return null;
  return <section className="space-y-4">
    <h2 className="font-serif text-2xl font-bold text-temple-900">Combos &amp; Add-on Offers</h2>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[...combos, ...addons].map(offer => {
        const parentCount = items.filter(line => line.menuItem.id === offer.parentItemId).reduce((sum, line) => sum + line.quantity, 0);
        const quantity = items.find(line => line.menuItem.id === offer.id)?.quantity || 0;
        const atLimit = offer.offerType === 'ADDON' && quantity >= parentCount;
        return <article key={offer.id} className="p-5 bg-white border border-gold-300 rounded-2xl space-y-3">
          <img src={offer.imageUrl || '/logo.jpg'} alt={offer.name} loading="lazy" className="w-full h-40 rounded-xl object-cover" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = '/logo.jpg'; e.currentTarget.style.objectFit = 'contain'; }} />
          <span className="text-xs font-bold text-gold-700">{offer.offerType === 'COMBO' ? 'Combo price' : 'Add-on offer'}</span>
          <h3 className="font-bold text-lg">{offer.name}</h3>
          <p className="text-sm text-stone-600">{offer.description}</p>
          {offer.offerType === 'ADDON' && <p className="text-xs">With {items.find(line => line.menuItem.id === offer.parentItemId)?.menuItem.name}. One per parent item.</p>}
          {(offer.offerRegularPrice || 0) > offer.price && <p className="text-sm text-green-800"><s className="text-stone-500">₹{offer.offerRegularPrice!.toFixed(2)}</s> · Save ₹{(offer.offerRegularPrice! - offer.price).toFixed(2)}</p>}
          <div className="flex justify-between items-center">
            <strong>₹{offer.price.toFixed(2)}</strong>
            <button disabled={atLimit} onClick={() => addToCart(offer)} className="px-4 py-2 bg-temple-700 text-white rounded-xl disabled:opacity-50">{atLimit ? 'Added' : 'Add to cart'}</button>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
