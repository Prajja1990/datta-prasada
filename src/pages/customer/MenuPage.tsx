import { MenuFrame } from '../../components/common/MenuFrame';
import { menuThumbnail } from '../../services/menuThumbnail';
import { catalogLabels, MenuCatalog } from '../../services/menuCatalog';
import { OverallCustomerRating } from '../../components/common/OverallCustomerRating';
import { OfferCards } from '../../components/common/OfferCards';
import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { loadHomeMenu } from '../../services/restaurantDatabase';
import { MenuItem, Category } from '../../types';
import { 
  Search, 
  Plus, 
  Minus, 
  Clock, 
  ShoppingBag, 
  Sparkles, 
  SlidersHorizontal,
  ArrowRight
} from 'lucide-react';

export const MenuPage: React.FC = () => {
  const { language, t } = useLanguage();
  const { items: cartItems, addToCart, updateQuantity, itemCount, totalAmount } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(searchParams.get('category') || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatalog, setSelectedCatalog] = useState<MenuCatalog | 'all'>('all');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const data = await loadHomeMenu();
        if (active) {
          setCategories(data.categories);
          setMenuItems(data.menuItems.filter(item => data.categories.some(category => category.id === item.categoryId)));
          setError(null);
        }
      } catch (e: any) { if (active) setError(e.message || 'Unable to load menu.'); }
      finally { if (active) setLoading(false); }
    };
    const onFocus = () => void loadData();
    window.addEventListener('focus', onFocus);
    void loadData();
    const timer = window.setInterval(() => { if (!document.hidden) void loadData(); }, 120000);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, []);

  useEffect(() => {
    if (selectedCatalog !== 'all' && !menuItems.some(item => !item.offerType && item.catalogType === selectedCatalog)) setSelectedCatalog('all');
  }, [menuItems, selectedCatalog]);

  // Update URL param when category changes
  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    if (catId === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', catId);
    }
    setSearchParams(searchParams);
  };

  // Filter items
  const filteredItems = menuItems.filter(item => {
    if (item.offerType) return false;
    const matchesCategory = selectedCategory === 'all' || item.categoryId === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || (
      item.name.toLowerCase().includes(q) ||
      item.nameKn.includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.descriptionKn.includes(q)
    );
    return matchesCategory && matchesSearch && (selectedCatalog === 'all' || (item.catalogType || 'ALWAYS') === selectedCatalog);
  });

  const getItemQuantity = (id: string) => {
    const found = cartItems.find(ci => ci.menuItem.id === id);
    return found ? found.quantity : 0;
  };

  return (
    <MenuFrame copy={t.menu} rating={<OverallCustomerRating language={language} />}
      search={
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.menu.searchPlaceholder}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gold-300 bg-white text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 transition shadow-xs"
          />
        </div>
      }
    >
      {loading && (
        <div role="status" className="min-h-screen space-y-6">
          <p className="font-semibold text-temple-900">{language === 'kn' ? 'ಮೆನು ಲೋಡ್ ಆಗುತ್ತಿದೆ…' : 'Loading menu…'}</p>
          <div aria-hidden="true" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2, 3, 4, 5].map(key => (
              <div key={key} className="h-44 rounded-2xl border border-stone-100 bg-white p-5 flex gap-4">
                <div className="flex-1 space-y-4">
                  <div className="h-4 w-3/4 rounded bg-stone-100" />
                  <div className="h-3 rounded bg-stone-100" />
                  <div className="h-3 w-1/2 rounded bg-stone-100" />
                </div>
                <div className="h-24 w-28 rounded-xl bg-stone-100" />
              </div>
            ))}
          </div>
        </div>
      )}
      {error && <p role="alert" className="p-4 bg-red-50 text-red-700 rounded-xl">{error}</p>}
      {!loading && <>
      {!error && (menuItems.length === 0 ? (
        <div role="status" className="rounded-2xl border border-stone-200 bg-white p-6 text-center space-y-3">
          <p className="font-semibold">{language === 'kn' ? 'ಈಗ ಯಾವುದೇ ಖಾದ್ಯ ಲಭ್ಯವಿಲ್ಲ' : 'No dishes available right now'}</p>
          <a href="#service-hours" className="inline-block underline text-temple-700">{language === 'kn' ? 'ಸೇವಾ ಸಮಯ ನೋಡಿ' : 'View service timings'}</a>
        </div>
      ) : <>
      <OfferCards menuItems={menuItems} />
      <section aria-label="Available menu catalogs" className="space-y-2">
        <p className="text-xs text-stone-500">Catalogs update automatically using our service timings (India time).</p>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {(['all', ...Object.keys(catalogLabels).filter(key => menuItems.some(item => !item.offerType && item.catalogType === key))] as (MenuCatalog | 'all')[]).map(key => <button key={key} type="button" aria-pressed={selectedCatalog === key} onClick={() => setSelectedCatalog(key)} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-bold border ${selectedCatalog === key ? 'bg-temple-700 text-white border-temple-700' : 'bg-white text-temple-900 border-gold-200'}`}>{key === 'all' ? 'All available' : catalogLabels[key]}</button>)}
        </div>
      </section>
      {/* Category Pills (Horizontal scroll on mobile) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => handleCategorySelect('all')}
          className={`shrink-0 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition shadow-xs ${
            selectedCategory === 'all'
              ? 'bg-temple-700 text-white shadow-sm'
              : 'bg-white border border-stone-200 text-stone-700 hover:border-gold-300'
          }`}
        >
          {t.menu.allCategories}
        </button>

        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => handleCategorySelect(cat.id)}
            className={`shrink-0 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition shadow-xs ${
              selectedCategory === cat.id
                ? 'bg-temple-700 text-white shadow-sm'
                : 'bg-white border border-stone-200 text-stone-700 hover:border-gold-300'
            }`}
          >
            {language === 'kn' ? cat.nameKn : cat.name}
          </button>
        ))}
      </div>

      {/* Menu Grid */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-stone-200 p-8 space-y-3">
          <p className="text-stone-500 text-base">{t.menu.noItemsFound}</p>
          <button
            onClick={() => { setSearchQuery(''); setSelectedCategory('all'); setSelectedCatalog('all'); }}
            className="text-gold-700 hover:underline text-sm font-bold"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const qty = getItemQuantity(item.id);
            const isAvailable = item.available;

            return (
              <article key={item.id} className="grid grid-cols-[minmax(0,1fr)_7rem] content-start gap-3 [overflow-wrap:anywhere] rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-gold-300 hover:shadow-md">
                <div className="min-w-0 flex-1 flex flex-col items-start gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1 text-green-800"><span className="w-2 h-2 rounded-full bg-green-600" />VEG</span>
                    {item.featured && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{t.menu.featured}</span>}
                    {item.catalogType && item.catalogType !== 'ALWAYS' && <span className="text-stone-500">{catalogLabels[item.catalogType]}</span>}
                  </div>
                  <h3 className="text-base font-semibold leading-snug text-stone-900">{language === 'kn' && item.nameKn || item.name}</h3>
                  <strong className="text-base text-temple-900">₹{item.price.toFixed(2)}</strong>
                  <span className="mt-auto inline-flex items-center gap-1 text-xs text-stone-500"><Clock className="w-3 h-3" />{item.preparationTimeMinutes} {t.menu.prepTime}</span>
                </div>
                <div className="w-28 shrink-0 flex flex-col items-stretch gap-3">
                  <img src={menuThumbnail(item.imageUrl)} alt={item.name} loading="lazy" className="h-24 w-28 rounded-xl object-cover bg-stone-50" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/logo.webp'; event.currentTarget.style.objectFit = 'contain'; }} />
                  {isAvailable ? qty > 0 ? (
                    <div className="flex items-center justify-between rounded-xl border border-gold-300 bg-amber-50 overflow-hidden">
                      <button aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQuantity(item.id, qty - 1)} className="min-h-11 w-9 flex items-center justify-center text-temple-900 hover:bg-gold-100"><Minus className="w-4 h-4" /></button>
                      <span className="text-sm font-bold text-temple-900">{qty}</span>
                      <button aria-label={`Increase ${item.name} quantity`} onClick={() => updateQuantity(item.id, qty + 1)} className="min-h-11 w-9 flex items-center justify-center text-temple-900 hover:bg-gold-100"><Plus className="w-4 h-4" /></button>
                    </div>
                  ) : <button onClick={() => addToCart(item)} className="min-h-11 flex items-center justify-center gap-1 rounded-xl border border-temple-700 bg-white px-2 text-xs font-bold text-temple-900 transition hover:bg-cream-100"><Plus className="w-4 h-4 shrink-0" />{t.menu.addToCart}</button>
                  : <span className="text-xs font-semibold text-red-600">{t.menu.outOfStock}</span>}
                </div>
                {(item.description || (language === 'kn' && item.descriptionKn)) && (
                  <p className="col-span-full whitespace-pre-line text-sm leading-relaxed text-stone-600">
                    {language === 'kn' && item.descriptionKn || item.description}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      </>)}
      {/* Floating Bottom Cart Bar for Mobile & Quick Checkout */}
      {itemCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-lg mx-auto">
          <Link
            to="/cart"
            className="flex items-center justify-between p-4 bg-temple-800 hover:bg-temple-900 text-white rounded-2xl shadow-2xl border-2 border-gold-400 backdrop-blur-md transition transform active:scale-98"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gold-500 text-temple-950 font-black flex items-center justify-center text-sm">
                {itemCount}
              </div>
              <div>
                <div className="text-xs text-gold-300 font-medium">
                  {itemCount} {t.cart.itemsCount} in basket
                </div>
                <div className="font-serif font-black text-lg">
                  ₹{totalAmount.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 font-bold text-sm text-gold-300">
              <span>{t.cart.proceedToCheckout}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>
      )}
      </>}
    </MenuFrame>
  );
};
