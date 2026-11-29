CREATE OR REPLACE FUNCTION public.get_overall_customer_rating()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT jsonb_build_object('average_rating', round(avg(f.rating), 1), 'review_count', count(*))
 FROM public.order_feedback f JOIN public.orders o ON o.id = f.order_id
 WHERE o.order_status = 'COMPLETED';
$$;
REVOKE ALL ON FUNCTION public.get_overall_customer_rating() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_overall_customer_rating() TO anon, authenticated;
