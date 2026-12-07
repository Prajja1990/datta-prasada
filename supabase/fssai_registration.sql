-- Certificate supplied for Datta Prasada: registration issued 30 November 2026.
-- Defaults only; preserve any values subsequently edited in Restaurant Settings.
UPDATE public.restaurant_settings
SET home_content = jsonb_build_object(
 'fssai_registration_number','21226009005970',
 'fssai_logo_url','/fssai-logo.png'
) || coalesce(home_content,'{}'::jsonb)
WHERE id=1;
