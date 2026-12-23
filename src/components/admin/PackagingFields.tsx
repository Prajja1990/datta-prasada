export type Packaging = { packagingType: string; parcelCharge: number };

export function PackagingFields({ value, change, disabled }: {
  value: Packaging; change: (value: Packaging) => void; disabled: boolean;
}) {
  const input = 'mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm disabled:opacity-60';
  return <fieldset disabled={disabled} className="col-span-full grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
    <label>Packaging type
      <select className={input} value={value.packagingType} onChange={e => change({
        packagingType: e.target.value, parcelCharge: e.target.value === 'None' ? 0 : value.parcelCharge
      })}>
        {['None','Bottle','Box','Container','Pouch','Pack'].map(type => <option key={type}>{type}</option>)}
      </select>
    </label>
    <label>Parcel charge (₹)
      <input className={input} type="number" min="0" max="99999.99" step="0.01" disabled={value.packagingType === 'None'}
        value={value.parcelCharge || ''} placeholder="0" onChange={e => change({ ...value, parcelCharge: Number(e.target.value) })} />
    </label>
    <p className="col-span-full text-xs text-stone-600">Final charge per takeaway serving or combo. Choose None for free packing. Dine-in is free.</p>
  </fieldset>;
}
