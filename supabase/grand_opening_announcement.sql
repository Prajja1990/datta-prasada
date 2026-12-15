UPDATE public.restaurant_settings
SET home_content = jsonb_build_object(
 'grand_opening_enabled','true',
 'grand_opening_date','2026-12-30',
 'grand_opening_title','Grand Opening',
 'grand_opening_time','',
 'grand_opening_message','Taste of Tumkur. Join us as we begin serving traditional flavours with warmth.'
) || coalesce(home_content,'{}'::jsonb),
updated_at=now()
WHERE id=1;
