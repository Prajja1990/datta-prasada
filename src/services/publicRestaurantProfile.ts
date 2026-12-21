import { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface PublicRestaurantProfile {
  restaurant_name: string;
  parcel_charge: number;
  home_content: Record<string, string>;
  tagline: string;
  tagline_kn: string;
  address: string;
  phone: string;
  opening_hours: string;
}

async function readProfile() {
  const { data, error } = await supabase.rpc('get_public_restaurant_profile');
  if (error) throw error;
  if (!data?.home_content) throw new Error('Restaurant details have not been configured.');
  if (/^(?:https:\/\/guru\.dattaprasada\.shop)?\/logo\.png(?:\?.*)?$/.test(data.home_content.logo_url)) {
    data.home_content.logo_url = '/logo.webp';
  }
  return data as PublicRestaurantProfile;
}

let shared: { until: number; request: Promise<PublicRestaurantProfile> } | undefined;
function sharedProfile() {
  if (shared && Date.now() < shared.until) return shared.request;
  const request = readProfile();
  shared = { until: Date.now() + 25000, request };
  request.catch(() => { if (shared?.request === request) shared = undefined; });
  return request;
}

// No local storage or seeded restaurant fallback. Refresh on return to the page
// and periodically so settings saved in another tab reach the storefront.
export function usePublicRestaurantProfile(enabled = true) {
  const [profile, setProfile] = useState<PublicRestaurantProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) { setProfile(null); setError(null); return; }
    let active = true;
    const load = async () => {
      try {
        if (!isSupabaseConfigured) throw new Error('Restaurant details are unavailable.');
        const data = await sharedProfile();
        if (active) { setProfile(data); setError(null); }
      } catch {
        if (active) { setProfile(null); setError('Restaurant details are temporarily unavailable.'); }
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 120000);
    const onFocus = () => { void load(); };
    window.addEventListener('focus', onFocus);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [enabled]);
  return { profile, error };
}
