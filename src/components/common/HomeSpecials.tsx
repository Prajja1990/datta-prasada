import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { MenuItem } from '../../types';

export function HomeSpecials({ items, language, copy, addToCart }: {
  items: MenuItem[];
  language: string;
  copy: (key: string) => string;
  addToCart: (item: MenuItem) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [hovering, setHovering] = useState(false);
  const [touching, setTouching] = useState(false);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    const element = rail.current;
    if (!element || items.length < 2 || hovering || touching || focused) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = window.setInterval(() => {
      const bounds = element.getBoundingClientRect();
      if (document.hidden || reducedMotion.matches || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
      const width = element.clientWidth;
      if (!width) return;
      const current = Math.round(element.scrollLeft / width);
      element.scrollTo({ left: (current + 1) * width, behavior: 'smooth' });
    }, 4000);
    const normalizeLoop = () => {
      const width = element.clientWidth;
      if (width && element.scrollLeft >= items.length * width - 1) {
        element.scrollTo({ left: element.scrollLeft - items.length * width, behavior: 'instant' });
      }
    };
    element.addEventListener('scrollend', normalizeLoop);
    return () => {
      window.clearInterval(timer);
      element.removeEventListener('scrollend', normalizeLoop);
      // Stop an in-progress transition when the customer interacts.
      element.scrollTo({ left: element.scrollLeft, behavior: 'instant' });
    };
  }, [items.length, hovering, touching, focused]);
  if (!items.length) return null;
  return (
    <section aria-label={copy('home_todaysSpecial')} aria-roledescription="carousel" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-gradient-to-r from-amber-500 via-gold-500 to-amber-600 rounded-2xl p-1 shadow-gold"
        onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}
        onTouchStart={() => setTouching(true)} onTouchEnd={() => setTouching(false)} onTouchCancel={() => setTouching(false)}
        onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
        <div ref={rail} onScroll={event => {
          const element = event.currentTarget;
          if (element.clientWidth && items.length) setActiveIndex(Math.round(element.scrollLeft / element.clientWidth) % items.length);
        }} className="flex overflow-x-auto rounded-t-xl bg-cream-50" style={{ scrollbarWidth: 'none', touchAction: 'pan-y' }}>
          {(items.length > 1 ? [...items, ...items] : items).map((item, index) => <div key={`${item.id}-${index}`} aria-hidden={index >= items.length ? true : undefined} className="w-full min-w-full shrink-0" role="group" aria-label={language === 'kn' ? item.nameKn || item.name : item.name}>
            <div className="h-full px-6 pt-6 pb-2 sm:px-8 sm:pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-md border-2 border-gold-400">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <div className="inline-block px-2.5 py-0.5 rounded-full bg-gold-100 text-gold-900 text-[10px] font-black uppercase tracking-wider mb-1">
                    {copy('home_todaysSpecial')}
                  </div>
                  <h3 className="font-serif font-bold text-xl sm:text-2xl text-stone-900">
                    {language === 'kn' ? item.nameKn : item.name}
                  </h3>
                  <p className="text-stone-600 text-sm max-w-lg mt-0.5 line-clamp-1">
                    {language === 'kn' ? item.descriptionKn : item.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 w-full md:w-auto justify-between md:justify-end">
                <div className="text-right">
                  <span className="text-xs text-stone-500 block">{copy('special_price_label')}</span>
                  <span className="font-serif font-black text-2xl text-temple-800">
                    ₹{item.price}
                  </span>
                </div>
                <button
                  tabIndex={index >= items.length ? -1 : undefined}
                  onClick={() => addToCart(item)}
                  className="px-6 py-3 bg-temple-700 hover:bg-temple-800 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm transition active:scale-95"
                >
                  <Plus className="w-4 h-4 text-gold-400" />
                  <span>{copy('menu_addToCart')}</span>
                </button>
              </div>
            </div>
          </div>)}
        </div>
        <div role="group" aria-label="Choose a special item" className="flex flex-wrap items-center justify-center gap-1 bg-cream-50 rounded-b-xl pb-2">
          {items.map((item, index) => <button
            key={item.id}
            type="button"
            aria-label={`Show special ${index + 1} of ${items.length}: ${language === 'kn' ? item.nameKn || item.name : item.name}`}
            aria-current={activeIndex === index ? 'true' : undefined}
            onClick={() => {
              const element = rail.current;
              element?.scrollTo({ left: index * element.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            }}
            className="flex items-center justify-center w-8 h-8 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-600"
          ><span aria-hidden="true" className={`block h-2 rounded-full transition-all ${activeIndex === index ? 'w-5 bg-gold-600' : 'w-2 bg-stone-300'}`} /></button>)}
        </div>
      </div>
    </section>
  );
}


