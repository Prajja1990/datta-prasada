BEGIN;
CREATE OR REPLACE FUNCTION public.advance_order_status(
    p_order_id UUID,
    p_new_status TEXT,
    p_actor_name TEXT,
    p_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
    v_permission TEXT;
BEGIN
    v_permission := CASE p_new_status
        WHEN 'ACCEPTED' THEN 'orders.accept'
        WHEN 'PREPARING' THEN 'orders.prepare'
        WHEN 'READY' THEN 'orders.mark_ready'
        WHEN 'COMPLETED' THEN 'orders.complete'
        WHEN 'CANCELLED' THEN 'orders.cancel'
        ELSE NULL
    END;
    IF v_permission IS NULL OR NOT public.auth_has_permission(v_permission) THEN
        RAISE EXCEPTION 'Not authorized to make this order status change' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN RETURN FALSE; END IF;

    IF p_new_status = 'ACCEPTED' AND v_order.payment_status IS DISTINCT FROM 'PAID' THEN
        RAISE EXCEPTION 'Collect payment and mark the order as PAID before accepting it' USING ERRCODE = '22023';
    END IF;

    IF NOT (
        (v_order.order_status = 'PLACED' AND p_new_status IN ('ACCEPTED', 'CANCELLED')) OR
        (v_order.order_status = 'ACCEPTED' AND p_new_status IN ('PREPARING', 'CANCELLED')) OR
        (v_order.order_status = 'PREPARING' AND p_new_status IN ('READY', 'CANCELLED')) OR
        (v_order.order_status = 'READY' AND p_new_status IN ('COMPLETED', 'CANCELLED'))
    ) THEN
        RAISE EXCEPTION 'Invalid order status transition: % -> %', v_order.order_status, p_new_status USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders SET order_status = p_new_status, updated_at = NOW() WHERE id = p_order_id;
    INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, changed_by_name, reason)
    VALUES (p_order_id, v_order.order_status, p_new_status, auth.uid(), NULLIF(trim(p_actor_name), ''), NULLIF(trim(p_reason), ''));
    RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.advance_order_status(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.advance_order_status(UUID, TEXT, TEXT, TEXT) TO authenticated;
COMMIT;
