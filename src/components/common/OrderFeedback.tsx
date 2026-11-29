import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export function OrderFeedback({ trackingToken }: { trackingToken: string }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (submitted) return <p role="status" className="p-5 bg-green-50 rounded-2xl text-temple-900">Thank you for your feedback!</p>;
  return <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
    <h2 className="text-xl font-serif font-bold">How was your experience?</h2>
    {!open ? <button onClick={() => setOpen(true)} className="bg-temple-700 text-white rounded-xl px-5 py-2">Give feedback</button> :
      <form className="space-y-4" onSubmit={async event => {
        event.preventDefault();
        if (!rating) { setError('Please choose a star rating.'); return; }
        setBusy(true); setError('');
        try {
          const { error } = await supabase.rpc('submit_order_feedback', { p_tracking_token: trackingToken, p_rating: rating, p_comments: comments.trim() });
          if (error) throw error;
          setSubmitted(true);
        } catch (error: any) { setError(error.message || 'Could not send feedback. Please try again.'); }
        finally { setBusy(false); }
      }}>
        <fieldset disabled={busy} className="space-y-4">
          <legend className="text-sm">Rate your order</legend>
          <div className="flex gap-2" role="group" aria-label="Star rating">{[1, 2, 3, 4, 5].map(value => <button key={value} type="button" aria-label={`${value} star${value > 1 ? 's' : ''}`} aria-pressed={rating === value} onClick={() => setRating(value)} className={`text-3xl rounded p-1 focus-visible:outline focus-visible:outline-2 ${value <= rating ? 'text-amber-500' : 'text-stone-300'}`}>★</button>)}</div>
          <label className="block text-sm">Comments (optional)<textarea value={comments} onChange={event => setComments(event.target.value)} maxLength={1000} rows={3} className="block w-full mt-2 p-3 rounded-xl border border-stone-300" placeholder="Tell us about the food and service" /></label>
          {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
          <div className="flex gap-4"><button type="submit" className="bg-temple-700 text-white rounded-xl px-5 py-2">{busy ? 'Sending…' : 'Submit feedback'}</button><button type="button" onClick={() => setOpen(false)}>Cancel</button></div>
        </fieldset>
      </form>}
  </section>;
}
