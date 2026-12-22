CREATE OR REPLACE FUNCTION public.set_order_payment_status(
    p_order_id UUID,
    p_payment_status TEXT,
    p_actor_name TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
BEGIN
    IF p_payment_status = 'PAID' THEN
        IF NOT public.auth_has_permission('payments.verify') THEN
            RAISE EXCEPTION 'Payment verification permission is required' USING ERRCODE = '42501';
        END IF;
    ELSIF p_payment_status = 'REFUNDED' THEN
        IF NOT public.auth_has_permission('payments.refund') THEN
            RAISE EXCEPTION 'Payment refund permission is required' USING ERRCODE = '42501';
        END IF;
    ELSE
        RAISE EXCEPTION 'Only payment settlement or refund is supported' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN RETURN FALSE; END IF;
    IF p_payment_status = 'PAID' AND v_order.payment_method <> 'CASH' THEN
        RAISE EXCEPTION 'Only cash orders can be settled from the counter' USING ERRCODE = '22023';
    END IF;

    -- Recheck under the order lock, including concurrent counter and kitchen requests.
    IF p_payment_status = 'PAID' THEN
        IF v_order.order_status = 'CANCELLED' THEN
            RAISE EXCEPTION 'Cannot collect cash for a cancelled order' USING ERRCODE = '22023';
        END IF;
        IF v_order.payment_status IS DISTINCT FROM 'PENDING' THEN
            RAISE EXCEPTION 'This payment is no longer pending' USING ERRCODE = '22023';
        END IF;
    END IF;

    UPDATE public.orders SET payment_status = p_payment_status, updated_at = NOW() WHERE id = p_order_id;
    INSERT INTO public.payments (order_id, payment_provider, amount, payment_status, verified_at)
    VALUES (p_order_id, CASE WHEN v_order.payment_method = 'CASH' THEN 'CASH' ELSE 'RAZORPAY' END,
        v_order.total_amount, p_payment_status, CASE WHEN p_payment_status = 'PAID' THEN NOW() ELSE NULL END);
    INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, changed_by_name, reason)
    VALUES (p_order_id, v_order.order_status, v_order.order_status, auth.uid(), NULLIF(trim(p_actor_name), ''), 'PAYMENT_' || p_payment_status);
    RETURN TRUE;
END;
$$;
