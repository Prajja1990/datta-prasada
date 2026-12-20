import { readServiceSchedule, formatServiceSchedule, weekDays } from '../../services/serviceSchedule';
import { homeContentFields } from '../../services/homeContentFields';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { loadRestaurantSettings, saveRestaurantSettings, loadHomeMenu } from '../../services/restaurantDatabase';
import { ChangePasswordModal } from '../../components/auth/ChangePasswordModal';
import { Settings, Save, Check, Printer, Building2, Store, Key, ShieldCheck } from 'lucide-react';

export const AdminSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const [homeContent, setHomeContent] = useState<Record<string, string>>({});
  const [homeMenuOptions, setHomeMenuOptions] = useState<{ id: string; name: string }[]>([]);
  const [parcelCharge, setParcelCharge] = useState(0);
  const [openingHours, setOpeningHours] = useState('');
  const [schedule, setSchedule] = useState(() => readServiceSchedule({}));
  const [scheduleConfigured, setScheduleConfigured] = useState(false);
  const [holidayDate, setHolidayDate] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [tagline, setTagline] = useState('');
  const [taglineKn, setTaglineKn] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [upiVpa, setUpiVpa] = useState('');
  const [tokenPrefix, setTokenPrefix] = useState('');
  const [gstRate, setGstRate] = useState(0);
  const [thermalWidth, setThermalWidth] = useState<'80mm' | '58mm'>('80mm');
  const [isSaved, setIsSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadRestaurantSettings().then(settings => {
      if (!active) return;
      setRestaurantName(settings.restaurant_name);
      setParcelCharge(Number(settings.parcel_charge || 0));
      setHomeContent(settings.home_content || {});
      setOpeningHours(settings.opening_hours);
      setSchedule(readServiceSchedule(settings.home_content || {}));
      setScheduleConfigured(!!settings.home_content?.service_schedule);
      setTagline(settings.tagline);
      setTaglineKn(settings.tagline_kn);
      setAddress(settings.address);
      setPhone(settings.phone);
      setUpiVpa(settings.upi_vpa);
      setTokenPrefix(settings.token_prefix);
      setGstRate(settings.gst_rate);
      setThermalWidth(settings.thermal_width);
    }).catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setIsLoading(false); });
    loadHomeMenu(true).then(result => {
      if (active) setHomeMenuOptions(result.menuItems.filter(item => !item.offerType && item.available).map(item => ({ id: item.id, name: item.name })));
    }).catch(() => { /* Menu selection remains optional; settings loading reports its own errors. */ });
    return () => { active = false; };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setIsSaved(false);
    setError(null);
    try {
      if (homeContent.fssai_registration_number && !/^\d{14}$/.test(homeContent.fssai_registration_number)) throw new Error('FSSAI registration number must contain exactly 14 digits.');
      if (homeContent.grand_opening_enabled === 'true' && (!homeContent.grand_opening_date || !homeContent.grand_opening_title?.trim())) throw new Error('Enter the event date and heading before enabling the announcement.');
      const hours = scheduleConfigured ? formatServiceSchedule(schedule) : openingHours;
      const content = scheduleConfigured ? { ...homeContent, service_schedule: JSON.stringify(schedule) } : homeContent;
      await saveRestaurantSettings({
        parcel_charge: parcelCharge, home_content: content, restaurant_name: restaurantName, opening_hours: hours, tagline, tagline_kn: taglineKn,
        address, phone, upi_vpa: upiVpa, token_prefix: tokenPrefix,
        gst_rate: gstRate, thermal_width: thermalWidth,
      });
      setIsSaved(true);
    } catch (e: any) { setError(e.message || 'Unable to save settings.'); }
    finally { setIsSaving(false); }
  };

  return (
    <div className="p-6 sm:p-8 space-y-6 max-w-4xl mx-auto pb-28">
      <div className="border-b border-stone-200 pb-4">
        <h1 className="font-serif font-black text-3xl text-stone-900">
          Restaurant Operational Settings
        </h1>
        <p className="text-stone-500 text-xs sm:text-sm mt-0.5">
          Configure Balagere outlet parameters, UPI QR billing, tax rates, and 58mm/80mm thermal receipt printing
        </p>
      </div>

      {error && <p role="alert" className="p-4 bg-red-50 text-red-800 rounded-xl">{error}</p>}
      {isLoading && <p>Loading restaurant settings…</p>}
      {isSaved && (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-green-600" />
          <span>Operational settings updated and committed successfully.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6 bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 shadow-sm">
        <fieldset disabled={isLoading || isSaving || (!!error && !restaurantName)} className="space-y-6">
        {/* Outlet Identity */}
        <div className="space-y-4">
          <h3 className="font-serif font-bold text-base text-stone-900 border-b border-stone-100 pb-2 flex items-center gap-2">
            <Store className="w-4 h-4 text-gold-600" />
            <span>Storefront Profile</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                Restaurant Brand Name
              </label>
              <input
                type="text"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                Token Prefix
              </label>
              <input
                type="text"
                value={tokenPrefix}
                onChange={(e) => setTokenPrefix(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                Tagline (English)
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                Tagline (Kannada - ಕನ್ನಡ)
              </label>
              <input
                type="text"
                value={taglineKn}
                onChange={(e) => setTaglineKn(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
              Physical Location Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-stone-700 mb-1">Contact Phone</label>
          <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm" />
        </div>
        <section className="space-y-4 border border-stone-200 rounded-2xl p-4">
          <h3 className="font-serif font-bold">Service Timings</h3>
          {!scheduleConfigured && openingHours && <p className="text-sm text-stone-500">Current timings: {openingHours}. Configure the sessions below to replace them.</p>}
          {(['morning', 'evening'] as const).map(session => <div key={session} className="space-y-2">
            <label className="flex items-center gap-2 font-bold text-sm capitalize"><input type="checkbox" checked={schedule[session].enabled} onChange={e => { setScheduleConfigured(true); setSchedule(previous => ({ ...previous, [session]: { ...previous[session], enabled: e.target.checked } })); }} />{session} hours</label>
            <div className="grid grid-cols-2 gap-3">
              {(['start', 'end'] as const).map(boundary => <label key={boundary} className="text-xs text-stone-600">{boundary === 'start' ? 'Opening time' : 'Closing time'}<input aria-label={`${session} ${boundary === 'start' ? 'opening' : 'closing'} time`} type="time" required={schedule[session].enabled} disabled={!schedule[session].enabled} value={schedule[session][boundary]} onChange={e => { setScheduleConfigured(true); setSchedule(previous => ({ ...previous, [session]: { ...previous[session], [boundary]: e.target.value } })); }} className="block w-full mt-1 px-3 py-2 rounded-xl border border-stone-200 disabled:bg-stone-100" /></label>)}
            </div>
          </div>)}
          <fieldset className="space-y-2">
            <legend className="text-sm font-bold">Weekly holidays</legend>
            <p className="text-xs text-stone-500">Select closed days. Leave all unchecked to open every day.</p>
            <div className="flex flex-wrap gap-3">{weekDays.map(day => <label key={day} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={schedule.closedDays.includes(day)} onChange={e => { setScheduleConfigured(true); setSchedule(previous => ({ ...previous, closedDays: e.target.checked ? [...previous.closedDays, day] : previous.closedDays.filter(value => value !== day) })); }} />{day}</label>)}</div>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="holiday-date" className="text-sm font-bold">Holiday closure dates</label>
            <div className="flex flex-wrap gap-2"><input id="holiday-date" type="date" value={holidayDate} onChange={e => setHolidayDate(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200" /><button type="button" disabled={!holidayDate} onClick={() => { setScheduleConfigured(true); setSchedule(previous => ({ ...previous, holidays: [...new Set([...previous.holidays, holidayDate])].sort() })); setHolidayDate(''); }} className="px-3 py-2 border rounded-xl disabled:opacity-50">Add holiday</button></div>
            <ul className="space-y-1">{schedule.holidays.map(date => <li key={date} className="flex gap-3 items-center text-sm"><span>{date}</span><button type="button" aria-label={`Remove holiday ${date}`} onClick={() => { setScheduleConfigured(true); setSchedule(previous => ({ ...previous, holidays: previous.holidays.filter(value => value !== date) })); }} className="text-red-700">Remove</button></li>)}</ul>
          </div>
        </section>
        <div>
          <label htmlFor="restaurant-gstin" className="block text-xs font-bold text-stone-700 mb-1">GSTIN (shown on receipts when provided)</label>
          <input id="restaurant-gstin" type="text" maxLength={15} value={homeContent.gstin || ''} onChange={e => setHomeContent(previous => ({ ...previous, gstin: e.target.value.toUpperCase().trim() }))} className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm" />
        </div>
        <section className="space-y-3 rounded-2xl border border-stone-200 p-4">
          <div className="flex items-center gap-3"><img src="/fssai-logo.png" alt="FSSAI" className="h-12 w-12 object-contain" /><h3 className="font-serif font-bold">FSSAI Registration</h3></div>
          <label htmlFor="fssai-registration" className="block text-sm font-bold">Registration number</label>
          <input id="fssai-registration" type="text" inputMode="numeric" pattern="[0-9]{14}" maxLength={14} value={homeContent.fssai_registration_number || ''} onChange={e => setHomeContent(previous => ({ ...previous, fssai_registration_number: e.target.value.replace(/\D/g, '') }))} className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm font-mono" aria-describedby="fssai-help" />
          <p id="fssai-help" className="text-xs text-stone-500">Enter the 14-digit number from your registration certificate. The logo and number appear on all bills and kitchen slips.</p>
        </section>
        <section className="space-y-4 rounded-2xl border border-gold-200 bg-amber-50/40 p-4">
          <h3 className="font-serif font-bold text-lg">Announcements</h3>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={homeContent.grand_opening_enabled === 'true'} onChange={e => setHomeContent(previous => ({ ...previous, grand_opening_enabled: String(e.target.checked) }))} />Show announcement popup on the home page</label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm">Event date<input type="date" required={homeContent.grand_opening_enabled === 'true'} value={homeContent.grand_opening_date || ''} onChange={e => setHomeContent(previous => ({ ...previous, grand_opening_date: e.target.value }))} className="block w-full mt-1 px-3 py-2 rounded-xl border border-stone-200" /></label>
            <label className="text-sm">Time (optional)<input type="text" value={homeContent.grand_opening_time || ''} placeholder="e.g. 9:00 AM onwards" onChange={e => setHomeContent(previous => ({ ...previous, grand_opening_time: e.target.value }))} className="block w-full mt-1 px-3 py-2 rounded-xl border border-stone-200" /></label>
          </div>
          <label className="block text-sm">Heading<input type="text" required={homeContent.grand_opening_enabled === 'true'} maxLength={100} value={homeContent.grand_opening_title || ''} onChange={e => setHomeContent(previous => ({ ...previous, grand_opening_title: e.target.value }))} className="block w-full mt-1 px-3 py-2 rounded-xl border border-stone-200" /></label>
          <label className="block text-sm">Announcement message<textarea rows={3} maxLength={500} value={homeContent.grand_opening_message || ''} onChange={e => setHomeContent(previous => ({ ...previous, grand_opening_message: e.target.value }))} className="block w-full mt-1 px-3 py-2 rounded-xl border border-stone-200" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={homeContent.announcement_confetti !== 'false'} onChange={e => setHomeContent(previous => ({ ...previous, announcement_confetti: String(e.target.checked) }))} />Show celebration confetti (respects reduced-motion preferences)</label>
          <p className="text-xs text-stone-500">The announcement opens as a dialog every time the home page is opened or refreshed. Visitors can close it; a small banner remains. The dialog and banner automatically disappear after the event date (India time). Change the date, heading and message to reuse it for future events.</p>
        </section>
        {/* Taxes & UPI Billing */}
        <div className="space-y-4 pt-4 border-t border-stone-100">
          <h3 className="font-serif font-bold text-base text-stone-900 border-b border-stone-100 pb-2">
            Tax & UPI Gateway Configuration
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                GST Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={28}
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                UPI Virtual Payment Address (VPA)
              </label>
              <input
                type="text"
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 font-mono"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-stone-700 mb-1">Parcel charge per takeaway order (₹)</label>
          <input type="number" min="0" step="0.01" required value={parcelCharge} onChange={e => setParcelCharge(Number(e.target.value))} className="w-full px-3 py-2 border rounded-xl" />
          <p className="text-xs text-stone-500 mt-1">Added once per takeaway order. Set 0 for no charge. Enter the final charge inclusive of any applicable packing tax.</p>
        </div>
        {/* Thermal Hardware Printer Options */}
        <div className="space-y-4 pt-4 border-t border-stone-100">
          <h3 className="font-serif font-bold text-base text-stone-900 border-b border-stone-100 pb-2 flex items-center gap-2">
            <Printer className="w-4 h-4 text-gold-600" />
            <span>Thermal Receipt / KOT Printer Setup</span>
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <label
              className={`p-4 rounded-xl border cursor-pointer text-xs transition ${
                thermalWidth === '80mm' ? 'border-temple-700 bg-cream-50 font-bold' : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <div className="flex justify-between items-center">
                <span>80mm POS Thermal Roll</span>
                <input
                  type="radio"
                  name="printerWidth"
                  checked={thermalWidth === '80mm'}
                  onChange={() => setThermalWidth('80mm')}
                  className="text-temple-700"
                />
              </div>
              <p className="text-[11px] text-stone-500 mt-1">Standard restaurant counter thermal printer (Epson, TVS, NGX)</p>
            </label>

            <label
              className={`p-4 rounded-xl border cursor-pointer text-xs transition ${
                thermalWidth === '58mm' ? 'border-temple-700 bg-cream-50 font-bold' : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <div className="flex justify-between items-center">
                <span>58mm Compact Bluetooth Roll</span>
                <input
                  type="radio"
                  name="printerWidth"
                  checked={thermalWidth === '58mm'}
                  onChange={() => setThermalWidth('58mm')}
                  className="text-temple-700"
                />
              </div>
              <p className="text-[11px] text-stone-500 mt-1">Handheld billing printer (2-inch roll)</p>
            </label>
          </div>
        </div>

        <section className="space-y-4 pt-4 border-t border-stone-100">
          <h3 className="font-serif font-bold text-lg">Home Page Content</h3>
          <p className="text-sm text-stone-500">Edit English and Kannada text, images, and the highlighted dish. Dish names, prices, descriptions, and category records are managed in Menu &amp; Categories.</p>
          {[...new Set(homeContentFields.map(field => field.group))].map(group => (
            <details key={group} className="rounded-xl border border-stone-200 p-4">
              <summary className="font-bold cursor-pointer">{group}</summary>
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                {homeContentFields.filter(field => field.group === group).map(field => (
                  <label key={field.key} className="block space-y-1 text-xs font-semibold text-stone-700">
                    <span>{field.label}</span>
                    {field.key === 'special_menu_item_id' ? (
                      <select value={homeContent[field.key] || ''} onChange={e => setHomeContent(previous => ({ ...previous, [field.key]: e.target.value }))} className="w-full border border-stone-200 rounded-xl p-2 text-sm">
                        <option value="">Automatic — first available special or dish</option>
                        {homeContent[field.key] && !homeMenuOptions.some(item => item.id === homeContent[field.key]) && <option value={homeContent[field.key]}>Currently selected dish (unavailable)</option>}
                        {homeMenuOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    ) : (
                      <textarea rows={field.kind === 'textarea' ? 4 : 2} value={homeContent[field.key] || ''} onChange={e => setHomeContent(previous => ({ ...previous, [field.key]: e.target.value }))} className="w-full border border-stone-200 rounded-xl p-2 text-sm font-normal" />
                    )}
                  </label>
                ))}
              </div>
            </details>
          ))}
        </section>

        {/* Account Security & Password */}
        <div className="space-y-4 pt-4 border-t border-stone-100">
          <h3 className="font-serif font-bold text-base text-stone-900 border-b border-stone-100 pb-2 flex items-center gap-2">
            <Key className="w-4 h-4 text-gold-600" />
            <span>Account Security & Access Credentials</span>
          </h3>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-cream-50/60 border border-gold-200">
            <div>
              <div className="font-bold text-sm text-stone-900">{user?.fullName}</div>
              <div className="text-xs text-stone-500">
                {user?.email} • Role: <strong className="text-temple-800">{user?.roles[0].replace('_', ' ')}</strong>
              </div>
              <p className="text-[11px] text-stone-400 mt-0.5">
                Keep your login password updated to prevent unauthorized access to store orders and reports.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-600 text-temple-950 font-bold text-xs shadow-xs transition active:scale-95 shrink-0"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Change My Password</span>
            </button>
          </div>
        </div>

        <div className="pt-4 flex justify-end">
          <button
            type="submit"
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-temple-700 hover:bg-temple-800 text-white font-serif font-bold text-sm shadow-traditional transition active:scale-95"
          >
            <Save className="w-4 h-4 text-gold-400" />
            <span>{isSaving ? 'Saving…' : 'Save Operational Changes'}</span>
          </button>
        </div>
        </fieldset>
      </form>

      {/* Password Change Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  );
};
