import { menuThumbnail } from '../../services/menuThumbnail';
import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MenuItem } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';

export function OfferCards({ menuItems }: { menuItems: MenuItem[] }) {
  const { items, addToCart } = useCart();
  const { language } = useLanguage();
  const kn = language === 'kn';
  const scrollRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => {
    const row = scrollRef.current;
    if (row) row.scrollBy({ left: direction * Math.max(280, row.clientWidth * 0.8), behavior: 'smooth' });
  };
  const combos = menuItems.filter(item => item.offerType === 'COMBO' && item.available);
  const addons = menuItems.filter(item => item.offerType === 'ADDON' && item.available && items.some(line => line.menuItem.id === item.parentItemId));
  if (!combos.length && !addons.length) return null;
  return <section aria-label="Combo packs and add-on offers" className="space-y-4 min-w-0">
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-serif text-2xl font-bold text-temple-900">Combo Packs</h2>
      <div className="flex gap-2 shrink-0">
        <button type="button" aria-label="Scroll combo packs left" aria-controls="customer-offer-row" onClick={() => scroll(-1)} className="p-2 rounded-full border border-gold-300 bg-white text-temple-900 hover:bg-amber-50"><ChevronLeft className="w-5 h-5" /></button>
        <button type="button" aria-label="Scroll combo packs right" aria-controls="customer-offer-row" onClick={() => scroll(1)} className="p-2 rounded-full border border-gold-300 bg-white text-temple-900 hover:bg-amber-50"><ChevronRight className="w-5 h-5" /></button>
      </div>
    </div>
    <div id="customer-offer-row" ref={scrollRef} tabIndex={0} aria-label="Scroll left or right to browse offers" className="flex gap-4 overflow-x-auto overscroll-x-contain snap-x snap-mandatory pb-4 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-500">
      {[...combos, ...addons].map(offer => {
        const parentCount = items.filter(line => line.menuItem.id === offer.parentItemId).reduce((sum, line) => sum + line.quantity, 0);
        const quantity = items.find(line => line.menuItem.id === offer.id)?.quantity || 0;
        const atLimit = offer.offerType === 'ADDON' && quantity >= parentCount;
        // The offer description uses "quantity × dish". A plus inside a dish name is part of its recipe.
        const description = (kn && offer.descriptionKn || offer.description || '').trim();
        const dishes = description.split(/\s+\+\s+(?=\d+\s*×)/).filter(Boolean);
        return <article key={offer.id} className="min-w-0 [overflow-wrap:anywhere] w-[94%] sm:w-96 shrink-0 snap-start p-4 bg-white border border-gold-300 rounded-2xl flex flex-col gap-3">
          <div className="flex gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="text-xs font-semibold text-gold-700">{offer.offerType === 'COMBO' ? 'Combo price' : 'Add-on offer'}</span>
              <h3 className="text-base font-semibold leading-snug text-stone-900">{kn && offer.nameKn || offer.name}</h3>
            </div>
            <img src={menuThumbnail(offer.imageUrl)} alt={offer.name} loading="lazy" className="w-24 h-24 shrink-0 rounded-xl object-cover bg-stone-50" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = '/logo.webp'; e.currentTarget.style.objectFit = 'contain'; }} />
          </div>
          {dishes.length > 0 && <div className="border-t border-stone-100 pt-2">
            <p className="mb-2 text-xs font-bold text-temple-800">{kn ? 'ಒಳಗೊಂಡಿರುವ ಖಾದ್ಯಗಳು' : 'Includes'}</p>
            <ul className="space-y-2 text-sm leading-relaxed text-stone-700">
              {dishes.map((dish, index) => {
                const count = dish.match(/^(\d+)\s*×\s*/);
                return <li key={index} className="flex items-start gap-2">
                  {count && <span className="shrink-0 rounded-md bg-amber-50 px-1.5 text-xs font-bold leading-6 text-amber-900">{count[1]}×</span>}
                  <span className="min-w-0">{dish.slice(count?.[0].length ?? 0)}</span>
                </li>;
              })}
            </ul>
          </div>}
          {offer.offerType === 'ADDON' && <p className="text-xs">With {items.find(line => line.menuItem.id === offer.parentItemId)?.menuItem.name}. One per parent item.</p>}
          {(offer.offerRegularPrice || 0) > offer.price && <p className="text-sm text-green-800"><s className="text-stone-500">₹{offer.offerRegularPrice!.toFixed(2)}</s> · Save ₹{(offer.offerRegularPrice! - offer.price).toFixed(2)}</p>}
          <div className="flex flex-wrap justify-between items-center gap-2 mt-auto pt-2">
            <strong>₹{offer.price.toFixed(2)}</strong>
            <button disabled={atLimit} onClick={() => addToCart(offer)} className="min-h-11 px-4 py-2 text-sm bg-temple-700 text-white rounded-xl disabled:opacity-50">{atLimit ? 'Added' : 'Add to cart'}</button>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
