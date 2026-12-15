import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Sparkles, X } from 'lucide-react';
import confetti from 'canvas-confetti';

function indiaDate() {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)?.value).join('-');
}

export function HomeAnnouncement({ content, restaurantName, address }: { content: Record<string, string>; restaurantName: string; address: string }) {
  const [today, setToday] = useState(indiaDate);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const date = content.grand_opening_date || '';
  const enabled = content.grand_opening_enabled === 'true' && /^\d{4}-\d{2}-\d{2}$/.test(date) && today <= date;
  const title = content.grand_opening_title || 'Announcement';
  const formattedDate = date ? new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurantName} ${address}`)}`;
  const close = () => {
    setOpen(false);
  };
  useEffect(() => {
    const refreshDate = () => setToday(indiaDate());
    const timer = window.setInterval(refreshDate, 1000);
    window.addEventListener('focus', refreshDate);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refreshDate); };
  }, []);
  useEffect(() => {
    if (!enabled) { setOpen(false); return; }
    setOpen(true);
  }, [enabled, date]);
  useEffect(() => {
    const modal = dialog.current;
    if (!enabled || !open || !modal) return;
    modal.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    let timer: number | undefined;
    let burst: ReturnType<typeof confetti.create> | undefined;
    if (content.announcement_confetti !== 'false' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && canvas.current) {
      burst = confetti.create(canvas.current, { resize: true, useWorker: false });
      const until = Date.now() + 2000;
      const fire = () => {
        if (Date.now() >= until) { window.clearInterval(timer); return; }
        void burst?.({ particleCount: 18, spread: 85, startVelocity: 28, gravity: 0.8, ticks: 90, colors: ['#D97706', '#FBBF24', '#1B4332', '#DEC494'], origin: { x: Math.random(), y: 0.1 }, disableForReducedMotion: true });
      };
      fire(); timer = window.setInterval(fire, 250);
    }
    return () => {
      window.clearInterval(timer); burst?.reset(); modal.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [enabled, open, content.announcement_confetti]);
  if (!enabled) return null;
  return <>
    <div className="mx-4 sm:mx-6 lg:mx-auto lg:max-w-7xl mt-4 rounded-2xl border border-gold-300 bg-temple-900 text-cream-100 px-4 py-3 flex flex-wrap justify-between items-center gap-3">
      <div className="flex gap-3 items-center"><Sparkles aria-hidden="true" className="w-5 h-5 shrink-0 text-gold-400" /><p className="text-sm"><strong className="text-gold-300">{title}</strong><span className="mx-2">·</span>{formattedDate}</p></div>
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-gold-300 underline underline-offset-4">View announcement</button>
    </div>
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="home-announcement-title" aria-describedby="home-announcement-message" className="home-announcement-dialog w-[calc(100%_-_2rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl border border-gold-400 bg-cream-50 p-0 text-center text-temple-900 shadow-2xl">
      <div className="relative overflow-hidden p-6 sm:p-9">
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full z-10" />
        <button autoFocus type="button" onClick={close} aria-label="Close announcement" className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full hover:bg-gold-100 focus-visible:outline focus-visible:outline-2"><X className="h-5 w-5" /></button>
        {content.logo_url && <img src={content.logo_url} alt={restaurantName} className="mx-auto h-28 w-44 object-contain mb-4" />}
        <p className="text-xs font-bold uppercase tracking-widest text-gold-700">Announcement</p>
        <p className="mt-3 text-lg font-semibold">{restaurantName}</p>
        <h2 id="home-announcement-title" className="mt-1 font-serif text-3xl sm:text-4xl font-bold">{title}</h2>
        <div className="mt-5 inline-flex gap-2 items-center rounded-xl border border-gold-300 bg-white px-4 py-3 text-base font-semibold"><CalendarDays className="w-5 h-5 text-gold-700" />{formattedDate}</div>
        {content.grand_opening_time && <p className="mt-2 text-sm font-semibold">{content.grand_opening_time}</p>}
        <p id="home-announcement-message" className="mt-4 text-base leading-relaxed text-stone-600">{content.grand_opening_message}</p>
        {address && <p className="mt-4 text-sm leading-relaxed text-stone-500">{address}</p>}
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/menu" onClick={close} className="rounded-xl bg-temple-800 px-5 py-3 text-sm font-bold text-white hover:bg-temple-700">Explore the Menu</Link>
          {address && <a href={directions} target="_blank" rel="noopener noreferrer" onClick={close} className="inline-flex justify-center items-center gap-2 rounded-xl border border-gold-300 px-5 py-3 text-sm font-semibold"><MapPin className="w-4 h-4" />Get Directions</a>}
        </div>
      </div>
    </dialog>
  </>;
}
