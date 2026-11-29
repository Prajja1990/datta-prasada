BEGIN;
CREATE TABLE IF NOT EXISTS public.order_feedback (
 order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
 rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
 comments text NOT NULL DEFAULT '' CHECK (char_length(comments) <= 1000),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.order_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_feedback FROM anon, authenticated;
GRANT SELECT ON public.order_feedback TO authenticated;
CREATE POLICY feedback_staff_read ON public.order_feedback FOR SELECT TO authenticated
 USING (public.auth_has_permission('reports.view'));
CREATE OR REPLACE FUNCTION public.submit_order_feedback(p_tracking_token text, p_rating integer, p_comments text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_order_id uuid;
BEGIN
 IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 OR char_length(coalesce(p_comments,'')) > 1000 THEN
  RAISE EXCEPTION 'Choose a rating from 1 to 5 and keep comments within 1000 characters.';
 END IF;
 SELECT id INTO v_order_id FROM public.orders
 WHERE tracking_token = p_tracking_token AND order_status = 'COMPLETED' FOR SHARE;
 IF v_order_id IS NULL THEN RAISE EXCEPTION 'Feedback is available only for a completed order with a valid tracking link.'; END IF;
 INSERT INTO public.order_feedback(order_id,rating,comments)
 VALUES(v_order_id,p_rating,btrim(coalesce(p_comments,''))) ON CONFLICT (order_id) DO NOTHING;
END; $$;
REVOKE ALL ON FUNCTION public.submit_order_feedback(text,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_order_feedback(text,integer,text) TO anon,authenticated;
COMMIT;
