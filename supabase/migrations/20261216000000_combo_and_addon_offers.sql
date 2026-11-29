BEGIN;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS offer_type TEXT CHECK (offer_type IN ('COMBO','ADDON'));
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS parent_item_id UUID REFERENCES public.menu_items(id) ON DELETE RESTRICT;
CREATE TABLE IF NOT EXISTS public.menu_offer_components (
    offer_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
    menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
    PRIMARY KEY (offer_id, menu_item_id),
    CHECK (offer_id <> menu_item_id)
);
ALTER TABLE public.menu_offer_components ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.menu_offer_components FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.menu_offer_components TO anon, authenticated;
DROP POLICY IF EXISTS offer_components_read ON public.menu_offer_components;
CREATE POLICY offer_components_read ON public.menu_offer_components FOR SELECT USING (TRUE);

CREATE OR REPLACE FUNCTION public.save_menu_offer(p_offer JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_offer_id UUID := COALESCE(NULLIF(p_offer->>'id','')::UUID, gen_random_uuid());
    kind TEXT := p_offer->>'offer_type';
    parent UUID := NULLIF(p_offer->>'parent_item_id','')::UUID;
    component JSONB;
    dish public.menu_items%ROWTYPE;
    description_text TEXT := '';
    exists_already BOOLEAN;
BEGIN
    IF NOT public.auth_has_permission('menu.update') THEN RAISE EXCEPTION 'Permission denied' USING ERRCODE='42501'; END IF;
    SELECT EXISTS(SELECT 1 FROM public.menu_items WHERE id=v_offer_id) INTO exists_already;
    IF NOT exists_already AND NOT public.auth_has_permission('menu.create') THEN RAISE EXCEPTION 'Permission denied' USING ERRCODE='42501'; END IF;
    IF kind IS NULL OR kind NOT IN ('COMBO','ADDON') OR NULLIF(trim(p_offer->>'name'),'') IS NULL
      OR COALESCE((p_offer->>'price')::NUMERIC,-1) < 0 OR (p_offer->>'price')::NUMERIC > 99999999 THEN
      RAISE EXCEPTION 'Enter valid offer name, type and price';
    END IF;
    IF jsonb_typeof(p_offer->'components') IS DISTINCT FROM 'array' OR jsonb_array_length(p_offer->'components') < 1
      OR jsonb_array_length(p_offer->'components') > 20 THEN RAISE EXCEPTION 'Select between 1 and 20 component dishes'; END IF;
    IF kind='ADDON' THEN
      IF parent IS NULL OR parent=v_offer_id OR NOT EXISTS(SELECT 1 FROM public.menu_items WHERE id=parent AND offer_type IS DISTINCT FROM 'ADDON') THEN
        RAISE EXCEPTION 'Select a valid parent dish or combo for the add-on';
      END IF;
      IF jsonb_array_length(p_offer->'components') <> 1 THEN RAISE EXCEPTION 'An add-on must contain one dish'; END IF;
    ELSE parent := NULL;
    END IF;
    FOR component IN SELECT value FROM jsonb_array_elements(p_offer->'components') LOOP
      SELECT * INTO STRICT dish FROM public.menu_items WHERE id=(component->>'menu_item_id')::UUID FOR SHARE;
      IF dish.offer_type IS NOT NULL OR COALESCE((component->>'quantity')::INTEGER,0) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'Components must be ordinary menu dishes with valid quantities';
      END IF;
      description_text := description_text || CASE WHEN description_text='' THEN '' ELSE ' + ' END ||
        (component->>'quantity') || ' × ' || dish.name;
    END LOOP;
    IF exists_already AND NOT EXISTS(SELECT 1 FROM public.menu_items WHERE id=v_offer_id AND offer_type IS NOT NULL) THEN
      RAISE EXCEPTION 'Ordinary dishes cannot be replaced by an offer';
    END IF;
    INSERT INTO public.menu_items(id,category_id,name,name_kn,description,description_kn,price,image_url,
        available,featured,is_veg,preparation_time_minutes,offer_type,parent_item_id)
    VALUES(v_offer_id,(p_offer->>'category_id')::UUID,trim(p_offer->>'name'),
        COALESCE(NULLIF(p_offer->>'name_kn',''),p_offer->>'name'),description_text,description_text,
        (p_offer->>'price')::NUMERIC,NULLIF(p_offer->>'image_url',''),
        COALESCE((p_offer->>'available')::BOOLEAN,FALSE),FALSE,
        NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_offer->'components') c
            JOIN public.menu_items m ON m.id=(c->>'menu_item_id')::UUID WHERE m.is_veg=FALSE),
        (SELECT MAX(m.preparation_time_minutes) FROM jsonb_array_elements(p_offer->'components') c
            JOIN public.menu_items m ON m.id=(c->>'menu_item_id')::UUID),kind,parent)
    ON CONFLICT(id) DO UPDATE SET category_id=EXCLUDED.category_id,name=EXCLUDED.name,name_kn=EXCLUDED.name_kn,
        description=EXCLUDED.description,description_kn=EXCLUDED.description_kn,price=EXCLUDED.price,
        image_url=EXCLUDED.image_url,available=EXCLUDED.available,offer_type=EXCLUDED.offer_type,
        parent_item_id=EXCLUDED.parent_item_id,is_veg=EXCLUDED.is_veg,preparation_time_minutes=EXCLUDED.preparation_time_minutes,updated_at=NOW();
    DELETE FROM public.menu_offer_components WHERE menu_offer_components.offer_id=v_offer_id;
    INSERT INTO public.menu_offer_components(offer_id,menu_item_id,quantity)
    SELECT v_offer_id,(c->>'menu_item_id')::UUID,(c->>'quantity')::INTEGER FROM jsonb_array_elements(p_offer->'components') c;
    INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,new_values)
    VALUES(auth.uid(),'MENU_OFFER_SAVED','MENU_ITEM',v_offer_id,p_offer);
    RETURN v_offer_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_menu_offer(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_menu_offer(JSONB) TO authenticated;

-- Server-side eligibility check invoked by the atomic checkout writer.
CREATE OR REPLACE FUNCTION public.validate_menu_offers(p_items JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE line RECORD; offer public.menu_items%ROWTYPE; parent_quantity INTEGER; component RECORD;
BEGIN
    FOR line IN SELECT (value->>'menu_item_id')::UUID AS id,SUM((value->>'quantity')::INTEGER) AS quantity
      FROM jsonb_array_elements(p_items) GROUP BY (value->>'menu_item_id')::UUID ORDER BY (value->>'menu_item_id')::UUID LOOP
      SELECT * INTO STRICT offer FROM public.menu_items WHERE id=line.id FOR SHARE;
      IF NOT EXISTS(SELECT 1 FROM public.categories WHERE id=offer.category_id AND active) THEN RAISE EXCEPTION 'An item category is disabled'; END IF;
      IF offer.offer_type IS NULL THEN CONTINUE; END IF;
      IF NOT EXISTS(SELECT 1 FROM public.menu_offer_components WHERE offer_id=offer.id) THEN RAISE EXCEPTION 'Offer has no components'; END IF;
      FOR component IN SELECT m.id,m.available,c.quantity,m.category_id
        FROM public.menu_offer_components c JOIN public.menu_items m ON m.id=c.menu_item_id WHERE c.offer_id=offer.id ORDER BY m.id FOR SHARE OF m LOOP
        IF NOT component.available OR NOT EXISTS(SELECT 1 FROM public.categories WHERE id=component.category_id AND active) THEN
          RAISE EXCEPTION 'An offer component is unavailable';
        END IF;
      END LOOP;
      IF offer.offer_type='ADDON' THEN
        SELECT COALESCE(SUM((value->>'quantity')::INTEGER),0) INTO parent_quantity FROM jsonb_array_elements(p_items)
          WHERE value->>'menu_item_id'=offer.parent_item_id::TEXT;
        IF parent_quantity < line.quantity THEN RAISE EXCEPTION 'Add-on quantity cannot exceed the eligible parent quantity'; END IF;
      END IF;
    END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_menu_offers(JSONB) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.create_order_with_token(
    p_customer_name TEXT,
    p_customer_mobile TEXT,
    p_order_type TEXT,
    p_table_number TEXT,
    p_subtotal DECIMAL,
    p_tax_amount DECIMAL,
    p_total_amount DECIMAL,
    p_payment_method TEXT,
    p_payment_status TEXT,
    p_notes TEXT,
    p_items JSONB,
    p_customer_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_today DATE := CURRENT_DATE;
    v_seq INT;
    v_token_str TEXT;
    v_tracking_token TEXT;
    v_order_id UUID;
    v_customer_id UUID := auth.uid();
    v_item JSONB;
    v_menu_item public.menu_items%ROWTYPE;
    v_quantity INT;
    v_subtotal NUMERIC(10,2) := 0;
    v_tax_amount NUMERIC(10,2);
    v_parcel_charge NUMERIC(10,2) := 0;
    v_total_amount NUMERIC(10,2);
    v_max_prep INT := 10;
BEGIN
    IF NULLIF(trim(p_customer_name), '') IS NULL OR length(regexp_replace(COALESCE(p_customer_mobile, ''), '[^0-9]', '', 'g')) < 10 THEN
        RAISE EXCEPTION 'Customer name and a valid mobile number are required' USING ERRCODE = '22023';
    END IF;
    IF p_order_type NOT IN ('DINE_IN', 'TAKEAWAY') OR p_payment_method NOT IN ('UPI', 'CASH') THEN
        RAISE EXCEPTION 'Invalid order type or payment method' USING ERRCODE = '22023';
    END IF;
    IF p_payment_status IS DISTINCT FROM 'PENDING' THEN
        RAISE EXCEPTION 'Invalid payment status' USING ERRCODE = '22023';
    END IF;
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 100 THEN
        RAISE EXCEPTION 'An order must contain between 1 and 100 items' USING ERRCODE = '22023';
    END IF;

    PERFORM public.validate_menu_offers(p_items);
    -- Validate availability and calculate totals from current database menu prices.
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        IF COALESCE(v_item->>'menu_item_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'Invalid menu item reference' USING ERRCODE = '22023';
        END IF;
        v_quantity := (v_item->>'quantity')::INT;
        IF v_quantity < 1 OR v_quantity > 100 THEN
            RAISE EXCEPTION 'Item quantity must be between 1 and 100' USING ERRCODE = '22023';
        END IF;
        SELECT * INTO v_menu_item FROM public.menu_items
        WHERE id = (v_item->>'menu_item_id')::UUID AND available = TRUE
        FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'A selected menu item is unavailable' USING ERRCODE = '22023';
        END IF;
        v_subtotal := v_subtotal + (v_menu_item.price * v_quantity);
        v_max_prep := GREATEST(v_max_prep, COALESCE(v_menu_item.preparation_time_minutes, 10));
    END LOOP;
    v_tax_amount := round(v_subtotal * 0.05, 2);
    IF p_order_type = 'TAKEAWAY' THEN
        SELECT parcel_charge INTO STRICT v_parcel_charge FROM public.restaurant_settings WHERE id = 1;
    END IF;
    v_total_amount := v_subtotal + v_tax_amount + v_parcel_charge;

    INSERT INTO public.daily_token_sequences (token_date, last_sequence)
    VALUES (v_today, 1)
    ON CONFLICT (token_date)
    DO UPDATE SET last_sequence = daily_token_sequences.last_sequence + 1
    RETURNING last_sequence INTO v_seq;

    v_token_str := 'DP-' || LPAD(v_seq::TEXT, 3, '0');
    v_tracking_token := encode(gen_random_bytes(16), 'hex');

    INSERT INTO public.orders (
        token_number, token_date, tracking_token, customer_id, customer_name,
        customer_mobile, order_type, table_number, subtotal, tax_amount,
        total_amount, parcel_charge, payment_method, payment_status, order_status, notes,
        estimated_prep_time_minutes
    ) VALUES (
        v_token_str, v_today, v_tracking_token, v_customer_id, trim(p_customer_name),
        regexp_replace(p_customer_mobile, '[^0-9]', '', 'g'), p_order_type,
        CASE WHEN p_order_type = 'DINE_IN' THEN NULLIF(trim(p_table_number), '') ELSE NULL END,
        v_subtotal, v_tax_amount, v_total_amount, v_parcel_charge, p_payment_method, 'PENDING',
        'PLACED', NULLIF(trim(p_notes), ''), v_max_prep
    ) RETURNING id INTO v_order_id;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        SELECT * INTO STRICT v_menu_item FROM public.menu_items
        WHERE id = (v_item->>'menu_item_id')::UUID AND available = TRUE;
        v_quantity := (v_item->>'quantity')::INT;
        INSERT INTO public.order_items (
            order_id, menu_item_id, item_name, item_name_kn, quantity, unit_price, total_price
        ) VALUES (
            v_order_id, v_menu_item.id, v_menu_item.name || CASE WHEN v_menu_item.offer_type IS NOT NULL THEN ' (' || v_menu_item.description || ')' ELSE '' END, v_menu_item.name_kn,
            v_quantity, v_menu_item.price, v_menu_item.price * v_quantity
        );
    END LOOP;

    INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, changed_by_name, reason)
    VALUES (v_order_id, NULL, 'PLACED', v_customer_id, trim(p_customer_name), 'Order created successfully');

    RETURN jsonb_build_object(
        'order_id', v_order_id, 'token_number', v_token_str,
        'token_date', v_today, 'tracking_token', v_tracking_token,
        'status', 'PLACED', 'subtotal', v_subtotal,
        'tax_amount', v_tax_amount, 'parcel_charge', v_parcel_charge, 'total_amount', v_total_amount
    );
END;
$$;
COMMIT;
