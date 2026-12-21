import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '../../lib/supabase';

export function OverallCustomerRating({ language }: { language: string }) {
  const [summary, setSummary] = useState<{ average_rating: number | null; review_count: number } | null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc('get_overall_customer_rating');
        if (active && !error && data) setSummary(data);
      } catch { /* Ratings are optional; menu ordering stays available. */ }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 300000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  if (!summary) return null;
  const kannada = language === 'kn';
  return <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-gold-200 bg-amber-50 px-3 py-2 text-sm text-temple-900">
    <Star aria-hidden="true" className={`w-4 h-4 text-amber-500 ${summary.review_count > 0 ? 'fill-amber-500' : ''}`} />
    {summary.review_count > 0 ? <>
      <strong>{Number(summary.average_rating).toFixed(1)} / 5</strong>
      <span>· {summary.review_count} {kannada ? 'ಗ್ರಾಹಕರ ರೇಟಿಂಗ್‌ಗಳು' : `customer rating${summary.review_count === 1 ? '' : 's'}`}</span>
    </> : <span>{kannada ? 'ಇನ್ನೂ ರೇಟಿಂಗ್‌ಗಳಿಲ್ಲ' : 'No customer ratings yet'}</span>}
  </div>;
}
