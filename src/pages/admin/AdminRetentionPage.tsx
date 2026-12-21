import { useState } from 'react';
import { Archive, LockKeyhole, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';

type Preview = {
  orders: number; items: number; payments: number; history: number; feedback: number;
  receipt: string | null; verified: string | null; removedAt: string | null; snapshot: string | null;
};

export function AdminRetentionPage() {
  const cutoff = new Date(Date.now() + 330 * 60000 - 30 * 86400000);
  cutoff.setUTCDate(1);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
  const max = cutoff.toISOString().slice(0, 7);
  const [month, setMonth] = useState(max);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const phrase = 'REMOVE ' + month + ' ' + preview?.orders;

  async function request(remove = false) {
    if (busy || !month || month > max || (remove && (!preview?.receipt || text !== phrase))) return;
    if (remove && !window.confirm('Permanently remove ' + preview?.orders + ' paid orders and their linked records from Supabase for ' + month + '?')) return;
    setBusy(true);
    setError('');
    setMessage('');
    setText('');
    try {
      const result = await supabase.rpc('manage_order_retention', {
        p_month: month + '-01', p_receipt: remove ? preview?.receipt : null,
        p_confirmation: remove ? text : null,
      });
      if (result.error) throw result.error;
      setPreview(remove ? null : result.data);
      if (remove) setMessage(result.data.removed + ' orders removed. Sales summaries and ratings were preserved. Details remain in the D drive backup.');
    } catch (e: any) {
      setPreview(null);
      setError(e.message || 'Could not confirm the result. Check the audit trail before retrying.');
    } finally { setBusy(false); }
  }

  return <div className="max-w-4xl mx-auto space-y-5 text-stone-800">
    <header>
      <h1 className="font-serif text-3xl font-bold flex gap-3 items-center"><Archive /> Backup &amp; Retention</h1>
      <p className="mt-2 text-sm text-stone-600">Super Admin only · India time · Keep at least 30 days online</p>
    </header>
    <section className="bg-white border rounded-2xl p-5 space-y-4">
      <p>Review one full month of completed, paid orders. This includes test orders. Pending, cancelled and refunded orders stay online.</p>
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm font-semibold">Order month
          <input type="month" className="block mt-1 border rounded-lg p-2" disabled={busy} max={max} value={month}
            onChange={e => { setMonth(e.target.value); setPreview(null); setError(''); setText(''); setMessage(''); }} />
        </label>
        <button className="bg-temple-800 text-white rounded-lg px-5 py-2 disabled:opacity-50"
          disabled={!month || month > max || busy} onClick={() => request()}>{busy ? 'Working…' : 'Preview & check backups'}</button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {message && <p role="status" className="text-green-800">{message}</p>}
      {preview && <dl className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {Object.entries({ Orders: preview.orders, 'Item rows': preview.items, Payments: preview.payments, 'Status changes': preview.history, Reviews: preview.feedback }).map(([label, count]) =>
          <div key={label} className="bg-stone-50 rounded-xl p-3"><dt className="text-xs">{label}</dt><dd className="font-bold text-2xl">{count}</dd></div>)}
      </dl>}
    </section>
    {preview && <section className="bg-white border rounded-2xl p-5 space-y-4">
      {preview.receipt ? <>
        <h2 className="flex gap-2 font-bold text-green-800"><ShieldCheck /> D drive recovery verified</h2>
        <p className="text-sm break-all">{preview.snapshot}</p>
        <p>Verified {new Date(preview.verified!).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. Valid for one hour while records remain unchanged.</p>
        <p>Supabase saves daily and monthly sales, dish totals and rating counts and scores before cleanup. Test orders stay excluded.</p>
        <p className="bg-red-50 text-red-800 p-4 rounded-lg">Removal ends order tracking and deletes individual payment records, review comments, items and status history from Supabase. Only the local backup retains these details. Losing the D drive or recovery key can make them unrecoverable.</p>
        <label className="block">Type <strong>{phrase}</strong> to confirm
          <input className="block border rounded-lg mt-2 p-2 w-full" value={text} autoComplete="off" disabled={busy} onChange={e => setText(e.target.value)} />
        </label>
        <button className="bg-red-700 text-white rounded-lg px-4 py-2 disabled:opacity-40" disabled={busy || text !== phrase} onClick={() => request(true)}>Remove verified records</button>
      </> : <>
        <h2 className="flex gap-2 font-bold text-amber-800"><LockKeyhole /> Removal locked</h2>
        {preview.removedAt && <p>Last removal on {new Date(preview.removedAt).toLocaleDateString('en-IN')}</p>}
        {preview.orders ? <>
          <p>Verify the latest backup on the D drive. Run this command from the project folder on the backup PC, then check again here.</p>
          <code className="block break-all p-3 bg-stone-100 rounded-lg">powershell.exe -NoProfile -File .\scripts\backup\check-retention.ps1 {month}</code>
        </> : <p>No eligible orders for this month.</p>}
      </>}
    </section>}
  </div>;
}
