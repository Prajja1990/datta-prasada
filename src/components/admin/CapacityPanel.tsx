import { useEffect, useState } from 'react';
import { metrics } from '../../lib/apiMetrics';
import { supabase } from '../../lib/supabase';

export function CapacityPanel() {
  const [stats, setStats] = useState<{ database_bytes: number; today: number; oldest: string | null }>();
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState({ ...metrics });
  useEffect(() => {
    let active = true;
    const read = async () => {
      if (document.hidden) return;
      const { data, error } = await supabase.rpc('get_capacity_snapshot');
      if (active) {
        setFailed(!!error);
        setStats(error ? undefined : data);
      }
    };
    void read();
    const refresh = window.setInterval(read, 300000);
    const local = window.setInterval(() => setTab({ ...metrics }), 5000);
    return () => { active = false; clearInterval(refresh); clearInterval(local); };
  }, []);
  const mb = (stats?.database_bytes ?? 0) / 1e6;
  return <section className="rounded-2xl border bg-white p-5 space-y-3">
    <h2 className="font-bold">Free plan usage</h2>
    {failed && <p role="alert">Database usage unavailable. Check the performance migration and access.</p>}
    {stats && <div className="space-y-2">
      <p>Database {mb.toFixed(1)} / 500 MB · {stats.today} orders today (India time)</p>
      <progress aria-label="Database storage" className="w-full accent-emerald-800" max={500} value={mb} />
      {stats.oldest && <p>Oldest order {new Date(stats.oldest).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>}
      {mb >= 300 && <p role="alert" className="text-amber-800">Review storage and verified backups before the database fills.</p>}
    </div>}
    <p className="text-sm">This tab since page load · {tab.requests} Supabase requests · {tab.errors} errors · {tab.requests ? Math.round(tab.ms / tab.requests) : 0} ms average to response headers</p>
    <p className="text-xs">For monthly data transfer, check Supabase → Organization → Usage. Review at 3.5 GB of the 5 GB uncached allowance.</p>
  </section>;
}
