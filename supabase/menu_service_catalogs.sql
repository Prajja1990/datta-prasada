BEGIN;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS catalog_type text NOT NULL DEFAULT 'ALWAYS'
 CHECK (catalog_type IN ('ALWAYS','MORNING','EVENING','WEEKEND','FESTIVAL'));
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS catalog_sessions text[] NOT NULL DEFAULT ARRAY['morning','evening']
 CHECK (cardinality(catalog_sessions) > 0 AND catalog_sessions <@ ARRAY['morning','evening']::text[]);
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS festival_start date;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS festival_end date;
ALTER TABLE public.menu_items ADD CONSTRAINT menu_catalog_festival_dates CHECK
 (catalog_type <> 'FESTIVAL' OR (festival_start IS NOT NULL AND festival_end IS NOT NULL AND festival_end >= festival_start));

-- Only exposes current eligibility; operational settings remain protected.
CREATE OR REPLACE FUNCTION public.menu_catalog_active(p_kind text, p_sessions text[], p_start date, p_end date)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_schedule jsonb; v_now timestamp := CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata';
 v_date text; v_day text; v_session text; v_period jsonb; v_active boolean := false;
BEGIN
 SELECT (home_content->>'service_schedule')::jsonb INTO v_schedule FROM public.restaurant_settings WHERE id=1;
 IF v_schedule IS NULL THEN RETURN p_kind='ALWAYS'; END IF;
 v_date := to_char(v_now,'YYYY-MM-DD'); v_day := trim(to_char(v_now,'Day'));
 IF coalesce(v_schedule->'closedDays','[]'::jsonb) ? v_day OR coalesce(v_schedule->'holidays','[]'::jsonb) ? v_date THEN RETURN false; END IF;
 IF p_kind='WEEKEND' AND extract(isodow FROM v_now) NOT IN (6,7) THEN RETURN false; END IF;
 IF p_kind='FESTIVAL' AND (p_start IS NULL OR p_end IS NULL OR v_now::date NOT BETWEEN p_start AND p_end) THEN RETURN false; END IF;
 FOREACH v_session IN ARRAY ARRAY['morning','evening'] LOOP
  IF p_kind='MORNING' AND v_session<>'morning' THEN CONTINUE; END IF;
  IF p_kind='EVENING' AND v_session<>'evening' THEN CONTINUE; END IF;
  IF p_kind IN ('WEEKEND','FESTIVAL') AND NOT (v_session=ANY(p_sessions)) THEN CONTINUE; END IF;
  v_period := v_schedule->v_session;
  IF coalesce((v_period->>'enabled')::boolean,false)
    AND v_now::time >= (v_period->>'start')::time AND v_now::time < (v_period->>'end')::time
  THEN v_active := true; END IF;
 END LOOP;
 RETURN v_active;
EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RETURN false;
END; $$;
REVOKE ALL ON FUNCTION public.menu_catalog_active(text,text[],date,date) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_current_menu_catalog()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 WITH base AS MATERIALIZED (
  SELECT m.* FROM public.menu_items m JOIN public.categories c ON c.id=m.category_id AND c.active
  WHERE m.available AND public.menu_catalog_active(m.catalog_type,m.catalog_sessions,m.festival_start,m.festival_end)
 ), eligible AS MATERIALIZED (
  SELECT m.id,m.offer_type,m.parent_item_id FROM base m
  WHERE m.offer_type IS NULL OR (
   EXISTS(SELECT 1 FROM public.menu_offer_components c WHERE c.offer_id=m.id)
   AND NOT EXISTS(SELECT 1 FROM public.menu_offer_components c WHERE c.offer_id=m.id
    AND NOT EXISTS(SELECT 1 FROM base b WHERE b.id=c.menu_item_id AND b.offer_type IS NULL))
  )
 )
 SELECT e.id FROM eligible e WHERE e.offer_type IS DISTINCT FROM 'ADDON'
 OR EXISTS(SELECT 1 FROM eligible p WHERE p.id=e.parent_item_id AND p.offer_type IS DISTINCT FROM 'ADDON');
$$;
REVOKE ALL ON FUNCTION public.get_current_menu_catalog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_current_menu_catalog() TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.validate_menu_offers(p_items jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE line RECORD; offer public.menu_items%ROWTYPE; parent_quantity integer; component RECORD; v_allowed uuid[];
BEGIN
 SELECT array_agg(id) INTO v_allowed FROM public.get_current_menu_catalog() AS id;
 FOR line IN SELECT (value->>'menu_item_id')::uuid AS id,SUM((value->>'quantity')::integer) AS quantity
  FROM jsonb_array_elements(p_items) GROUP BY (value->>'menu_item_id')::uuid ORDER BY (value->>'menu_item_id')::uuid LOOP
  SELECT * INTO STRICT offer FROM public.menu_items WHERE id=line.id FOR SHARE;
  IF NOT coalesce(offer.id=ANY(v_allowed),false) THEN
   RAISE EXCEPTION '% is unavailable for the current service time. Please refresh your basket.', offer.name;
  END IF;
  IF offer.offer_type IS NULL THEN CONTINUE; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.menu_offer_components WHERE offer_id=offer.id) THEN RAISE EXCEPTION 'Offer has no components'; END IF;
  FOR component IN SELECT m.id,m.available,c.quantity,m.category_id
   FROM public.menu_offer_components c JOIN public.menu_items m ON m.id=c.menu_item_id
   WHERE c.offer_id=offer.id ORDER BY m.id FOR SHARE OF m LOOP
   IF NOT component.available OR NOT EXISTS(SELECT 1 FROM public.categories WHERE id=component.category_id AND active)
    OR NOT coalesce(component.id=ANY(v_allowed),false) THEN RAISE EXCEPTION 'An offer component is unavailable for this service'; END IF;
  END LOOP;
  IF offer.offer_type='ADDON' THEN
   SELECT coalesce(sum((value->>'quantity')::integer),0) INTO parent_quantity
    FROM jsonb_array_elements(p_items) WHERE value->>'menu_item_id'=offer.parent_item_id::text;
   IF parent_quantity < line.quantity THEN RAISE EXCEPTION 'Add-on quantity cannot exceed the eligible parent quantity'; END IF;
  END IF;
 END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.validate_menu_offers(jsonb) FROM PUBLIC,anon,authenticated;
COMMIT;
