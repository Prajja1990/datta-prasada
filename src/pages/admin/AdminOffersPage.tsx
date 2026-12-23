import { PackagingFields } from '../../components/admin/PackagingFields';
import { useAuth } from '../../context/AuthContext';
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { loadHomeMenu, setDatabaseItemAvailability } from '../../services/restaurantDatabase';
import { MenuItem, Category } from '../../types';

export function AdminOffersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const editingId = searchParams.get('edit');
  const editorOpen = searchParams.has('create') || !!editingId;
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [id, setId] = useState('');
  const [kind, setKind] = useState<'COMBO' | 'ADDON'>('COMBO');
  const [name, setName] = useState('');
  const [nameKn, setNameKn] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [parent, setParent] = useState('');
  const { hasPermission } = useAuth();
  const [packing, setPacking] = useState({ packagingType: 'None', parcelCharge: 0 });
  const [price, setPrice] = useState('');
  const [image, setImage] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [parts, setParts] = useState<{ menu_item_id: string; quantity: number }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const load = async () => {
    const data = await loadHomeMenu(true);
    setMenu(data.menuItems); setCategories(data.categories);
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const reset = () => {
    setId(''); setKind('COMBO'); setName(''); setNameKn(''); setCategoryId(''); setParent('');
    setPacking({ packagingType: 'None', parcelCharge: 0 });
    setPrice(''); setImage(''); setEnabled(false); setParts([]);
  };
  const edit = async (offer: MenuItem) => {
    setBusy(true); setError('');
    try {
      const { data, error } = await supabase.from('menu_offer_components').select('menu_item_id,quantity').eq('offer_id', offer.id);
      if (error) throw error;
      setId(offer.id); setKind(offer.offerType!); setName(offer.name); setNameKn(offer.nameKn);
      setCategoryId(offer.categoryId); setParent(offer.parentItemId || '');
      setPacking({ packagingType: offer.packagingType || 'None', parcelCharge: offer.parcelCharge || 0 });
    setPrice(String(offer.price)); setImage(offer.imageUrl); setEnabled(offer.available);
      setParts(data || []);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!editingId || menu.length === 0) return;
    const target = menu.find(item => item.id === editingId && item.offerType);
    if (target) void edit(target);
    else { setError('Offer not found.'); setSearchParams({}); }
  }, [editingId, menu]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (!parts.length) throw new Error('Choose the dishes included in this offer.');
      const { error } = await supabase.rpc('save_menu_offer', { p_offer: {
        id: id || null, offer_type: kind, name, name_kn: nameKn, category_id: categoryId,
        price: Number(price), parcel_charge: packing.parcelCharge, packaging_type: packing.packagingType, image_url: image, available: enabled,
        parent_item_id: kind === 'ADDON' ? parent : null, components: parts,
      }});
      if (error) throw error;
      await load(); reset(); setSearchParams({}); setNotice('Offer saved in the database.');
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };
  const ordinary = menu.filter(item => !item.offerType);
  const retail = parts.reduce((sum, part) => sum + (ordinary.find(item => item.id === part.menu_item_id)?.price || 0) * part.quantity, 0);
  const inputClass = 'w-full p-2 border border-stone-300 rounded-lg';
  return <div className="p-6 max-w-5xl mx-auto space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-serif font-bold">{editorOpen ? (editingId ? 'Edit Offer' : 'Create Offer') : 'Combos & Add-on Offers'}</h1>
      {editorOpen
        ? <button disabled={busy} className="border px-4 py-2 rounded-xl" onClick={() => { setSearchParams({}); reset(); setError(''); }}>Back to saved offers</button>
        : <button className="bg-temple-700 text-white px-5 py-2 rounded-xl" onClick={() => { reset(); setError(''); setNotice(''); setSearchParams({ create: '1' }); }}>Create offer</button>}
    </div>
    <p className="text-sm text-stone-600">Create fixed-price bundles or discounted add-ons. Add-ons require the selected parent in the cart and allow one per parent quantity. Disabled offers are hidden from customers.</p>
    {error && <p role="alert" className="p-3 bg-red-50 text-red-700">{error}</p>}
    {notice && <p role="status" className="p-3 bg-green-50">{notice}</p>}
    {editorOpen && <form onSubmit={save} className="bg-white p-5 border rounded-2xl">
      <fieldset disabled={busy} className="space-y-4">
        <h2 className="text-xl font-bold">{id ? 'Edit offer' : 'New offer'}</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <label>Offer type<select className={inputClass} value={kind} onChange={e => { setKind(e.target.value as 'COMBO' | 'ADDON'); setParts([]); }}><option value="COMBO">Combo</option><option value="ADDON">Add-on</option></select></label>
          <label>Name<input required className={inputClass} value={name} onChange={e => setName(e.target.value)} /></label>
          <label>Kannada name<input className={inputClass} value={nameKn} onChange={e => setNameKn(e.target.value)} /></label>
          <label>Category<select required className={inputClass} value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Select category</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <PackagingFields value={packing} change={setPacking} disabled={!hasPermission('menu.manage_price')} />
          <label>Offer price (₹)<input required min="0" step="0.01" type="number" className={inputClass} value={price} onChange={e => setPrice(e.target.value)} /></label>
          <label>Image URL<input className={inputClass} value={image} onChange={e => setImage(e.target.value)} /></label>
          {kind === 'ADDON' && <label>Required parent dish or combo<select required className={inputClass} value={parent} onChange={e => setParent(e.target.value)}><option value="">Select parent</option>{menu.filter(item => item.offerType !== 'ADDON' && item.id !== id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        </div>
        <div className="flex items-center gap-4">
          <img src={image || menu.find(item => item.id === parts[0]?.menu_item_id)?.imageUrl || '/logo.png'} alt="Offer preview" className="w-24 h-24 rounded-xl border object-cover" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = '/logo.png'; }} />
          <p className="text-sm text-stone-500">Leave Image URL empty to use the first included dish’s image.</p>
        </div>
        <h3 className="font-bold">Included dishes</h3>
        {parts.map((part, index) => <div key={index} className="flex gap-2">
          <select required aria-label="Included dish" className={inputClass} value={part.menu_item_id} onChange={e => setParts(previous => previous.map((p, i) => i === index ? { ...p, menu_item_id: e.target.value } : p))}>
            <option value="">Select dish</option>{ordinary.map(item => <option key={item.id} value={item.id}>{item.name} — ₹{item.price}</option>)}
          </select>
          <input aria-label="Dish quantity" type="number" required min="1" max="100" value={part.quantity} className="w-20 border rounded-lg p-2" onChange={e => setParts(previous => previous.map((p, i) => i === index ? { ...p, quantity: Number(e.target.value) } : p))} />
          <button type="button" onClick={() => setParts(previous => previous.filter((_, i) => i !== index))}>Remove</button>
        </div>)}
        <button type="button" disabled={kind === 'ADDON' && parts.length > 0} onClick={() => setParts(previous => [...previous, { menu_item_id: '', quantity: 1 }])} className="border px-3 py-2 rounded-lg">Add included dish</button>
        <p className="text-sm">Regular total: ₹{retail.toFixed(2)} · Savings: ₹{Math.max(0, retail - Number(price || 0)).toFixed(2)}</p>
        <label className="flex gap-2"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />Enabled for customers</label>
        <div className="flex gap-3"><button className="bg-temple-700 text-white px-5 py-2 rounded-xl">{busy ? 'Saving…' : 'Save offer'}</button><button type="button" onClick={() => { const target = menu.find(item => item.id === editingId); if (target) void edit(target); else reset(); }}>{editingId ? 'Reset changes' : 'Clear form'}</button></div>
      </fieldset>
    </form>}
    {!editorOpen && <section className="space-y-3">
      <h2 className="text-xl font-bold">Saved offers</h2>
      {menu.filter(item => item.offerType).map(offer => <article key={offer.id} className="p-4 bg-white border rounded-xl flex flex-wrap gap-4 justify-between">
        <div className="flex gap-4 min-w-0 flex-1">
          <img src={offer.imageUrl || '/logo.png'} alt={offer.name} loading="lazy" className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover shrink-0 border bg-stone-50" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = '/logo.png'; e.currentTarget.style.objectFit = 'contain'; }} />
          <div className="min-w-0"><strong>{offer.name} — ₹{offer.price.toFixed(2)}</strong> · Parcel ₹{offer.parcelCharge}<p className="text-sm">{offer.offerType} · {offer.description}</p><span className="text-xs text-stone-500">{offer.available ? 'Enabled' : 'Disabled'}</span></div></div>
        <div className="flex gap-3"><button disabled={busy} onClick={() => { setError(''); setNotice(''); setSearchParams({ edit: offer.id }); }}>Edit</button><button disabled={busy} onClick={async () => {
          setBusy(true); setError('');
          try { await setDatabaseItemAvailability(offer.id, !offer.available); await load(); }
          catch (e: any) { setError(e.message); } finally { setBusy(false); }
        }}>{offer.available ? 'Disable' : 'Enable'}</button></div>
      </article>)}
    </section>}
  </div>;
}
