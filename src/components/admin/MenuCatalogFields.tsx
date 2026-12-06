import { catalogLabels, CatalogFields, MenuCatalog } from '../../services/menuCatalog';
export { defaultCatalog, catalogLabels } from '../../services/menuCatalog';

export function MenuCatalogFields({ value, onChange }: { value: CatalogFields; onChange: (value: CatalogFields) => void }) {
  return <fieldset className="space-y-3 rounded-xl border border-gold-200 p-4">
    <legend className="font-bold text-sm">Customer menu catalog</legend>
    <label className="block text-sm">Catalog<select value={value.catalogType} onChange={e => onChange({ ...value, catalogType: e.target.value as MenuCatalog })} className="block w-full mt-1 p-2 rounded-xl border border-stone-200">{Object.entries(catalogLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {(value.catalogType === 'WEEKEND' || value.catalogType === 'FESTIVAL') && <div>
      <p className="text-sm mb-2">Available service sessions</p>
      <div className="flex gap-5">{['morning', 'evening'].map(session => <label key={session} className="flex items-center gap-2 text-sm capitalize"><input type="checkbox" checked={value.catalogSessions.includes(session)} onChange={e => onChange({ ...value, catalogSessions: e.target.checked ? [...value.catalogSessions, session] : value.catalogSessions.filter(item => item !== session) })} />{session}</label>)}</div>
    </div>}
    {value.catalogType === 'FESTIVAL' && <div className="grid grid-cols-2 gap-3">{(['festivalStart', 'festivalEnd'] as const).map(key => <label key={key} className="text-sm">{key === 'festivalStart' ? 'Festival start date' : 'Festival end date'}<input type="date" required value={value[key]} min={key === 'festivalEnd' ? value.festivalStart || undefined : undefined} onChange={e => onChange({ ...value, [key]: e.target.value })} className="block w-full mt-1 p-2 border rounded-xl" /></label>)}</div>}
    <p className="text-xs text-stone-500">Uses Restaurant Settings morning/evening hours and Asia/Kolkata time. Weekends are Saturday and Sunday. Weekly holidays and holiday closures hide items. Festival dates include both start and end dates.</p>
  </fieldset>;
}
